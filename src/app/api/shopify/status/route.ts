import { NextResponse } from "next/server";
import { shopify } from "@/lib/connectors";
import { listCrmOrders, syncProgress, syncState, type SyncProgress, type SyncState } from "@/lib/crmOrders";
import { originLabel, originOf } from "@/lib/customers";
import { localDay } from "@/lib/connectors/shopify";
import { SHOPIFY_SCOPES, redirectUri } from "@/lib/shopifyOAuth";
import { getConnection, getSettings, redact } from "@/lib/store";

export const dynamic = "force-dynamic";

export type ShopifyStatus = {
  connection: { shop: string; clientId: string; clientSecret: string; accessToken: string; ok: boolean; message: string } | null;
  callback: string;
  neededScopes: string[];
  /** null = could not ask Shopify. */
  scopes: string[] | null;
  sync: SyncState;
  progress: SyncProgress | null;
  currency: string;
  orders: { count: number; firstDate?: string; lastDate?: string; withCustomer: number };
  days: { date: string; orders: number; revenue: number }[];
  recent: { id: string; name: string; createdAt: string; total: number; original?: { total: number; currency: string }; refunded: number; country?: string; product: string; origin: string; originLabel: string }[];
};

/** ?live=1 → only how far the sync is (asked every second while it runs). */
export async function GET(req: Request) {
  if (new URL(req.url).searchParams.get("live")) return NextResponse.json({ progress: syncProgress() });

  const conn = await getConnection("shopify");
  const [sync, orders, settings, scopes] = await Promise.all([
    syncState(),
    listCrmOrders(),
    getSettings(),
    conn?.lastTestOk ? shopify.grantedScopes(conn.credentials).catch(() => null) : null,
  ]);
  const days = new Map<string, { orders: number; revenue: number }>();
  // The last 30 days as the store counts them.
  const today = localDay(new Date().toISOString(), sync.timeZone ?? process.env.STORE_TIMEZONE ?? "UTC");
  for (let back = 29; back >= 0; back--) {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - back);
    days.set(d.toISOString().slice(0, 10), { orders: 0, revenue: 0 });
  }
  for (const o of orders) {
    const d = days.get(o.date);
    if (d) {
      d.orders++;
      d.revenue += o.total;
    }
  }
  const c = conn ? redact(conn).credentials : null;
  const body: ShopifyStatus = {
    connection: c && {
      shop: c.shop ?? "",
      clientId: c.clientId ?? "",
      clientSecret: c.clientSecret ?? "",
      accessToken: c.accessToken ?? "",
      ok: !!conn?.lastTestOk,
      message: conn?.lastTestMessage ?? "",
    },
    callback: redirectUri(req),
    neededScopes: SHOPIFY_SCOPES.split(","),
    scopes,
    sync,
    progress: syncProgress(),
    currency: settings.currency,
    orders: {
      count: orders.length,
      firstDate: orders[0]?.date,
      lastDate: orders.at(-1)?.date,
      withCustomer: orders.filter((o) => o.customerId).length,
    },
    days: [...days].map(([date, d]) => ({ date, ...d })),
    recent: orders
      .slice(-10)
      .reverse()
      .map((o) => ({
        id: o.id,
        name: o.name ?? o.id,
        createdAt: o.createdAt,
        total: o.total,
        original: o.original,
        refunded: o.refunded,
        country: o.country,
        product: o.lines.map((l) => (l.quantity > 1 ? `${l.quantity}× ${l.product}` : l.product)).join(", "),
        origin: originOf(o),
        originLabel: originLabel(originOf(o)),
      })),
  };
  return NextResponse.json(body);
}
