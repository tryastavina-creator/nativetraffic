import { NextResponse } from "next/server";
import { getConnection } from "@/lib/store";
import { syncWhop, whopProgress } from "@/lib/whopPayments";

export const dynamic = "force-dynamic";

/** Starts a sync and answers at once. Progress comes from /api/whop/status. */
export async function POST(req: Request) {
  if (!(await getConnection("whop"))) return NextResponse.json({ error: "Conecte a Whop primeiro." }, { status: 400 });
  const { full } = (await req.json().catch(() => ({}))) as { full?: boolean };
  void syncWhop({ full: full === true }).catch(() => {});
  return NextResponse.json({ progress: whopProgress() }, { status: 202 });
}
