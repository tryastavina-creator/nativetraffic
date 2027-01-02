import { NextResponse } from "next/server";
import { aftersellSyncing, readAftersell, syncAftersell, type AftersellDoc } from "@/lib/aftersell";
import { listAcceptedOffers } from "@/lib/connectors/shopify";
import { getConnection } from "@/lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PERIODS = [7, 30, 60];
export type AftersellSales = {
  currency: string;
  timeZone: string;
  accepted: number;
  orders: number;
  added: number;
  days: { date: string; added: number; accepted: number }[];
  recent: { name: string; createdAt: string; first: number; total: number; added: number }[];
};
export type AftersellData = AftersellDoc & { connection: { ok: boolean; message: string } | null; syncing: boolean; shopify: boolean; sales?: AftersellSales; salesError?: string };

/** ?days=7|30|60 · ?live=1 → only the state of the connection. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const days = PERIODS.includes(Number(q.get("days"))) ? Number(q.get("days")) : 30;
  const [conn, shop, doc] = await Promise.all([getConnection("aftersell"), getConnection("shopify"), readAftersell()]);
  const body: AftersellData = { ...doc, connection: conn ? { ok: !!conn.lastTestOk, message: conn.lastTestMessage ?? "" } : null, syncing: aftersellSyncing(), shopify: !!shop?.lastTestOk };
  if (body.shopify && q.get("live") !== "1") {
    try {
      const s = await listAcceptedOffers(shop!.credentials, PERIODS);
      const list = s.offers.filter((o) => o.day >= s.starts[days]);
      const by = new Map<string, { date: string; added: number; accepted: number }>();
      for (const d = new Date(`${s.starts[days]}T00:00:00Z`); d.toISOString().slice(0, 10) <= s.today; d.setUTCDate(d.getUTCDate() + 1)) {
        const date = d.toISOString().slice(0, 10);
        by.set(date, { date, added: 0, accepted: 0 });
      }
      for (const o of list) {
        const b = by.get(o.day);
        if (b) {
          b.added += o.added;
          b.accepted++;
        }
      }
      body.sales = {
        currency: s.currency,
        timeZone: s.timeZone,
        accepted: list.length,
        orders: s.counts[days],
        added: list.reduce((a, o) => a + o.added, 0),
        days: [...by.values()],
        recent: list.slice(0, 50).map(({ day: _day, ...o }) => o),
      };
    } catch {
      body.salesError = "Não foi possível ler os pedidos da Shopify agora. Tente de novo em alguns minutos.";
    }
  }
  return NextResponse.json(body);
}

/** Reads AfterSell again; answers at once. */
export async function POST() {
  if (!(await getConnection("aftersell"))) return NextResponse.json({ error: "Entre no AfterSell primeiro." }, { status: 400 });
  void syncAftersell(true).catch(() => {});
  return NextResponse.json({ ok: true }, { status: 202 });
}
