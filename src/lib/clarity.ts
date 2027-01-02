import "server-only";
import { clarity } from "./connectors";
import type { ClarityMetric } from "./connectors/clarity";
import { getConnection, readDoc, writeDoc } from "./store";

/**
 * Clarity only gives the last 1 to 3 days and 10 requests a day, so the CRM reads it once every 24 hours and keeps the
 * history itself, in the "clarity" document.
 */
type Row = {
  page: string;
  device: string;
  sessions: number;
  /** Sums weighted by session, so days and devices can be added up. The weight is missing when Clarity gave no value. */
  scroll?: number;
  active?: number;
  /** Sessions in which it happened. */
  dead?: number;
  rage?: number;
  back?: number;
  error?: number;
};
type Snapshot = { at: string; days: number; rows: Row[]; /** Clarity cut the list at 1,000 lines. */ cut?: boolean };
type Doc = { snapshots: Snapshot[]; lastTryAt?: string; error?: string };
const DOC = "clarity";
const HOUR = 3600_000;
const KEEP_DAYS = 90;

const g = globalThis as unknown as { __ntClarity?: Promise<void> | null };

const n = (v: unknown) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? undefined : Number(v));
/** Field by name, whatever its capitals ("URL", "Url"). */
const field = (o: Record<string, unknown>, name: string) => o[Object.keys(o).find((k) => k.toLowerCase() === name.toLowerCase()) ?? ""];

/** Address without what changes at every click (gclid, click ids…). */
function pageOf(url: unknown) {
  try {
    const u = new URL(String(url));
    return `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "") || "/"}`;
  } catch {
    return "";
  }
}

export function toRows(metrics: ClarityMetric[]): Row[] {
  const rows = new Map<string, Row>();
  // Session count of each address as Clarity sends it, to weigh its averages.
  const raw = new Map<string, number>();
  const keyOf = (i: Record<string, unknown>) => `${String(field(i, "url"))}|${String(field(i, "device") ?? "")}`;
  const of = (name: string) => metrics.find((m) => m.metricName?.toLowerCase().replace(/\s/g, "") === name)?.information ?? [];
  const row = (i: Record<string, unknown>) => {
    const page = pageOf(field(i, "url"));
    if (!page) return;
    const device = String(field(i, "device") ?? "");
    const k = `${page}|${device}`;
    const r = rows.get(k) ?? { page, device, sessions: 0 };
    rows.set(k, r);
    return r;
  };
  for (const i of of("traffic")) {
    const r = row(i);
    const s = n(field(i, "totalSessionCount")) ?? 0;
    if (!r) continue;
    r.sessions += s;
    raw.set(keyOf(i), (raw.get(keyOf(i)) ?? 0) + s);
  }
  const average = (metric: string, name: string, to: "scroll" | "active") => {
    for (const i of of(metric)) {
      const v = n(field(i, name));
      const r = v === undefined ? undefined : row(i);
      if (r) r[to] = (r[to] ?? 0) + v! * (raw.get(keyOf(i)) ?? 0);
    }
  };
  average("scrolldepth", "averageScrollDepth", "scroll");
  average("engagementtime", "activeTime", "active");
  const share = (metric: string, to: "dead" | "rage" | "back" | "error") => {
    for (const i of of(metric)) {
      const pct = n(field(i, "sessionsWithMetricPercentage"));
      const r = pct === undefined ? undefined : row(i);
      if (r) r[to] = (r[to] ?? 0) + ((n(field(i, "sessionsCount")) ?? raw.get(keyOf(i)) ?? 0) * pct!) / 100;
    }
  };
  share("deadclickcount", "dead");
  share("rageclickcount", "rage");
  share("quickbackclick", "back");
  share("scripterrorcount", "error");
  return [...rows.values()].filter((r) => r.sessions > 0);
}

/** Reads Clarity when 24 hours have passed since the last reading. A failure waits 3 hours, to spare the daily limit. */
export function syncClarity(): Promise<void> {
  g.__ntClarity ??= run().finally(() => {
    g.__ntClarity = null;
  });
  return g.__ntClarity;
}
async function run() {
  const conn = await getConnection("clarity");
  if (!conn?.lastTestOk) return;
  const d = await readDoc<Doc>(DOC, { snapshots: [] });
  const last = d.snapshots.at(-1);
  const since = last ? Date.now() - Date.parse(last.at) : Infinity;
  if (since < 24 * HOUR) return;
  // Reconnected after the failure: tries again at once.
  if (d.error && d.lastTryAt && d.lastTryAt > (conn.lastTestAt ?? "") && Date.now() - Date.parse(d.lastTryAt) < 3 * HOUR) return;
  const days = Math.min(3, Math.max(1, Math.floor(since / (24 * HOUR)))) as 1 | 2 | 3;
  const at = new Date().toISOString();
  try {
    const metrics = await clarity.insights(conn.credentials, days);
    d.snapshots.push({ at, days, rows: toRows(metrics), cut: metrics.some((m) => (m.information?.length ?? 0) >= 1000) || undefined });
    d.snapshots = d.snapshots.filter((s) => Date.now() - Date.parse(s.at) < KEEP_DAYS * 24 * HOUR);
    d.error = undefined;
  } catch (e) {
    d.error = (e as Error).message;
  }
  d.lastTryAt = at;
  await writeDoc(DOC, d);
}

export type PageStats = {
  page: string;
  sessions: number;
  mobile: number;
  /** Averages and shares; undefined when Clarity didn't give them. */
  scroll?: number;
  activeSeconds?: number;
  deadPct?: number;
  ragePct?: number;
  backPct?: number;
  errorPct?: number;
  verdict: { text: string; tone: "good" | "bad" | "flat" };
};

const MIN_SESSIONS = 50;
/** The strongest sign of trouble in a page, in plain words. */
export function verdict(p: Omit<PageStats, "verdict">): PageStats["verdict"] {
  if (p.sessions < MIN_SESSIONS) return { text: "Poucas visitas para concluir", tone: "flat" };
  if ((p.errorPct ?? 0) >= 10) return { text: "Página com erro técnico", tone: "bad" };
  if (p.scroll !== undefined && p.scroll < 30) return { text: "Muita gente sai no começo", tone: "bad" };
  if ((p.ragePct ?? 0) >= 3) return { text: "Cliques repetidos: algo não responde", tone: "bad" };
  if ((p.deadPct ?? 0) >= 15) return { text: "Clicam onde não há link", tone: "bad" };
  if ((p.backPct ?? 0) >= 20) return { text: "Muita gente volta logo", tone: "bad" };
  if (p.scroll === undefined || p.deadPct === undefined || p.ragePct === undefined) return { text: "Faltam dados da Clarity", tone: "flat" };
  return { text: "Sem sinal de problema", tone: "good" };
}

export async function clarityView(days: number) {
  const d = await readDoc<Doc>(DOC, { snapshots: [] });
  const from = Date.now() - days * 24 * HOUR;
  const used = d.snapshots.filter((s) => Date.parse(s.at) >= from);
  const pages = new Map<string, Row & { mobile: number }>();
  const total: Row & { mobile: number } = { page: "", device: "", sessions: 0, mobile: 0 };
  for (const s of used)
    for (const r of s.rows) {
      const p = pages.get(r.page) ?? { page: r.page, device: "", sessions: 0, mobile: 0 };
      pages.set(r.page, p);
      for (const t of [p, total]) {
        t.sessions += r.sessions;
        if (/mobile|tablet/i.test(r.device)) t.mobile += r.sessions;
        for (const k of ["scroll", "active", "dead", "rage", "back", "error"] as const) if (r[k] !== undefined) t[k] = (t[k] ?? 0) + r[k]!;
      }
    }
  const stats = (r: Row & { mobile: number }): PageStats => {
    const per = (v?: number, by = 1) => (v === undefined || !r.sessions ? undefined : (v / r.sessions) * by);
    const p = {
      page: r.page,
      sessions: r.sessions,
      mobile: r.sessions ? r.mobile / r.sessions : 0,
      scroll: per(r.scroll),
      activeSeconds: per(r.active),
      deadPct: per(r.dead, 100),
      ragePct: per(r.rage, 100),
      backPct: per(r.back, 100),
      errorPct: per(r.error, 100),
    };
    return { ...p, verdict: verdict(p) };
  };
  const last = d.snapshots.at(-1);
  return {
    total: stats(total),
    pages: [...pages.values()].map(stats).sort((a, b) => b.sessions - a.sessions).slice(0, 200),
    /** Days of data inside the period. */
    days: used.reduce((s, x) => s + x.days, 0),
    cut: used.some((s) => s.cut),
    lastAt: last?.at,
    nextAt: last ? new Date(Date.parse(last.at) + 24 * HOUR).toISOString() : undefined,
    error: d.error,
  };
}
