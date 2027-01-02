import { NextResponse } from "next/server";
import { klaviyoSyncing, readKlaviyo, syncKlaviyo, type KlaviyoDoc } from "@/lib/klaviyo";
import { getConnection } from "@/lib/store";

export const dynamic = "force-dynamic";

export type KlaviyoData = KlaviyoDoc & { connection: { ok: boolean; message: string } | null; syncing: boolean };

export async function GET() {
  const conn = await getConnection("klaviyo");
  const body: KlaviyoData = { ...(await readKlaviyo()), connection: conn ? { ok: !!conn.lastTestOk, message: conn.lastTestMessage ?? "" } : null, syncing: klaviyoSyncing() };
  return NextResponse.json(body);
}

/** Starts a sync and answers at once. */
export async function POST() {
  if (!(await getConnection("klaviyo"))) return NextResponse.json({ error: "Conecte a Klaviyo primeiro." }, { status: 400 });
  void syncKlaviyo(true).catch(() => {});
  return NextResponse.json({ ok: true }, { status: 202 });
}
