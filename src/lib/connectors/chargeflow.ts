import type { Credentials, TestResult } from "../types";

/** Chargeflow, read only: https://docs.chargeflow.io */
const API = "https://api.chargeflow.io";
const V = "/public/2025-04-01";

const fail = (status: number, m: string) => Object.assign(new Error(m), { friendly: true, status });

async function get<T>(c: Credentials, path: string, attempt = 0): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, { headers: { "x-api-key": c.accessKey?.trim() ?? "", Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(30_000) });
  } catch {
    throw fail(0, "A Chargeflow não respondeu.");
  }
  if (res.status === 429 && attempt < 4) {
    await new Promise((r) => setTimeout(r, Math.min(20, Number(res.headers.get("retry-after")) || 2 * (attempt + 1)) * 1000));
    return get(c, path, attempt + 1);
  }
  if (res.status === 401 || res.status === 403) throw fail(res.status, "A Chargeflow recusou o acesso.");
  if (!res.ok) throw fail(res.status, "A Chargeflow está fora do ar no momento.");
  return (await res.json()) as T;
}

export async function test(c: Credentials): Promise<TestResult> {
  try {
    await get(c, `${V}/health-check/access-key`);
  } catch (e) {
    if ((e as { status?: number }).status === 403) throw fail(403, "A Chargeflow recusou a chave. Use a Access Key, não a Secret Key, e deixe a validação HMAC desligada.");
    throw e;
  }
  return { ok: true, message: "Conectado à Chargeflow" };
}

type RawDispute = { id: string; source?: string; source_id?: string; created_at: string; reason?: string; due_by?: string | null; amount?: number; currency?: string; status?: string; stage?: string; closed_at?: string | null };
export type Dispute = { id: string; source: string; sourceId?: string; createdAt: string; reason: string; dueBy?: string; amount: number; currency: string; status: string; stage: string };

/** Disputes created since a date, newest first. */
export async function disputes(c: Credentials, since: string): Promise<Dispute[]> {
  const out = new Map<string, Dispute>();
  for (let page = 1; page <= 50; page++) {
    const j = await get<{ disputes: RawDispute[]; pagination?: { totalPages?: number } }>(c, `${V}/disputes?offset=${page}&limit=100`);
    const list = j.disputes ?? [];
    for (const d of list) {
      if (d.created_at < since) continue;
      out.set(d.id, {
        id: d.id,
        source: d.source ?? "",
        sourceId: d.source_id,
        createdAt: d.created_at,
        reason: d.reason ?? "",
        dueBy: d.due_by ?? undefined,
        amount: Number(d.amount) || 0,
        currency: (d.currency ?? "USD").toUpperCase(),
        status: d.status ?? "",
        stage: (d.stage ?? "").toLowerCase().replace(/[\s-]/g, "_"),
      });
    }
    if (!list.length || page >= (j.pagination?.totalPages ?? 1) || list.at(-1)!.created_at < since) break;
  }
  return [...out.values()];
}

type RawAlert = { id: string; created_at: string; provider?: string; status?: string; outcome?: string | null; reason?: string | null; amount?: { amount?: number; currency?: string } | null; card_network?: string | null };
export type CfAlert = { id: string; createdAt: string; provider: string; status: string; outcome?: string; reason: string; amount: number; currency: string; network?: string };

/** Warnings from the card networks, before they become chargebacks. */
export async function alerts(c: Credentials, since: string): Promise<CfAlert[]> {
  const out: CfAlert[] = [];
  let cursor = "";
  for (let page = 0; page < 50; page++) {
    const q = new URLSearchParams({ limit: "100", created_gte: since, ...(cursor ? { cursor } : {}) });
    const j = await get<{ data: RawAlert[]; has_more?: boolean; next_cursor?: string | null }>(c, `/v3/alerts?${q}`);
    for (const a of j.data ?? [])
      out.push({
        id: a.id,
        createdAt: a.created_at,
        provider: a.provider ?? "",
        status: a.status ?? "",
        outcome: a.outcome ?? undefined,
        reason: a.reason ?? "",
        amount: Number(a.amount?.amount) || 0,
        currency: (a.amount?.currency ?? "USD").toUpperCase(),
        network: a.card_network ?? undefined,
      });
    if (!j.has_more || !j.next_cursor) break;
    cursor = j.next_cursor;
  }
  return out;
}
