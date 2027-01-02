import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { getConnection, saveConnection } from "./store";
import type { Connection } from "./types";

/**
 * Sign-in of the CRM on a tool's own MCP server (OAuth 2.1 with PKCE). The server registers the CRM as a client by itself,
 * so there is no app to create and no key to paste. https://modelcontextprotocol.io/specification/2025-06-18/basic/authorization
 */
export const MCP_SERVERS: Record<string, { url: string; host: string; label: string; page: string }> = {
  aftersell: { url: "https://mcp.aftersell.app/mcp", host: "mcp.aftersell.app", label: "AfterSell", page: "/aftersell" },
};
export const MCP_STATE_COOKIE = "nt_mcp_state";
const PENDING_MS = 60 * 60_000;

type Meta = { authorization_endpoint: string; token_endpoint: string; registration_endpoint?: string };
type Client = { client_id: string; client_secret?: string };
type Tokens = { access_token: string; refresh_token?: string; expires_in?: number };
type Pending = { id: string; verifier: string; redirect: string; client: Client; tokenUrl: string; at: number };

const g = globalThis as unknown as { __ntMcpPending?: Map<string, Pending>; __ntMcpRefresh?: Map<string, Promise<Connection>> };
const pending = (g.__ntMcpPending ??= new Map());
const refreshing = (g.__ntMcpRefresh ??= new Map());

const fail = (m: string) => Object.assign(new Error(m), { friendly: true });

async function json<T>(label: string, url: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(30_000) });
  } catch {
    throw fail(`${label} não respondeu.`);
  }
  const j = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw Object.assign(fail(`${label} recusou o login (${j.error ?? res.status}).`), { code: j.error, status: res.status });
  return j;
}

async function metadata(id: string): Promise<Meta> {
  const s = MCP_SERVERS[id];
  const m = await json<Meta>(s.label, `https://${s.host}/.well-known/oauth-authorization-server`);
  // The addresses come from the network: only the tool's own server may receive the login.
  for (const u of [m.authorization_endpoint, m.token_endpoint, m.registration_endpoint]) {
    if (u === undefined) continue;
    const x = new URL(u);
    if (x.protocol !== "https:" || x.hostname !== s.host) throw fail(`${s.label} devolveu um endereço de login inesperado.`);
  }
  return m;
}

/** Address of the tool's approval screen, and the state that must come back with the answer. */
export async function startLogin(id: string, redirect: string): Promise<{ url: string; state: string }> {
  const s = MCP_SERVERS[id];
  const m = await metadata(id);
  if (!m.registration_endpoint) throw fail(`${s.label} não aceita o registro automático do CRM.`);
  const client = await json<Client>(s.label, m.registration_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: "Preven Hub",
      redirect_uris: [redirect],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    }),
  });
  const verifier = randomBytes(48).toString("base64url");
  const state = randomBytes(24).toString("base64url");
  for (const [k, p] of pending) if (Date.now() - p.at > PENDING_MS) pending.delete(k);
  pending.set(state, { id, verifier, redirect, client, tokenUrl: m.token_endpoint, at: Date.now() });
  const url = new URL(m.authorization_endpoint);
  for (const [k, v] of Object.entries({
    response_type: "code",
    client_id: client.client_id,
    redirect_uri: redirect,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    state,
    resource: s.url,
  }))
    url.searchParams.set(k, v);
  return { url: url.toString(), state };
}

const form = (v: Record<string, string | undefined>) => ({
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
  body: new URLSearchParams(Object.entries(v).filter((e): e is [string, string] => !!e[1])),
});
const stored = (t: Tokens) => ({ accessToken: t.access_token, expiresAt: t.expires_in ? String(Date.now() + t.expires_in * 1000) : "" });

/** Exchanges the code for the tokens and saves the connection (not tested yet). */
export async function finishLogin(state: string, code: string): Promise<Connection> {
  const p = pending.get(state);
  pending.delete(state);
  if (!p || Date.now() - p.at > PENDING_MS) throw fail("O login expirou. Tente de novo.");
  const s = MCP_SERVERS[p.id];
  const t = await json<Tokens>(s.label, p.tokenUrl, form({ grant_type: "authorization_code", code, redirect_uri: p.redirect, client_id: p.client.client_id, client_secret: p.client.client_secret, code_verifier: p.verifier, resource: s.url }));
  if (!t.access_token) throw fail(`${s.label} não enviou o acesso.`);
  const conn: Connection = {
    id: p.id,
    provider: p.id,
    label: s.label,
    credentials: { ...stored(t), refreshToken: t.refresh_token ?? "", clientId: p.client.client_id, clientSecret: p.client.client_secret ?? "", tokenUrl: p.tokenUrl },
    createdAt: new Date().toISOString(),
  };
  await saveConnection(conn);
  return conn;
}

/** What the MCP client needs to call the server, renewing the access when it is about to end. */
export async function mcpAccess(conn: Connection): Promise<{ url: string; authHeader: string }> {
  const s = MCP_SERVERS[conn.provider];
  let c = conn.credentials;
  if (c.expiresAt && Number(c.expiresAt) - 120_000 < Date.now() && c.refreshToken) {
    // One renewal at a time: the refresh token may work only once.
    let r = refreshing.get(conn.id);
    if (!r) {
      r = renew(conn).finally(() => refreshing.delete(conn.id));
      refreshing.set(conn.id, r);
    }
    c = (await r).credentials;
  }
  return { url: s.url, authHeader: `Bearer ${c.accessToken}` };
}

async function renew(old: Connection): Promise<Connection> {
  const s = MCP_SERVERS[old.provider];
  const now = (await getConnection(old.id)) ?? old;
  const c = now.credentials;
  if (Number(c.expiresAt) - 120_000 > Date.now()) return now; // another call already renewed it
  let t: Tokens;
  try {
    t = await json<Tokens>(s.label, c.tokenUrl, form({ grant_type: "refresh_token", refresh_token: c.refreshToken, client_id: c.clientId, client_secret: c.clientSecret, resource: s.url }));
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 400 || status === 401) throw Object.assign(fail(`O acesso ao ${s.label} venceu. Entre de novo.`), { expired: true });
    throw e;
  }
  now.credentials = { ...c, ...stored(t), refreshToken: t.refresh_token ?? c.refreshToken };
  if (await getConnection(old.id)) await saveConnection(now);
  return now;
}
