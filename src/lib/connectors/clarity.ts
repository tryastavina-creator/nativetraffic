import type { Credentials, TestResult } from "../types";

/** Microsoft Clarity Data Export: https://learn.microsoft.com/en-us/clarity/clarity-data-export-api. At most 10 requests a day per project. */
const API = "https://www.clarity.ms/export-data/api/v1/project-live-insights";

const fail = (status: number, m: string) => Object.assign(new Error(m), { friendly: true, status });

export type ClarityMetric = { metricName: string; information: Record<string, unknown>[] };

/** The last 1 to 3 days, by page and device. */
export async function insights(c: Credentials, days: 1 | 2 | 3): Promise<ClarityMetric[]> {
  let res: Response;
  try {
    res = await fetch(`${API}?numOfDays=${days}&dimension1=URL&dimension2=Device`, {
      headers: { Authorization: `Bearer ${c.apiToken?.trim()}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw fail(0, "A Clarity não respondeu.");
  }
  if (res.status === 401 || res.status === 403) throw fail(res.status, "A Clarity recusou o token. Gere outro em Settings → Data Export.");
  if (res.status === 429) throw fail(429, "O limite de 10 consultas por dia da Clarity acabou. Tente amanhã.");
  if (!res.ok) throw fail(res.status, "A Clarity está fora do ar no momento.");
  const j = (await res.json()) as unknown;
  return Array.isArray(j) ? (j as ClarityMetric[]) : [];
}

export async function test(c: Credentials): Promise<TestResult> {
  await insights(c, 1);
  return { ok: true, message: "Conectado à Clarity" };
}
