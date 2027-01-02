import { NextResponse } from "next/server";
import { cached, hashKey } from "@/lib/cache";
import { metalib } from "@/lib/connectors";
import { COUNTRIES } from "@/lib/metalibShared";
import { getConnection } from "@/lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Without q: is it connected? With ?q=&country=&active=1|0&after=: ads found. */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const conn = await getConnection("metalib");
  const q = (p.get("q") ?? "").trim();
  if (!q) return NextResponse.json({ connection: conn ? { ok: !!conn.lastTestOk, message: conn.lastTestMessage ?? "" } : null });
  if (!conn) return NextResponse.json({ error: "Conecte a Biblioteca de Anúncios primeiro." }, { status: 400 });
  if (q.length > 100) return NextResponse.json({ error: "Use até 100 caracteres na busca." }, { status: 400 });
  const country = p.get("country") ?? "";
  if (!COUNTRIES.some((c) => c.id === country && c.api)) return NextResponse.json({ error: "A API da Meta só tem anúncios da União Europeia e do Reino Unido." }, { status: 400 });
  const ask = { q, country, active: p.get("active") !== "0", after: p.get("after") || undefined };
  try {
    const r = await cached(hashKey("metalib", conn.credentials.accessToken, JSON.stringify(ask)), () => metalib.search(conn.credentials, ask), { ttl: 30 * 60_000, maxStale: 60 * 60_000 });
    return NextResponse.json(r.value);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
