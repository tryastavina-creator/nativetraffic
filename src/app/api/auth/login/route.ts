import { NextResponse } from "next/server";
import { COOKIE, authConfigured, checkCredentials, createSession } from "@/lib/auth";
import { clearAttempts, clientIp, takeAttempt } from "@/lib/loginLimit";

export async function POST(req: Request) {
  if (!authConfigured()) {
    return NextResponse.json(
      { error: "Login não configurado: defina APP_USERS ou APP_PASSWORD nas variáveis do servidor." },
      { status: 503 },
    );
  }
  const { user = "", password = "" } = (await req.json()) as { user?: string; password?: string };
  const ip = clientIp(req);
  const wait = takeAttempt(ip);
  if (wait) {
    return NextResponse.json(
      { error: `Muitas tentativas. Tente de novo em ${Math.ceil(wait / 60)} min.` },
      { status: 429, headers: { "Retry-After": String(wait) } },
    );
  }
  const who = checkCredentials(user, password);
  if (!who) {
    await new Promise((r) => setTimeout(r, 600)); // slow down guessing
    return NextResponse.json({ error: "Usuário ou senha inválidos" }, { status: 401 });
  }
  clearAttempts(ip);
  const s = await createSession(who);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, s.value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: s.maxAge,
  });
  return res;
}
