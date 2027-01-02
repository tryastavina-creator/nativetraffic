import { NextResponse } from "next/server";
import { dismissJob, updateAd } from "@/lib/studio";
import type { StudioStatus } from "@/lib/studioShared";

export const dynamic = "force-dynamic";

const STATUS: StudioStatus[] = ["review", "approved", "live", "discarded"];

/** { id, status?, headline? } */
export async function PATCH(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { id?: string; status?: StudioStatus; headline?: string };
  if (!b.id || (b.status && !STATUS.includes(b.status))) return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  const ad = await updateAd(b.id, { status: b.status, headline: typeof b.headline === "string" ? b.headline : undefined });
  if (!ad) return NextResponse.json({ error: "Anúncio não encontrado." }, { status: 404 });
  return NextResponse.json({ ad });
}

/** ?job=<id> → clears the notice of a request that failed. */
export async function DELETE(req: Request) {
  const job = new URL(req.url).searchParams.get("job");
  if (!job) return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  await dismissJob(job);
  return NextResponse.json({ ok: true });
}
