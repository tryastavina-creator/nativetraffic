import { NextResponse } from "next/server";
import { bustCache } from "@/lib/cache";
import { getSentinel, reopen, runSentinel, saveConfig, snooze } from "@/lib/sentinel";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Saved alerts. ?count=1 → only how many are open (menu badge). */
export async function GET(req: Request) {
  const s = await getSentinel();
  if (new URL(req.url).searchParams.get("count"))
    return NextResponse.json({ open: s.alerts.filter((a) => a.status === "aberto" && a.severity !== "oportunidade").length });
  return NextResponse.json(s);
}

/** { action: "run" } · { action: "snooze", key } (3 days) · { action: "reopen", key } · { action: "config", maxCpa: number | null } */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { action?: string; key?: string; maxCpa?: number | null };
  if (b.action === "run") {
    bustCache(); // "Verificar agora" means today's numbers, not the last cached ones.
    await runSentinel();
  }
  else if (b.action === "snooze" && b.key) await snooze(b.key, 3);
  else if (b.action === "reopen" && b.key) await reopen(b.key);
  else if (b.action === "config") {
    const v = b.maxCpa == null ? undefined : Number(b.maxCpa);
    if (v !== undefined && !(v > 0 && v < 10_000)) return NextResponse.json({ error: "Informe um valor maior que zero." }, { status: 400 });
    await saveConfig({ maxCpa: v });
    await runSentinel();
  } else return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  return NextResponse.json(await getSentinel());
}
