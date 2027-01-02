import { NextResponse } from "next/server";
import { MCP_SERVERS, MCP_STATE_COOKIE, startLogin } from "@/lib/mcpOAuth";
import { baseUrl } from "@/lib/shopifyOAuth";

export const dynamic = "force-dynamic";

/** ?id=aftersell → the tool's approval screen. */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const base = baseUrl(req);
  if (!Object.hasOwn(MCP_SERVERS, id)) return NextResponse.json({ error: "Ferramenta desconhecida" }, { status: 400 });
  try {
    const { url, state } = await startLogin(id, `${base}/api/mcp/callback`);
    const res = NextResponse.redirect(url);
    res.cookies.set(MCP_STATE_COOKIE, state, { httpOnly: true, sameSite: "lax", secure: base.startsWith("https:"), path: "/api/mcp", maxAge: 3600 });
    return res;
  } catch (e) {
    return NextResponse.redirect(`${base}${MCP_SERVERS[id].page}?${new URLSearchParams({ status: "error", detail: (e as Error).message.slice(0, 200) })}`);
  }
}
