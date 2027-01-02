import { NextResponse } from "next/server";
import { localDay } from "@/lib/connectors/shopify";
import { listCrmOrders, syncState, type SyncProgress } from "@/lib/crmOrders";
import { getConnection, redact } from "@/lib/store";
import type { WhopPayment } from "@/lib/types";
import { listWhopPayments, whopProgress, whopState, type WhopState } from "@/lib/whopPayments";
import { isOpenDispute, isPaid, matchOrders, totalsOf, viaWhop, type WhopTotals } from "@/lib/whopStats";

export const dynamic = "force-dynamic";

export type WhopRow = WhopPayment & { order?: string };
export type WhopStatus = {
  connection: { apiKey: string; ok: boolean; message: string } | null;
  sync: WhopState;
  progress: SyncProgress | null;
  timeZone: string;
  saved: { count: number; firstDate?: string; lastDate?: string };
  /** Everything below: last 30 days, in one currency (never added across currencies). */
  currency: string;
  currencies: string[];
  totals: WhopTotals;
  openDisputes: WhopRow[];
  days: { date: string; received: number; payments: number }[];
  /** null = no Shopify orders to compare with. */
  match: { paid: number; matched: number; without: WhopRow[]; ordersOnly: string[] } | null;
  recent: WhopRow[];
};

/** ?currency=USD; ?live=1 → only how far the sync is. */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  if (params.get("live")) return NextResponse.json({ progress: whopProgress() });

  const [conn, sync, all, orders, shop] = await Promise.all([getConnection("whop"), whopState(), listWhopPayments(), listCrmOrders(), syncState()]);
  const timeZone = shop.timeZone ?? process.env.STORE_TIMEZONE ?? "UTC";
  const dayOf = (iso: string) => localDay(iso, timeZone);
  const today = dayOf(new Date().toISOString());
  const dates = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 29 + i);
    return d.toISOString().slice(0, 10);
  });

  // Most used currency first.
  const uses = new Map<string, number>();
  for (const p of all) if (isPaid(p)) uses.set(p.currency, (uses.get(p.currency) ?? 0) + 1);
  const currencies = [...uses].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  const asked = params.get("currency") ?? "";
  const currency = currencies.includes(asked) ? asked : (currencies[0] ?? "USD");

  const pairs = matchOrders(all, orders);
  const row = (p: WhopPayment): WhopRow => ({ ...p, order: pairs.get(p.id)?.name });
  const when = (p: WhopPayment) => dayOf(p.paidAt ?? p.createdAt);
  const recentAll = all.filter((p) => when(p) >= dates[0]);
  const list = recentAll.filter((p) => p.currency === currency);
  const days = new Map(dates.map((d) => [d, { received: 0, payments: 0 }]));
  for (const p of list) {
    const d = isPaid(p) && days.get(when(p));
    if (d) {
      d.received += p.total;
      d.payments++;
    }
  }

  // Compare only while both sides have data: from the first saved order (or payment) on.
  let match: WhopStatus["match"] = null;
  if (orders.length && all.length) {
    const from = [dates[0], orders[0].date, dayOf(all[0].createdAt)].sort().at(-1)!;
    const paid = recentAll.filter((p) => isPaid(p) && when(p) >= from);
    const used = new Set([...pairs.values()].map((o) => o.id));
    match = {
      paid: paid.length,
      matched: paid.filter((p) => pairs.has(p.id)).length,
      without: paid.filter((p) => !pairs.has(p.id)).reverse().slice(0, 20).map(row),
      ordersOnly: orders.filter((o) => viaWhop(o) && o.date >= from && !used.has(o.id)).reverse().slice(0, 20).map((o) => o.name ?? o.id),
    };
  }

  const body: WhopStatus = {
    connection: conn ? { apiKey: redact(conn).credentials.apiKey, ok: !!conn.lastTestOk, message: conn.lastTestMessage ?? "" } : null,
    sync,
    progress: whopProgress(),
    timeZone,
    saved: { count: all.length, firstDate: all[0] && dayOf(all[0].createdAt), lastDate: all.length ? dayOf(all.at(-1)!.createdAt) : undefined },
    currency,
    currencies,
    totals: totalsOf(list),
    openDisputes: all.filter(isOpenDispute).reverse().map(row),
    days: [...days].map(([date, d]) => ({ date, ...d })),
    match,
    recent: all.slice(-12).reverse().map(row),
  };
  return NextResponse.json(body);
}
