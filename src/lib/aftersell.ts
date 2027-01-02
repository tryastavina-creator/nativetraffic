import "server-only";
import * as aftersell from "./connectors/aftersell";
import type { McpTool } from "./connectors/mcp";
import { getConnection, readDoc, writeDoc } from "./store";

/** Mirror of the funnels in AfterSell, in the "aftersell" document. The accepted offers come from the Shopify orders. */
export type AftersellReport = { name: string; title: string; description: string };
export type AftersellDoc = { funnels?: unknown; funnelsError?: string; reports: AftersellReport[]; syncedAt?: string; triedAt?: string; error?: string };
const DOC = "aftersell";
const EVERY = 2 * 3600_000;

const g = globalThis as unknown as { __ntAftersell?: Promise<void> | null };
export const aftersellSyncing = () => !!g.__ntAftersell;
export const readAftersell = () => readDoc<AftersellDoc>(DOC, { reports: [] });

export function syncAftersell(force = false): Promise<void> {
  g.__ntAftersell ??= run(force).finally(() => {
    g.__ntAftersell = null;
  });
  return g.__ntAftersell;
}

/** What the CRM knows how to fill in. A tool that requires anything else can't be called on its own. */
function argsFor(t: McpTool): Record<string, unknown> | undefined {
  const known: Record<string, unknown> = { active_only: false };
  if (t.inputSchema?.required?.some((r) => !(r in known))) return undefined;
  return Object.fromEntries(Object.entries(known).filter(([k]) => t.inputSchema?.properties && k in t.inputSchema.properties));
}
const plain = (s: string) => s.replace(/^(get|list)_/, "").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

async function run(force: boolean) {
  const conn = await getConnection("aftersell");
  if (!conn?.lastTestOk) return;
  const d = await readAftersell();
  if (!force && d.triedAt && Date.now() - Date.parse(d.triedAt) < EVERY) return;
  const now = new Date().toISOString();
  d.triedAt = now;
  try {
    const all = await aftersell.tools(conn);
    d.reports = all
      .filter((t) => aftersell.isReader(t) && argsFor(t))
      .map((t) => ({ name: t.name, title: t.annotations?.title ?? t.title ?? plain(t.name), description: (t.description ?? "").replace(/\s+/g, " ").slice(0, 160) }));
    const list = all.find((t) => t.name === "list_funnels");
    const args = list && argsFor(list);
    if (list && args) {
      try {
        d.funnels = await aftersell.read(conn, list, args);
        d.funnelsError = undefined;
      } catch (e) {
        d.funnelsError = (e as Error).message;
      }
    } else d.funnelsError = "O AfterSell não liberou a lista de funis para esta conta.";
    d.syncedAt = now;
    d.error = undefined;
  } catch (e) {
    d.error = (e as Error).message;
  }
  if (await getConnection("aftersell")) await writeDoc(DOC, d);
}

/** One of the reports offered in the page, asked now. */
export async function askAftersell(name: string): Promise<unknown> {
  const conn = await getConnection("aftersell");
  if (!conn) throw new Error("Entre no AfterSell primeiro.");
  const t = (await aftersell.tools(conn)).find((x) => x.name === name);
  const args = t && aftersell.isReader(t) ? argsFor(t) : undefined;
  if (!t || !args) throw new Error("Consulta não liberada.");
  return aftersell.read(conn, t, args);
}
