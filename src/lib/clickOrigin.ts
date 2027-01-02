import "server-only";
import { redtrack } from "./connectors";
import { platformFromOrder } from "./registry";
import { getConnection, readDoc, writeDoc } from "./store";
import type { Order } from "./types";

/**
 * Source of the orders that came without UTM but carry RedTrack's click id (Voss Checkout creates the order, so
 * Shopify never sees the visit). Each click is asked for once and saved: a click never changes campaign.
 */
type Origin = { campaign: string; source: string };
type Saved = Record<string, Origin>;

const DOC = "rt_clicks";
/** Lookups per read: a store with a long history fills in over a few page loads instead of hitting the rate limit. */
const MAX = 40;
const PARALLEL = 4;
const RETRY_MS = 10 * 60_000;

/** On globalThis: routes and the background job are bundled apart, and must not look up the same clicks twice. */
const g = globalThis as unknown as { __ntClicks?: { queue: Promise<unknown>; retryAt: Map<string, number> } };
const live = (g.__ntClicks ??= { queue: Promise.resolve(), retryAt: new Map() });

const needsOrigin = (o: Order) => !!o.clickId && ["untracked", "other"].includes(platformFromOrder(o));

async function lookUp(ids: string[]): Promise<Saved> {
  const saved = await readDoc<Saved>(DOC, {});
  const now = Date.now();
  const missing = ids.filter((id) => !saved[id] && (live.retryAt.get(id) ?? 0) < now).slice(0, MAX);
  if (!missing.length) return saved;
  const conn = await getConnection("redtrack");
  if (!conn) return saved;
  let found = 0;
  for (let i = 0; i < missing.length; i += PARALLEL) {
    const batch = missing.slice(i, i + PARALLEL);
    const res = await Promise.allSettled(batch.map((id) => redtrack.fetchClick(conn.credentials, id)));
    res.forEach((r, j) => {
      if (r.status === "fulfilled" && r.value) {
        saved[batch[j]] = r.value;
        found++;
      } else live.retryAt.set(batch[j], now + RETRY_MS);
    });
    // Refused or rate-limited for all of them: the rest would fail the same way.
    if (res.every((r) => r.status === "rejected")) break;
  }
  if (found) await writeDoc(DOC, saved);
  return saved;
}

/** The same orders, with source and campaign filled in from the click. Never fails: without an answer they stay as they came. */
export async function withClickOrigin<T extends Order>(orders: T[]): Promise<T[]> {
  const ids = [...new Set(orders.filter(needsOrigin).map((o) => o.clickId!))];
  if (!ids.length) return orders;
  const run = live.queue.then(() => lookUp(ids));
  live.queue = run.catch(() => {});
  const saved = await run.catch(() => ({}) as Saved);
  return orders.map((o) => {
    const c = needsOrigin(o) ? saved[o.clickId!] : undefined;
    return c ? { ...o, utmSource: c.source || o.utmSource, utmCampaign: c.campaign || o.utmCampaign } : o;
  });
}
