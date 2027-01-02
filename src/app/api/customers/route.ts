import { NextResponse } from "next/server";
import { withClickOrigin } from "@/lib/clickOrigin";
import { listCrmOrders, syncOrders, syncState } from "@/lib/crmOrders";
import { buildCustomers, byOrigin, summarize } from "@/lib/customers";
import { orderCosts } from "@/lib/orderCosts";
import { getSettings, getSupplierCosts } from "@/lib/store";
import { whopFeeRates } from "@/lib/whopFees";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const PAGE = 50;

/** ?q=<order, product, campaign or country>&origin=<platform>&repeat=1&sort=recent|margin|orders&page=0 */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const [saved, settings, costs, sync, fees] = await Promise.all([listCrmOrders(), getSettings(), getSupplierCosts(), syncState(), whopFeeRates()]);
  const orders = await withClickOrigin(saved);
  const all = buildCustomers(orders, orderCosts(settings, costs, fees).marginFor);

  const q = (p.get("q") ?? "").trim().toLowerCase();
  const origin = p.get("origin") ?? "";
  const list = all.filter(
    (c) =>
      (!origin || c.origin === origin) &&
      (!p.get("repeat") || c.orders + c.missingOrders > 1) &&
      (!q ||
        c.id === q ||
        c.country?.toLowerCase() === q ||
        c.campaign?.toLowerCase().includes(q) ||
        c.products.some((x) => x.toLowerCase().includes(q)) ||
        c.history.some((h) => h.name.toLowerCase().replace("#", "") === q.replace("#", ""))),
  );
  const sort = p.get("sort") ?? "recent";
  list.sort((a, b) =>
    sort === "margin" ? b.margin - a.margin : sort === "orders" ? b.orders - a.orders || b.revenue - a.revenue : b.lastDate.localeCompare(a.lastDate),
  );
  const page = Math.max(0, Math.floor(Number(p.get("page")) || 0));
  return NextResponse.json({
    currency: settings.currency,
    sync,
    summary: summarize(all, orders),
    origins: byOrigin(all),
    total: list.length,
    pageSize: PAGE,
    customers: list.slice(page * PAGE, (page + 1) * PAGE),
  });
}

/** Sync with Shopify now. */
export async function POST() {
  const sync = await syncOrders();
  if (!sync) return NextResponse.json({ error: "Conecte a loja na aba Shopify." }, { status: 400 });
  if (sync.lastError) return NextResponse.json({ error: sync.lastError }, { status: 502 });
  return NextResponse.json({ sync });
}
