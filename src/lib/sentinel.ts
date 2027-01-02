import "server-only";
import { syncOrders } from "./crmOrders";
import { computeMetrics } from "./metrics";
import { evaluate, maxCpaOf, type CampaignInput, type CampaignWindow, type Finding, type SentinelConfig, type SentinelInput } from "./sentinelRules";
import { readDoc, writeDoc } from "./store";
import { computeTrafficTree, type TrafficTree, type TreeCampaign } from "./trafficTree";
import type { DateRange } from "./types";

/**
 * Sentinela: every 20 minutes compares campaigns and store with the rules and keeps the alerts. It only proposes; the
 * change itself is made by a person in Tráfego.
 */
export type Alert = Finding & {
  firstSeen: string;
  lastSeen: string;
  status: "aberto" | "adiado" | "resolvido";
  /** Hidden until then; comes back if the problem is still there. */
  until?: string;
};

export type SentinelState = {
  config: SentinelConfig;
  alerts: Record<string, Alert>;
  lastRunAt?: string;
  lastError?: string;
  maxCpa?: ReturnType<typeof maxCpaOf>;
  /** Campaigns looked at in the last run. */
  checked?: number;
};

const DOC = "sentinel";
const DAY = 86400_000;
const EMPTY: SentinelState = { config: {}, alerts: {} };

let chain: Promise<unknown> = Promise.resolve();
/** One change at a time, always over the latest saved state. */
function update(fn: (s: SentinelState) => SentinelState): Promise<SentinelState> {
  const job = async () => {
    const next = fn(await readDoc<SentinelState>(DOC, EMPTY));
    await writeDoc(DOC, next);
    return next;
  };
  const p = chain.then(job, job);
  chain = p.catch(() => {});
  return p;
}

const effective = (a: Alert, now = Date.now()): Alert =>
  a.status === "adiado" && a.until && Date.parse(a.until) <= now ? { ...a, status: "aberto", until: undefined } : a;

export async function getSentinel() {
  const s = await readDoc<SentinelState>(DOC, EMPTY);
  const rank = { alta: 0, media: 1, oportunidade: 2 };
  const alerts = Object.values(s.alerts)
    .map((a) => effective(a))
    .sort((a, b) => rank[a.severity] - rank[b.severity] || b.lastSeen.localeCompare(a.lastSeen));
  return { ...s, alerts };
}

export function snooze(key: string, days: number) {
  return update((s) => {
    const a = s.alerts[key];
    if (!a || a.status === "resolvido") return s;
    return { ...s, alerts: { ...s.alerts, [key]: { ...a, status: "adiado", until: new Date(Date.now() + days * DAY).toISOString() } } };
  });
}

export function reopen(key: string) {
  return update((s) => {
    const a = s.alerts[key];
    if (!a || a.status !== "adiado") return s;
    return { ...s, alerts: { ...s.alerts, [key]: { ...a, status: "aberto", until: undefined } } };
  });
}

export const saveConfig = (config: SentinelConfig) => update((s) => ({ ...s, config }));

let running: Promise<void> | null = null;
export function runSentinel(): Promise<void> {
  running ??= run()
    .catch(async (e) => {
      console.error("sentinela", e);
      await update((s) => ({ ...s, lastError: "A última verificação falhou. Os alertas abaixo são da anterior." }));
    })
    .finally(() => {
      running = null;
    });
  return running;
}

/** Store calendar: the day has to be closed there, not in UTC. */
function closedDays() {
  const tz = process.env.STORE_TIMEZONE || "America/New_York";
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const back = (k: number) => new Date(Date.parse(`${today}T00:00:00Z`) - k * DAY).toISOString().slice(0, 10);
  return { today, back };
}

/** RedTrack-only campaigns are left out: without status, budget or the sales it missed, "pause it" would be a guess. */
const campaignsOf = (t: TrafficTree) =>
  t.platforms.flatMap((p) => p.accounts.flatMap((a) => a.campaigns.filter((c) => !c.viaRedtrack).map((c) => ({ c, where: `${p.label} · ${a.label}` }))));

async function run() {
  const sync = await syncOrders();
  // No store connected: the panel is in demo mode, there is nothing to watch.
  if (!sync) return;
  const { today, back } = closedDays();
  const r = (from: string, to: string): DateRange => ({ from, to });
  const [now, d7, d3] = await Promise.all([
    computeTrafficTree(r(back(7), today)),
    computeTrafficTree(r(back(7), back(1))),
    computeTrafficTree(r(back(3), back(1))),
  ]);
  const [month, week] = [await computeMetrics(r(back(30), back(1))), await computeMetrics(r(back(7), back(1)))];
  const { config } = await readDoc<SentinelState>(DOC, EMPTY);

  const problems: SentinelInput["problems"] = [];
  const add = (text: string, blocking: boolean) => {
    if (!problems.some((p) => p.text === text)) problems.push({ text, blocking });
  };
  if (sync.lastError) add(sync.lastError, true);
  for (const w of [now, d7, d3, month, week].flatMap((x) => x.warnings)) add(w, w.startsWith("Shopify"));
  // The numbers can come from an old cache when a source is down for hours.
  if ([now, d7, d3].some((t) => Date.now() - Date.parse(t.cachedAt) > 2 * 3600_000)) add("Tráfego: números com mais de 2 horas.", true);

  const pick = (c?: TreeCampaign): CampaignWindow => ({
    spend: c?.spend ?? 0,
    sales: c?.sales ?? 0,
    revenue: c?.revenue ?? 0,
    profit: c?.profit ?? 0,
    ic: c?.ic ?? null,
  });
  const index = (t: TrafficTree) => new Map(campaignsOf(t).map(({ c }) => [c.key, c]));
  const [i7, i3] = [index(d7), index(d3)];
  const campaigns: CampaignInput[] = campaignsOf(now).map(({ c, where }) => ({
    key: c.key,
    name: c.name,
    where,
    active: c.active,
    needsLink: c.needsLink,
    dailyBudget: c.group?.shared ? undefined : c.dailyBudget,
    now: pick(c),
    d7: pick(i7.get(c.key)),
    d3: pick(i3.get(c.key)),
  }));

  const input: SentinelInput = {
    problems,
    config,
    month: {
      sales: month.kpis.sales,
      revenue: month.kpis.revenue,
      refunds: month.kpis.refunds,
      costs: month.kpis.productCost + month.kpis.shipping + month.kpis.fees,
      refundRate: month.kpis.refundRate,
    },
    days: month.daily.map((d) => ({ date: d.date, sales: d.sales, spend: d.investment })),
    week: {
      orders: week.kpis.sales,
      untracked: week.untracked.length,
      tracking: week.reconciliation.map((x) => ({
        label: x.label,
        shopify: x.shopifyOrders + x.shopifyUpsells,
        redtrack: x.rtConversions,
        bad: x.status === "bad",
      })),
    },
    campaigns,
  };
  await saveFindings(evaluate(input), problems.length > 0, maxCpaOf(input), campaigns.length);
}

function saveFindings(found: Finding[], partial: boolean, maxCpa: SentinelState["maxCpa"], checked: number) {
  const at = new Date().toISOString();
  return update((s) => {
    const alerts: Record<string, Alert> = {};
    const keys = new Set(found.map((f) => f.key));
    for (const [k, a] of Object.entries(s.alerts)) {
      if (keys.has(k)) continue;
      if (a.status === "resolvido") {
        if (Date.parse(a.lastSeen) > Date.now() - 30 * DAY) alerts[k] = a;
      } else if (partial && a.kind !== "dados") {
        // With a source missing, not finding the problem again doesn't mean it is gone.
        alerts[k] = a;
      } else alerts[k] = { ...a, status: "resolvido", until: undefined };
    }
    for (const f of found) {
      const old = s.alerts[f.key];
      const live = old && old.status !== "resolvido" ? effective(old) : undefined;
      alerts[f.key] = { ...f, firstSeen: live?.firstSeen ?? at, lastSeen: at, status: live?.status ?? "aberto", until: live?.until };
    }
    return { config: s.config, alerts, lastRunAt: at, maxCpa, checked };
  });
}
