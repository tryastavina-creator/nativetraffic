import { NextResponse } from "next/server";
import { syncOrders, syncProgress } from "@/lib/crmOrders";
import { getConnection } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Starts a sync and answers at once: a first import can take minutes. Progress comes from /api/shopify/status. */
export async function POST(req: Request) {
  if (!(await getConnection("shopify"))) return NextResponse.json({ error: "Conecte a loja primeiro." }, { status: 400 });
  const { full } = (await req.json().catch(() => ({}))) as { full?: boolean };
  // Failures are saved in the sync state, which the page reads.
  void syncOrders({ full: full === true }).catch(() => {});
  return NextResponse.json({ progress: syncProgress() }, { status: 202 });
}
