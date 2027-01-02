import { NextResponse } from "next/server";
import { askAftersell } from "@/lib/aftersell";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** { name } → the answer of one of AfterSell's reading tools. */
export async function POST(req: Request) {
  const { name } = (await req.json().catch(() => ({}))) as { name?: string };
  try {
    return NextResponse.json({ data: await askAftersell(String(name ?? "")) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
