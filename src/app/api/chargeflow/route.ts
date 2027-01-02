import { NextResponse } from "next/server";
import { chargeflowSyncing, readChargeflow, syncChargeflow, type ChargeflowDoc } from "@/lib/chargeflow";
import { getConnection } from "@/lib/store";

export const dynamic = "force-dynamic";

export type ChargeflowData = ChargeflowDoc & { connection: { ok: boolean; message: string } | null; syncing: boolean };

export async function GET() {
  const conn = await getConnection("chargeflow");
  const body: ChargeflowData = { ...(await readChargeflow()), connection: conn ? { ok: !!conn.lastTestOk, message: conn.lastTestMessage ?? "" } : null, syncing: chargeflowSyncing() };
  return NextResponse.json(body);
}

/** Starts a sync and answers at once. */
export async function POST() {
  if (!(await getConnection("chargeflow"))) return NextResponse.json({ error: "Conecte a Chargeflow primeiro." }, { status: 400 });
  void syncChargeflow().catch(() => {});
  return NextResponse.json({ ok: true }, { status: 202 });
}
