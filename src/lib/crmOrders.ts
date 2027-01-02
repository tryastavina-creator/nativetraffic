import "server-only";
import { shopify } from "./connectors";
import { isCustomerDenied } from "./connectors/shopify";
import { db, getConnection, getSettings, readDoc, writeDoc } from "./store";
import type { CrmOrder } from "./types";

/**
 * The CRM's own copy of the Shopify orders, one row each, so a customer's history doesn't depend on the period on
 * screen. Table crm_orders in Postgres; data/crm_orders.json when running locally without a database.
 */
export type SyncState = {
  shop: string;
  /** Start of the last complete sync: the next one asks for what changed since then. */
  cursor?: string;
  lastOkAt?: string;
  lastError?: string;
  /** false = the app has no permission to read customers, so orders come without them. */
  customerAccess?: boolean;
  /** The store's timezone, e.g. "America/New_York". */
  timeZone?: string;
  /** Which set of fields the saved orders have; an older one is read again in full. */
  fields?: number;
  /** Currency the saved orders are in; when it changes in Configurações they are read again. */
  currency?: string;
};

/** 2 = with the payment gateway; 3 = converted to the CRM's currency, with the app that made the order; 4 = with the click id. */
const FIELDS = 4;
const STATE = "crm_sync";
const FILE = "crm_orders";

let ready: Promise<void> | null = null;
async function table() {
  const p = db();
  if (!p) return null;
  const sql = await p;
  ready ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS crm_orders (
      id text PRIMARY KEY, shop text NOT NULL, customer_id text, day date NOT NULL,
      updated_at timestamptz NOT NULL, data jsonb NOT NULL)`;
    await sql`CREATE INDEX IF NOT EXISTS crm_orders_shop_day ON crm_orders (shop, day)`;
    await sql`CREATE INDEX IF NOT EXISTS crm_orders_customer ON crm_orders (customer_id)`;
  })().catch((e) => {
    ready = null;
    throw e;
  });
  await ready;
  return sql;
}

async function upsert(shop: string, orders: CrmOrder[]) {
  if (!orders.length) return;
  const sql = await table();
  if (sql) {
    const rows = orders.map((o) => ({
      id: o.id,
      shop,
      customer_id: o.customerId ?? null,
      day: o.date,
      updated_at: o.updatedAt,
      data: sql.json(JSON.parse(JSON.stringify(o))),
    }));
    await sql`INSERT INTO crm_orders ${sql(rows, "id", "shop", "customer_id", "day", "updated_at", "data")}
              ON CONFLICT (id) DO UPDATE SET shop = EXCLUDED.shop, customer_id = EXCLUDED.customer_id, day = EXCLUDED.day,
                updated_at = EXCLUDED.updated_at, data = EXCLUDED.data
              WHERE crm_orders.updated_at <= EXCLUDED.updated_at`;
    return;
  }
  const all = await readDoc<Record<string, { shop: string; order: CrmOrder }>>(FILE, {});
  for (const o of orders) if (!all[o.id] || all[o.id].order.updatedAt <= o.updatedAt) all[o.id] = { shop, order: o };
  await writeDoc(FILE, all);
}

/** Orders of the connected store, oldest first, without the cancelled ones. */
export async function listCrmOrders(): Promise<CrmOrder[]> {
  const { shop } = await syncState();
  const sql = await table();
  const all = sql
    ? (await sql<{ data: CrmOrder }[]>`SELECT data FROM crm_orders WHERE shop = ${shop}`).map((r) => r.data)
    : Object.values(await readDoc<Record<string, { shop: string; order: CrmOrder }>>(FILE, {})).filter((x) => x.shop === shop).map((x) => x.order);
  return all.filter((o) => !o.cancelled).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export const syncState = () => readDoc<SyncState>(STATE, { shop: "" });

export type SyncProgress = {
  startedAt: string;
  read: number;
  /** Missing when Shopify didn't say how many there are. */
  total?: number;
  /** Day of the last order read. */
  day?: string;
};

/** On globalThis: routes and the background job are bundled apart, and must see the same sync. */
const g = globalThis as unknown as { __ntSync?: { running: Promise<SyncState | null> | null; progress: SyncProgress | null } };
const live = (g.__ntSync ??= { running: null, progress: null });

export const syncProgress = () => live.progress;

/**
 * Brings new and changed orders (refunds included). Returns null when Shopify isn't connected.
 * full = read every order again, e.g. after the app gains access to older ones.
 */
export function syncOrders(opts: { full?: boolean } = {}): Promise<SyncState | null> {
  if (!live.running) {
    live.progress = { startedAt: new Date().toISOString(), read: 0 };
    live.running = run(!!opts.full).finally(() => {
      live.running = null;
      live.progress = null;
    });
  }
  return live.running;
}

async function run(full: boolean): Promise<SyncState | null> {
  const conn = await getConnection("shopify");
  if (!conn) return null;
  const shop = conn.credentials.shop.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "").toLowerCase();
  const [saved, { currency }] = await Promise.all([syncState(), getSettings()]);
  const prev: SyncState = saved.shop === shop ? saved : { shop };
  const startedAt = new Date().toISOString();
  // One hour of overlap: Shopify can take a while to list an order that has just changed.
  const since = prev.cursor && prev.fields === FIELDS && prev.currency === currency && !full ? new Date(Date.parse(prev.cursor) - 3600_000).toISOString() : undefined;
  const save = async (o: CrmOrder[]) => {
    await upsert(shop, o);
    if (live.progress) live.progress = { ...live.progress, read: live.progress.read + o.length, day: o.at(-1)?.date ?? live.progress.day };
  };
  const begin = async (from?: string) => {
    const total = await shopify.countUpdatedOrders(conn.credentials, from);
    if (live.progress) live.progress = { startedAt: live.progress.startedAt, read: 0, total };
  };
  try {
    let customerAccess = true;
    let timeZone: string;
    try {
      // Permission granted after orders were saved without customers: read everything again.
      const from = prev.customerAccess === false ? undefined : since;
      await begin(from);
      timeZone = await shopify.eachUpdatedOrders(conn.credentials, { since: from, withCustomer: true, currency }, save);
    } catch (e) {
      if (!isCustomerDenied(e)) throw e;
      customerAccess = false;
      await begin(since);
      timeZone = await shopify.eachUpdatedOrders(conn.credentials, { since, withCustomer: false, currency }, save);
    }
    const next: SyncState = { shop, cursor: startedAt, lastOkAt: new Date().toISOString(), customerAccess, timeZone, fields: FIELDS, currency };
    await writeDoc(STATE, next);
    return next;
  } catch (e) {
    const { friendlyError } = await import("./cache");
    const next: SyncState = { ...prev, lastError: friendlyError("Shopify", e) };
    await writeDoc(STATE, next);
    return next;
  }
}
