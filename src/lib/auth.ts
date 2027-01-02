/**
 * Tiny session auth that works in both the Edge middleware and Node routes.
 * Users come from env:
 *   APP_USERS="ana@x.com:senha1,joao@x.com:senha2"   (one login per person)
 *   APP_PASSWORD="senha"                              (or one shared password)
 * Cookie = base64url(user|expiresAt) + "." + HMAC-SHA256(AUTH_SECRET).
 */
import { createHash } from "node:crypto";

export const COOKIE = "nt_session";
const MAX_AGE = 60 * 60 * 24 * 14; // 14 days

const enc = new TextEncoder();
const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s: string) => atob(s.replace(/-/g, "+").replace(/_/g, "/"));

function secret() {
  return process.env.AUTH_SECRET || process.env.ENCRYPTION_KEY || "dev-only-auth-secret";
}

async function hmac(data: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

export function authConfigured() {
  return Boolean(process.env.APP_USERS || process.env.APP_PASSWORD);
}

/** In local dev with no users configured, the app stays open. */
export function authRequired() {
  return authConfigured() || process.env.NODE_ENV === "production";
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function checkCredentials(user: string, password: string): string | null {
  const list = (process.env.APP_USERS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const i = s.indexOf(":");
      return { user: s.slice(0, i).trim().toLowerCase(), pass: s.slice(i + 1) };
    });
  const u = user.trim().toLowerCase();
  for (const entry of list) {
    if (safeEqual(entry.user, u) && safeEqual(entry.pass, password)) return entry.user;
  }
  const shared = process.env.APP_PASSWORD;
  if (shared && safeEqual(shared, password)) return u || "admin";
  return null;
}

export async function createSession(user: string) {
  const payload = b64url(enc.encode(`${user}|${Date.now() + MAX_AGE * 1000}`));
  return { value: `${payload}.${await hmac(payload)}`, maxAge: MAX_AGE };
}

export async function readSession(token?: string): Promise<string | null> {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig || !safeEqual(sig, await hmac(payload))) return null;
  const [user, exp] = fromB64url(payload).split("|");
  return Number(exp) > Date.now() ? user : null;
}

/** Writes the agent can always do: fill the creative library. None of them touches a campaign. */
const AGENT_CREATIVE_POSTS = [
  "/api/creatives/library",
  "/api/creatives/describe",
  "/api/creatives/variants",
  "/api/creatives/winners",
];
/** Writes that reach the ad accounts: only with NT_AGENT_WRITE=on in the server. */
const AGENT_CAMPAIGN_POSTS = [
  "/api/campaigns/status",
  "/api/campaigns/insights",
  "/api/campaigns/run",
  "/api/creatives/publish",
];

/** Anything not listed here (integrations, settings, MCP, deletes, new routes…) stays closed to the agent. */
function agentCan(method: string, path: string): boolean {
  // The Shopify install and the MCP sign-in use GET but change the connection; the customer base is only for people who log in.
  if (method === "GET" || method === "HEAD") return !path.startsWith("/api/shopify/") && !path.startsWith("/api/mcp/") && !path.startsWith("/api/customers");
  if (method !== "POST") return false;
  if (AGENT_CREATIVE_POSTS.includes(path)) return true;
  return process.env.NT_AGENT_WRITE === "on" && AGENT_CAMPAIGN_POSTS.includes(path);
}

/**
 * Agent access: a request to /api/ carrying "Authorization: Bearer <NT_AGENT_TOKEN>" enters without a browser login,
 * limited to what agentCan() allows. "none" = no valid key; "blocked" = valid key, action not allowed.
 */
export function agentAccess(method: string, path: string, authorization: string | null): "ok" | "blocked" | "none" {
  if (!path.startsWith("/api/") || !authorization) return "none";
  const m = /^Bearer\s+(.+)$/i.exec(authorization.trim());
  if (!m) return "none";
  const token = process.env.NT_AGENT_TOKEN;
  const valid = (token && token.length >= 24 && safeEqual(m[1], token)) || agentKeyOk(m[1]);
  if (!valid) return "none";
  return agentCan(method, path) ? "ok" : "blocked";
}

export const AGENT_BLOCKED = "Ação não liberada para o agente.";

/**
 * The assistant's access key, authorized by the manager on 19/11/2026: only its SHA-256 lives here (the key itself is
 * never in the code) and it stops working after the date below. NT_AGENT_KEY_SHA256 replaces it, or "off" disables it.
 */
const AGENT_KEY_SHA256 = "033e801738917eac54cec47dfcf4ba989a60cba37fd3f038b53c259cc2f3309a";
const AGENT_KEY_UNTIL = Date.parse("2026-12-31T23:59:59Z");

function agentKeyOk(key: string): boolean {
  const want = process.env.NT_AGENT_KEY_SHA256 || AGENT_KEY_SHA256;
  if (want === "off" || Date.now() > AGENT_KEY_UNTIL || key.length < 32) return false;
  return safeEqual(createHash("sha256").update(key).digest("hex"), want);
}

/**
 * Login check for the few API routes that run outside the middleware (large uploads: Next's Node middleware
 * can break request bodies bigger than a few hundred KB). Returns a 401 response, or null when allowed.
 */
export async function guardRoute(req: Request): Promise<Response | null> {
  if (!authRequired()) return null;
  const raw = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(req.headers.get("cookie") ?? "")?.[1];
  const user = await readSession(raw ? decodeURIComponent(raw) : undefined);
  if (user) return null;
  const agent = agentAccess(req.method, new URL(req.url).pathname, req.headers.get("authorization"));
  if (agent === "ok") return null;
  if (agent === "blocked") return Response.json({ error: AGENT_BLOCKED }, { status: 403 });
  return Response.json({ error: "não autenticado" }, { status: 401 });
}
