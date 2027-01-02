import { NextResponse, type NextRequest } from "next/server";
import { AGENT_BLOCKED, COOKIE, agentAccess, authRequired, readSession } from "@/lib/auth";

const PUBLIC = [/^\/login/, /^\/api\/auth\//, /^\/api\/webhooks\//, /^\/api\/health/, /^\/(icon\.svg|apple-icon\.png|manifest\.webmanifest|icons\/app-(192|512)\.png)$/, /^\/api\/assets\/[a-f0-9]{32}$/];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (!authRequired() || PUBLIC.some((r) => r.test(pathname))) return NextResponse.next();
  if (await readSession(req.cookies.get(COOKIE)?.value)) return NextResponse.next();
  const agent = agentAccess(req.method, pathname, req.headers.get("authorization"));
  if (agent === "ok") return NextResponse.next();
  if (agent === "blocked") return NextResponse.json({ error: AGENT_BLOCKED }, { status: 403 });
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "não autenticado" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

// Upload routes (and public webhooks) stay out of the middleware: Next's Node middleware can break large
// request bodies. They check the login themselves with guardRoute().
export const config = {
  runtime: "nodejs",
  matcher: ["/((?!_next/|favicon.ico|api/creatives/library|api/estudio/upload|api/supplier|api/esteira|api/webhooks/).*)"],
};
