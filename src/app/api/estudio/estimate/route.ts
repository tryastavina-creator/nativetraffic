import { NextResponse } from "next/server";
import { priceOf } from "@/lib/studio";
import { briefProblem, type Brief } from "@/lib/studioShared";

export const dynamic = "force-dynamic";

/** What a brief will cost. Creates nothing. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Brief;
  const problem = briefProblem(b);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  try {
    return NextResponse.json({ usd: (await priceOf(b)) ?? null });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
