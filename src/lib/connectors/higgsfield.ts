import type { Credentials, TestResult } from "../types";

/** Higgsfield API: https://docs.higgsfield.ai. A generation is a request that is sent, then asked about until it ends. */
const API = "https://api.higgsfield.ai";

export type HfError = Error & { friendly: boolean; status: number };
const fail = (status: number, m: string): HfError => Object.assign(new Error(m), { friendly: true, status });

async function call<T>(c: Credentials, method: "GET" | "POST", path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      headers: {
        Authorization: `Key ${c.keyId?.trim()}:${c.keySecret?.trim()}`,
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw fail(0, "A Higgsfield não respondeu.");
  }
  if (res.ok) return (await res.json()) as T;
  const { status } = res;
  if (status === 401) throw fail(status, "A Higgsfield recusou a chave. Confira o Key ID e o Key secret.");
  if (status === 403) throw fail(status, "Sem saldo na Higgsfield. Adicione créditos em console.higgsfield.ai.");
  if (status === 429) throw fail(status, "A fila da Higgsfield está cheia. Tente de novo em alguns minutos.");
  if (status === 400 || status === 422) throw fail(status, "A Higgsfield não aceitou o pedido. Tente outra foto ou mude o texto.");
  if (status === 404 || status === 423) throw fail(status, "Este modelo da Higgsfield não está liberado para a sua conta.");
  throw fail(status, "A Higgsfield está fora do ar no momento.");
}

/** Price in dollars of one request, before sending it. Asking is free. */
export async function estimate(c: Credentials, endpoint: string, body: unknown): Promise<number | undefined> {
  const usd = Number((await call<{ usd?: string }>(c, "POST", `/estimate/${endpoint}`, body)).usd);
  return Number.isFinite(usd) ? usd : undefined;
}

export async function test(c: Credentials): Promise<TestResult> {
  await estimate(c, "higgsfield/ads-studio/v1.0", { prompt: "Tea tin on a table" });
  return { ok: true, message: "Conectado à Higgsfield" };
}

/** The same key never creates (or charges) twice, so a lost answer can be asked for again. */
export async function submit(c: Credentials, endpoint: string, body: unknown, key: string): Promise<string> {
  return (await call<{ request_id: string }>(c, "POST", `/${endpoint}`, body, { "Idempotency-Key": key })).request_id;
}

export type HfStatus = { status: "queued" | "in_progress" | "completed" | "failed" | "nsfw" | "canceled"; images?: { url: string; index?: number }[] };
export const status = (c: Credentials, id: string) => call<HfStatus>(c, "GET", `/requests/${encodeURIComponent(id)}/status`);

/** Puts an image where Higgsfield can read it and returns its address. */
export async function upload(c: Credentials, bytes: Buffer, mime: string): Promise<string> {
  const u = await call<{ public_url: string; upload_url: string; upload_headers: Record<string, string> }>(c, "POST", "/files/generate-upload-url", { content_type: mime });
  const r = await fetch(u.upload_url, { method: "PUT", headers: u.upload_headers, body: new Uint8Array(bytes), signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw fail(r.status, "Não foi possível enviar a foto para a Higgsfield.");
  return u.public_url;
}
