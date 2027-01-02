import { NextResponse } from "next/server";
import { guardRoute } from "@/lib/auth";
import { putAsset } from "@/lib/store";

export const dynamic = "force-dynamic";

const MAX_BYTES = 8 * 1024 * 1024;

/** { imageData: "data:image/…;base64,…" } → { id }. Outside the middleware (large body), so it checks the login itself. */
export async function POST(req: Request) {
  const denied = await guardRoute(req);
  if (denied) return denied;
  const { imageData } = (await req.json().catch(() => ({}))) as { imageData?: string };
  const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(imageData ?? "");
  if (!m) return NextResponse.json({ error: "Use uma foto JPG, PNG ou WebP." }, { status: 400 });
  const bytes = Buffer.from(m[2], "base64");
  if (bytes.length > MAX_BYTES) return NextResponse.json({ error: "Foto maior que 8 MB." }, { status: 400 });
  return NextResponse.json({ id: await putAsset(bytes, m[1]) });
}
