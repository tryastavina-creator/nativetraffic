import { NextResponse } from "next/server";
import { clarityView, syncClarity } from "@/lib/clarity";
import { getConnection } from "@/lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export type ClarityData = Awaited<ReturnType<typeof clarityView>> & { connection: { ok: boolean; message: string } | null };

/** ?days=7|30|90 */
export async function GET(req: Request) {
  const days = Math.min(90, Math.max(1, Number(new URL(req.url).searchParams.get("days")) || 7));
  const conn = await getConnection("clarity");
  const body: ClarityData = { ...(await clarityView(days)), connection: conn ? { ok: !!conn.lastTestOk, message: conn.lastTestMessage ?? "" } : null };
  return NextResponse.json(body);
}

/** Reads Clarity now if the daily reading is due. */
export async function POST() {
  if (!(await getConnection("clarity"))) return NextResponse.json({ error: "Conecte a Clarity primeiro." }, { status: 400 });
  await syncClarity();
  return NextResponse.json({ ok: true });
}
