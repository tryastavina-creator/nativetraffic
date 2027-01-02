import { mcpAccess } from "../mcpOAuth";
import type { Connection, TestResult } from "../types";
import * as mcp from "./mcp";

/** AfterSell's own MCP server, used only to read: https://docs.aftersell.com/aftersell/mcp-connect-self */
const friendly = (e: unknown) => {
  const x = e as Error & { friendly?: boolean };
  if (x.friendly) return x;
  const status = /^(\d{3})\b/.exec(x.message ?? "")?.[1];
  const m =
    status === "401" || status === "403"
      ? "O AfterSell recusou o acesso. Entre de novo."
      : status === "429"
        ? "Muitas consultas seguidas ao AfterSell. Espere alguns minutos."
        : status || x.name === "TimeoutError" || x instanceof TypeError
          ? "O AfterSell está fora do ar no momento."
          : "O AfterSell não conseguiu responder a esta consulta.";
  return Object.assign(new Error(m), { friendly: true });
};

/** Tools that only read, by the server's own word. The others are never called. */
export const isReader = (t: mcp.McpTool) => t.annotations?.readOnlyHint ?? /^(get|list)_/.test(t.name);

export async function tools(conn: Connection): Promise<mcp.McpTool[]> {
  try {
    return await mcp.listTools(await mcpAccess(conn));
  } catch (e) {
    throw friendly(e);
  }
}

/** Calls a reading tool and returns its data (an object or list), or its text. */
export async function read(conn: Connection, tool: mcp.McpTool, args: Record<string, unknown>): Promise<unknown> {
  if (!isReader(tool)) throw Object.assign(new Error("O CRM só usa consultas de leitura do AfterSell."), { friendly: true });
  let r: { structuredContent?: unknown; content?: { type: string; text?: string }[]; isError?: boolean };
  try {
    r = (await mcp.callTool(await mcpAccess(conn), tool.name, args)) as typeof r;
  } catch (e) {
    throw friendly(e);
  }
  const text = (r.content ?? []).filter((x) => x.type === "text").map((x) => x.text ?? "").join("\n");
  if (r.isError) throw friendly(new Error("tool"));
  if (r.structuredContent) return r.structuredContent;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function test(conn: Connection): Promise<TestResult> {
  const n = (await tools(conn)).filter(isReader).length;
  return { ok: true, message: `Conectado ao AfterSell, com ${n} consultas liberadas` };
}
