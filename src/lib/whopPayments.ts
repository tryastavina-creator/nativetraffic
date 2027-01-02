import "server-only";
import { friendlyError } from "./cache";
import { whop } from "./connectors";
import { localDay } from "./connectors/shopify";
import type { SyncProgress } from "./crmOrders";
import { db, getConnection, readDoc, writeDoc } from "./store";
import type { WhopPayment } from "./types";

/** The CRM's own copy of the Whop payments. Table whop_payments in Postgres; data/whop_payments.json without a database. */
export type WhopState = { account: string; title?: string; cursor?: string; lastOkAt?: string; lastError?: string };

const STATE = "whop_sync";
const FILE = "whop_payments";
const DAY = 86400_000;

let ready: Promise<void> | null = null;
async function table() {
  const p = db();
  if (!p) return null;
  const sql = await p;
  ready ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS whop_payments (
      id text PRIMARY KEY, account text NOT NULL, created_at timestamptz NOT NULL, data jsonb NOT NULL)`;
    await sql`CREATE INDEX IF NOT EXISTS whop_payments_account ON whop_payments (account, created_at)`;
  })().catch((e) => {
    ready = null;
    throw e;
  });
  await ready;
  return sql;
}

async function upsert(account: string, list: WhopPayment[]) {
  if (!list.length) return;
  const sql = await table();
  if (sql) {
    const rows = list.map((p) => ({ id: p.id, account, created_at: p.createdAt, data: sql.json(JSON.parse(JSON.stringify(p))) }));
    await sql`INSERT INTO whop_payments ${sql(rows, "id", "account", "created_at", "data")}
              ON CONFLICT (id) DO UPDATE SET account = EXCLUDED.account, created_at = EXCLUDED.created_at, data = EXCLUDED.data`;
    return;
  }
  const all = await readDoc<Record<string, { account: string; payment: WhopPayment }>>(FILE, {});
  for (const payment of list) all[payment.id] = { account, payment };
  await writeDoc(FILE, all);
}

/** Payments of the connected business, oldest first. */
export async function listWhopPayments(): Promise<WhopPayment[]> {
  const { account } = await whopState();
  const sql = await table();
  const all = sql
    ? (await sql<{ data: WhopPayment }[]>`SELECT data FROM whop_payments WHERE account = ${account}`).map((r) => r.data)
    : Object.values(await readDoc<Record<string, { account: string; payment: WhopPayment }>>(FILE, {})).filter((x) => x.account === account).map((x) => x.payment);
  return all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export const whopState = () => readDoc<WhopState>(STATE, { account: "" });

/** On globalThis for the same reason as in crmOrders: routes and the background job must see the same sync. */
const g = globalThis as unknown as { __ntWhop?: { running: Promise<WhopState | null> | null; progress: SyncProgress | null } };
const live = (g.__ntWhop ??= { running: null, progress: null });

export const whopProgress = () => live.progress;

/** Brings new and changed payments. Returns null when Whop isn't connected. full = read everything again. */
export function syncWhop(opts: { full?: boolean } = {}): Promise<WhopState | null> {
  if (!live.running) {
    live.progress = { startedAt: new Date().toISOString(), read: 0 };
    live.running = run(!!opts.full).finally(() => {
      live.running = null;
      live.progress = null;
    });
  }
  return live.running;
}

async function run(full: boolean): Promise<WhopState | null> {
  const conn = await getConnection("whop");
  if (!conn) return null;
  let prev = await whopState();
  const startedAt = new Date().toISOString();
  try {
    const { id: account, title } = await whop.account(conn.credentials);
    if (prev.account !== account) prev = { account, title };
    const cursor = full ? undefined : prev.cursor;
    const before = (ms: number) => (cursor ? new Date(Date.parse(cursor) - ms).toISOString() : undefined);
    await whop.eachPayment(
      conn.credentials,
      // Two weeks again: a pending payment can take days to clear or be declined.
      { createdAfter: before(14 * DAY), refundedAfter: before(3600_000) },
      (total) => {
        if (live.progress) live.progress = { ...live.progress, total };
      },
      async (list) => {
        await upsert(account, list);
        if (!live.progress) return;
        const last = list.at(-1);
        live.progress = {
          ...live.progress,
          read: live.progress.read + list.length,
          day: last ? localDay(last.createdAt, process.env.STORE_TIMEZONE ?? "UTC") : live.progress.day,
        };
      },
    );
    const next: WhopState = { account, title, cursor: startedAt, lastOkAt: new Date().toISOString() };
    await writeDoc(STATE, next);
    return next;
  } catch (e) {
    const next: WhopState = { ...prev, lastError: friendlyError("Whop", e) };
    await writeDoc(STATE, next);
    return next;
  }
}
