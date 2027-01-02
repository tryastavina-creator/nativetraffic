import { PLATFORM_LABEL, platformFromUtm } from "../registry";
import type { Credentials, DateRange, SpendRow, TestResult } from "../types";
import { cached, hashKey } from "../cache";
import { http, num } from "./http";

const BASE = "https://api.redtrack.io";

type Row = Record<string, unknown> & { date?: string; source?: string; source_title?: string };

/**
 * RedTrack returns many counters (conversions, total_purchases, convtype1…40).
 * Accounts that track the Shopify "Purchase" event fill total_purchases and
 * leave the generic `conversions` at 0, so for each metric we use the first
 * field, in priority order, that has a value anywhere in the response.
 */
const COST = ["cost", "total_cost", "spend"];
const CONVERSIONS = ["total_purchases", "purchases", "total_orders", "transactions", "total_conversions", "conversions", "approved"];
const REVENUE = ["total_revenue", "revenue", "total_orders_revenue", "pub_revenue"];

function chooseKey(rows: Row[], keys: string[]): string | undefined {
  return (
    keys.find((k) => rows.some((r) => num(r[k]) > 0)) ?? keys.find((k) => rows.some((r) => r[k] !== undefined))
  );
}

/** Which RedTrack field fed each metric in the last report (shown on the Conferência page). */
export let lastMapping: { conversions?: string; revenue?: string; cost?: string; ic?: string; icAuto?: boolean } = {};

/**
 * InitiateCheckout is one of the custom conversion types (convtype1…40). RedTrack's API doesn't say
 * which, so we read it from the funnel: checkout is the step right before purchase, i.e. the custom type
 * with the smallest volume that is still above front-end purchases and below clicks.
 * An explicit field in Configurações always wins.
 */
function detectIc(rows: Row[], purchaseKey: string | undefined, override?: string): { key?: string; auto: boolean } {
  if (override) return { key: override, auto: false };
  const total = (k: string) => rows.reduce((a, r) => a + num(r[k]), 0);
  const purchases = purchaseKey ? total(purchaseKey) : 0;
  const clicks = total("clicks");
  const candidates = [...new Set(rows.flatMap((r) => Object.keys(r)))]
    .filter((k) => /^convtype\d+$/.test(k))
    .map((k) => ({ k, t: total(k) }))
    .filter((x) => x.t > purchases && (!clicks || x.t <= clicks))
    .sort((a, b) => a.t - b.t);
  return { key: candidates[0]?.k, auto: true };
}

export async function test(c: Credentials): Promise<TestResult> {
  const today = new Date().toISOString().slice(0, 10);
  try {
    await reportLive(c, { from: today, to: today }, "date");
  } catch (e) {
    const status = /^(\d{3})\b/.exec((e as Error).message)?.[1];
    if (status === "401" || status === "403") throw new Error("O RedTrack recusou a chave. Confira a API key e se o plano inclui acesso à API.");
    if (status === "429") throw new Error("Muitas consultas seguidas ao RedTrack. Espere um minuto e tente de novo.");
    throw new Error("O RedTrack não respondeu. Tente de novo em alguns minutos.");
  }
  return { ok: true, message: "API key válida" };
}

/** Cached: RedTrack rate-limits hard (429), and the dashboard asks for the same report often. */
async function report(c: Credentials, range: DateRange, group: string, sourceIds?: string[]): Promise<Row[]> {
  return (await cached(hashKey("rt", c.apiKey, range, group, sourceIds ?? []), () => reportLive(c, range, group, sourceIds))).value;
}

async function reportLive(c: Credentials, range: DateRange, group: string, sourceIds?: string[]): Promise<Row[]> {
  const qs = new URLSearchParams({
    api_key: c.apiKey,
    date_from: range.from,
    date_to: range.to,
    group,
    per: "1000",
  });
  if (sourceIds?.length) qs.set("source_id", sourceIds.join(","));
  const res = await http<Row[] | { items?: Row[]; data?: Row[] }>(`${BASE}/report?${qs}`);
  return Array.isArray(res) ? res : (res.items ?? res.data ?? []);
}

/** Cost/revenue per day and traffic source as seen by RedTrack. */
export async function fetchSpend(c: Credentials, range: DateRange, icField?: string): Promise<SpendRow[]> {
  const rows = await report(c, range, "date,source");
  const k = {
    cost: chooseKey(rows, COST),
    revenue: chooseKey(rows, REVENUE),
    conversions: chooseKey(rows, CONVERSIONS),
  };
  const ic = detectIc(rows, k.conversions, icField);
  if (rows.length) lastMapping = { ...k, ic: ic.key, icAuto: ic.auto };
  const get = (r: Row, key?: string) => (key ? num(r[key]) : 0);
  return rows.map((r) => ({
    date: (r.date ?? range.from).slice(0, 10),
    platform: platformFromUtm(r.source_title ?? r.source),
    spend: get(r, k.cost),
    revenue: get(r, k.revenue),
    clicks: num(r.clicks),
    conversions: get(r, k.conversions),
    impressions: num(r.impressions),
    ic: ic.key ? num(r[ic.key]) : undefined,
  }));
}

export type RtCampaign = {
  id: string;
  name: string;
  source: string;
  spend: number;
  clicks: number;
  conversions: number;
  revenue: number;
  ic: number | null;
};

/** Cost per RedTrack campaign per day (used to take ignored campaigns out of the dashboard). */
export async function fetchCampaignDaily(c: Credentials, range: DateRange) {
  const rows = await report(c, range, "date,campaign");
  const cost = chooseKey(rows, COST);
  return rows.map((r) => ({
    id: String(r.campaign_id ?? r.id ?? ""),
    date: (r.date ?? range.from).slice(0, 10),
    platform: platformFromUtm(r.source_title ?? r.source),
    spend: cost ? num(r[cost]) : 0,
    clicks: num(r.clicks),
  }));
}

const NAME = ["campaign_title", "campaign_name", "campaign", "title", "name"];

/** Cost, clicks, purchases, revenue and (optionally) InitiateCheckout per RedTrack campaign. */
export async function fetchCampaigns(c: Credentials, range: DateRange, icField?: string): Promise<RtCampaign[]> {
  const rows = await report(c, range, "campaign");
  const k = {
    cost: chooseKey(rows, COST),
    revenue: chooseKey(rows, REVENUE),
    conversions: chooseKey(rows, CONVERSIONS),
  };
  const nameKey = NAME.find((n) => rows.some((r) => typeof r[n] === "string" && r[n]));
  const icKey = detectIc(rows, k.conversions, icField).key;
  return rows.map((r) => ({
    id: String(r.campaign_id ?? r.id ?? r[nameKey ?? "campaign"] ?? ""),
    name: String((nameKey && r[nameKey]) || r.campaign_id || "(sem nome)"),
    source: String(r.source_title ?? r.source ?? ""),
    spend: k.cost ? num(r[k.cost]) : 0,
    clicks: num(r.clicks),
    conversions: k.conversions ? num(r[k.conversions]) : 0,
    revenue: k.revenue ? num(r[k.revenue]) : 0,
    ic: icKey ? num(r[icKey]) : null,
  }));
}

/** Campaign and traffic source of one click; null when RedTrack no longer has it. Nothing else of the visit is kept. */
export async function fetchClick(c: Credentials, id: string): Promise<{ campaign: string; source: string } | null> {
  try {
    const r = await http<{ campaign?: string; source?: string }>(`${BASE}/tracks/${encodeURIComponent(id)}`, { headers: { "X-Auth-Token": c.apiKey }, signal: AbortSignal.timeout(8000) });
    const click = { campaign: String(r.campaign ?? "").trim(), source: String(r.source ?? "").trim() };
    return click.campaign || click.source ? click : null;
  } catch (e) {
    if (/^404\b/.test((e as Error).message)) return null;
    throw e;
  }
}

export type RtCampaignInfo = { id: string; title: string; status: string; url: string };

/** Finds the click URL in a RedTrack campaign object (field names vary): any http(s) string carrying the campaign id. */
function findTrackingUrl(obj: unknown, id: string): string {
  let best = "";
  const walk = (v: unknown, key = "") => {
    if (best) return;
    if (typeof v === "string") {
      if (/^https?:\/\//i.test(v) && (v.includes(id) || /track|click|url|link/i.test(key))) best = v;
      return;
    }
    if (Array.isArray(v)) v.forEach((x) => walk(x, key));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  walk(obj);
  if (best) return best;
  const o = obj as Record<string, unknown>;
  const domain = String(o.domain ?? o.domain_name ?? o.tracking_domain ?? "");
  return domain ? `https://${domain.replace(/^https?:\/\//, "").replace(/\/$/, "")}/${id}` : "";
}

/** RedTrack campaigns with their tracking link (GET /campaigns). */
export async function listCampaigns(c: Credentials): Promise<RtCampaignInfo[]> {
  return (
    await cached(hashKey("rt-campaigns", c.apiKey), async () => {
      const qs = new URLSearchParams({ api_key: c.apiKey, page: "1", per: "500" });
      const res = await http<unknown>(`${BASE}/campaigns?${qs}`);
      const list = (Array.isArray(res) ? res : ((res as { items?: unknown[]; data?: unknown[] }).items ?? (res as { data?: unknown[] }).data ?? [])) as Record<
        string,
        unknown
      >[];
      return list.map((x) => {
        const id = String(x.id ?? x._id ?? x.campaign_id ?? "");
        return {
          id,
          title: String(x.title ?? x.name ?? id),
          status: String(x.status ?? ""),
          url: findTrackingUrl(x, id),
        };
      });
    }, { ttl: 10 * 60_000 })
  ).value;
}

/** Ways to break down the report in the RedTrack page. */
export const RT_GROUPS = ["campaign", "source", "landing", "offer", "country", "device", "date"] as const;
export type RtGroup = (typeof RT_GROUPS)[number];
export type RtRow = { id: string; name: string; clicks: number; lpViews: number; lpClicks: number; ic: number | null; conversions: number; revenue: number; cost: number };

/** The same purchase, revenue and cost fields the rest of the CRM uses. */
export async function fetchBreakdown(c: Credentials, range: DateRange, group: RtGroup, icField?: string, sourceIds?: string[]): Promise<RtRow[]> {
  const rows = await report(c, range, group, sourceIds);
  const k = { cost: chooseKey(rows, COST), revenue: chooseKey(rows, REVENUE), conversions: chooseKey(rows, CONVERSIONS) };
  const ic = detectIc(rows, k.conversions, icField).key;
  const get = (r: Row, key?: string) => (key ? num(r[key]) : 0);
  return rows.map((r, i) => {
    const title = r[`${group}_title`] ?? r[group] ?? r[`${group}_id`];
    return {
      id: `${r[`${group}_id`] ?? title ?? ""}#${i}`,
      name: title ? String(title) : "Não informado",
      clicks: num(r.clicks),
      lpViews: num(r.lp_views),
      lpClicks: num(r.lp_clicks),
      ic: ic ? num(r[ic]) : null,
      conversions: get(r, k.conversions),
      revenue: get(r, k.revenue),
      cost: get(r, k.cost),
    };
  });
}

export type RtSource = { key: string; name: string; ids: string[] };
/** Traffic sources with data in the last 90 days, so one that is paused now can still be picked. Accounts of the same platform become one. */
export async function fetchSources(c: Credentials, today: string): Promise<RtSource[]> {
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - 89 * 86_400_000).toISOString().slice(0, 10);
  const out = new Map<string, RtSource>();
  for (const r of await report(c, { from, to: today }, "source")) {
    const id = String(r.source_id ?? "");
    if (!id) continue;
    const title = String(r.source_title ?? r.source ?? id);
    const platform = platformFromUtm(title);
    const known = platform !== "other" && platform !== "untracked";
    const key = known ? platform : id;
    const s = out.get(key) ?? { key, name: known ? (PLATFORM_LABEL[platform] ?? title) : title, ids: [] };
    if (!s.ids.includes(id)) s.ids.push(id);
    out.set(key, s);
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export type RtProblem = { critical: boolean; what: string; description: string; since?: string };
/** Open problems of RedTrack's Health Center: broken integrations, failing postbacks, domains. */
export async function fetchProblems(c: Credentials): Promise<RtProblem[]> {
  return (
    await cached(
      hashKey("rt-health", c.apiKey),
      async () => {
        const r = await http<{ items?: { severity?: string; description?: string; object_id?: string; first_seen_at?: string; details?: { title?: string } }[] }>(
          `${BASE}/health-center/findings?${new URLSearchParams({ api_key: c.apiKey, status: "open", per_page: "50" })}`,
        );
        return (r.items ?? []).map((x) => ({ critical: x.severity === "critical", what: x.details?.title ?? x.object_id ?? "", description: x.description ?? "", since: x.first_seen_at }));
      },
      { ttl: 30 * 60_000 },
    )
  ).value;
}
