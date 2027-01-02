import { NextResponse } from "next/server";
import { syncAftersell } from "@/lib/aftersell";
import { testConnection } from "@/lib/connectors";
import { MCP_STATE_COOKIE, MCP_SERVERS, finishLogin } from "@/lib/mcpOAuth";
import { baseUrl } from "@/lib/shopifyOAuth";
import { getConnection, saveConnection } from "@/lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** The tool redirects here after the user approves the CRM. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const back = (page: string, status: string, detail = "") => {
    const res = NextResponse.redirect(`${baseUrl(req)}${page}?${new URLSearchParams({ status, ...(detail ? { detail: detail.slice(0, 200) } : {}) })}`);
    res.cookies.set(MCP_STATE_COOKIE, "", { path: "/api/mcp", maxAge: 0 });
    return res;
  };
  const page = MCP_SERVERS.aftersell.page;
  const state = q.get("state") ?? "";
  const cookie = req.headers
    .get("cookie")
    ?.split(/;\s*/)
    .find((p) => p.startsWith(`${MCP_STATE_COOKIE}=`))
    ?.slice(MCP_STATE_COOKIE.length + 1);
  if (!state || cookie !== state) return back(page, "error", "O login não começou neste navegador. Tente de novo.");
  if (q.get("error")) return back(page, "error", "O acesso não foi aprovado.");
  try {
    const conn = await finishLogin(state, q.get("code") ?? "");
    const result = await testConnection(conn);
    // Read again: the test may have renewed the access.
    const saved = (await getConnection(conn.id)) ?? conn;
    Object.assign(saved, { lastTestAt: new Date().toISOString(), lastTestOk: result.ok, lastTestMessage: result.message });
    await saveConnection(saved);
    if (result.ok) void syncAftersell(true).catch(() => {});
    return back(MCP_SERVERS[conn.provider].page, result.ok ? "ok" : "error", result.ok ? "" : result.message);
  } catch (e) {
    return back(page, "error", (e as Error).message);
  }
}
