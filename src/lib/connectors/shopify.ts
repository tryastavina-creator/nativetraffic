import type { CrmOrder, Credentials, DateRange, Order, TestResult } from "../types";
import { converter, type Convert } from "../fx";
import { cached, hashKey } from "../cache";
import { http, num } from "./http";

const API_VERSION = "2025-10";

function shopDomain(c: Credentials) {
  return c.shop.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
}

const tokenCache = new Map<string, { token: string; expires: number }>();

/**
 * Accepts either a static Admin API token (shpat_…) or the Client ID / Secret
 * of an app created in the Shopify Dev Dashboard (client-credentials grant,
 * token valid ~24h, cached in memory).
 */
async function accessToken(c: Credentials): Promise<string> {
  if (c.accessToken) {
    const expiresAt = Number(c.tokenExpiresAt || 0);
    if (!expiresAt || expiresAt - 300_000 > Date.now() || !c.refreshToken) return c.accessToken;
    return refreshAccessToken(c);
  }
  if (!c.clientId || !c.clientSecret) throw new Error("Informe o Client ID e o Client secret do app da Shopify");
  const cached = tokenCache.get(c.clientId);
  if (cached && cached.expires > Date.now()) return cached.token;
  const res = await http<{ access_token: string; expires_in?: number }>(
    `https://${shopDomain(c)}/admin/oauth/access_token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: c.clientId,
        client_secret: c.clientSecret,
      }),
    },
  ).catch((e: Error) => {
    if (/shop_not_permitted|app_not_installed/.test(e.message)) {
      throw new Error(
        "Falta um passo: clique em \"Autorizar na Shopify\" e aprove o app na tela da loja.",
      );
    }
    throw e;
  });
  tokenCache.set(c.clientId, {
    token: res.access_token,
    expires: Date.now() + ((res.expires_in ?? 86_400) - 300) * 1000,
  });
  return res.access_token;
}

/** On globalThis: routes and the background job are bundled apart, and two renewals at once would void each other. */
const renewing = ((globalThis as unknown as { __ntShopifyRenew?: Map<string, Promise<string>> }).__ntShopifyRenew ??= new Map());

/** Renews an expiring offline token from the install flow and persists it. */
function refreshAccessToken(c: Credentials): Promise<string> {
  const key = `${shopDomain(c)}:${c.clientId}`;
  let p = renewing.get(key);
  if (!p) {
    p = renew(c).finally(() => renewing.delete(key));
    renewing.set(key, p);
  }
  return p;
}

async function renew(c: Credentials): Promise<string> {
  const { getConnection, saveConnection } = await import("../store");
  const same = (x?: Credentials) => !!x?.refreshToken && x.clientId === c.clientId && shopDomain(x) === shopDomain(c);
  // A long import keeps old credentials in hand; the saved ones may have been renewed since.
  const saved = (await getConnection("shopify"))?.credentials;
  const cur = saved && same(saved) ? saved : c;
  if (cur.accessToken && Number(cur.tokenExpiresAt || 0) - 300_000 > Date.now()) return cur.accessToken;
  const res = await http<{ access_token: string; expires_in?: number; refresh_token?: string }>(
    `https://${shopDomain(c)}/admin/oauth/access_token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: cur.clientId,
        client_secret: cur.clientSecret,
        grant_type: "refresh_token",
        refresh_token: cur.refreshToken,
      }),
    },
  ).catch((e: Error) => {
    if (/invalid_grant/.test(e.message)) throw new Error('O acesso à loja venceu. Clique em "Autorizar na Shopify" de novo.');
    throw e;
  });
  const conn = await getConnection("shopify");
  if (conn && same(conn.credentials)) {
    conn.credentials = {
      ...conn.credentials,
      accessToken: res.access_token,
      refreshToken: res.refresh_token ?? cur.refreshToken,
      tokenExpiresAt: String(Date.now() + (res.expires_in ?? 3600) * 1000),
    };
    await saveConnection(conn);
  }
  return res.access_token;
}

async function gql<T>(c: Credentials, query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const res = await http<{ data?: T; errors?: unknown }>(
    `https://${shopDomain(c)}/admin/api/${API_VERSION}/graphql.json`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": await accessToken(c) },
      body: JSON.stringify({ query, variables }),
    },
  );
  if (res.errors) throw new Error(JSON.stringify(res.errors).slice(0, 400));
  return res.data as T;
}

export async function test(c: Credentials): Promise<TestResult> {
  const d = await gql<{ shop: { name: string; currencyCode: string } }>(
    c,
    `{ shop { name currencyCode } }`,
  );
  return { ok: true, message: `Conectado a ${d.shop.name} (${d.shop.currencyCode})` };
}

const ORDER_FIELDS = `
      id
      name
      createdAt
      currencyCode
      app { name }
      totalPriceSet { shopMoney { amount } }
      totalRefundedSet { shopMoney { amount } }
      shippingAddress { countryCodeV2 }
      tags
      customAttributes { key value }
      customerJourneySummary { lastVisit { source utmParameters { source campaign } } }
      lineItems(first: 30) {
        nodes {
          title
          quantity
          originalUnitPriceSet { shopMoney { amount } }
          variant { inventoryItem { unitCost { amount currencyCode } } }
        }
      }`;

const ORDERS_QUERY = `
query Orders($q: String!, $after: String) {
  orders(first: 100, after: $after, query: $q, sortKey: CREATED_AT) {
    pageInfo { hasNextPage endCursor }
    nodes {
      ${ORDER_FIELDS}
    }
  }
}`;

type RawOrder = {
  id: string;
  name: string;
  createdAt: string;
  /** The store's currency when the order was made: it may have changed since. */
  currencyCode: string;
  app: { name: string } | null;
  totalPriceSet: { shopMoney: { amount: string } };
  totalRefundedSet: { shopMoney: { amount: string } };
  shippingAddress: { countryCodeV2: string } | null;
  tags: string[];
  customAttributes: { key: string; value: string | null }[];
  customerJourneySummary: {
    lastVisit: {
      source: string | null;
      utmParameters: { source: string | null; campaign: string | null } | null;
    } | null;
  } | null;
  lineItems: {
    nodes: {
      title: string;
      quantity: number;
      originalUnitPriceSet: { shopMoney: { amount: string } };
      variant: { inventoryItem: { unitCost: { amount: string; currencyCode: string } | null } } | null;
    }[];
  };
};

/** Calendar day in the shop's timezone, so totals match Shopify Analytics. */
export function localDay(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(iso),
  );
}

export const UPSELL_TAG = /upsell|aftersell|zipify|ocu|order bump/i;

/** RedTrack's click id, saved in the cart by the store's page and passed on by Voss Checkout. */
const clickIdOf = (attrs: RawOrder["customAttributes"]) =>
  attrs.find((a) => /^(clickid|rtkcid)$/i.test(a.key) && /^[a-f0-9]{24}$/i.test(a.value ?? ""))?.value?.toLowerCase();

/** Orders in the CRM's currency, each converted by the rate of its day. */
async function toOrders<T extends RawOrder>(list: T[], tz: string, currency: string): Promise<{ raw: T; order: Order }[]> {
  const needs = list.flatMap((o) => {
    const day = localDay(o.createdAt, tz);
    return [o.currencyCode, ...o.lineItems.nodes.flatMap((l) => l.variant?.inventoryItem.unitCost?.currencyCode ?? [])].map((c) => ({ currency: c, day }));
  });
  const convert = await converter(currency, needs);
  return list.map((raw) => ({ raw, order: toOrder(raw, tz, currency, convert) }));
}

function toOrder(o: RawOrder, tz: string, currency: string, convert: Convert): Order {
  const date = localDay(o.createdAt, tz);
  const money = (amount?: string, from = o.currencyCode) => convert(num(amount), from, date);
  const visit = o.customerJourneySummary?.lastVisit;
  const utm = visit?.utmParameters;
  return {
    id: o.id,
    name: o.name,
    createdAt: o.createdAt,
    date,
    total: money(o.totalPriceSet.shopMoney.amount),
    refunded: money(o.totalRefundedSet.shopMoney.amount),
    ...(o.currencyCode !== currency && { original: { total: num(o.totalPriceSet.shopMoney.amount), currency: o.currencyCode } }),
    app: o.app?.name.trim(),
    country: o.shippingAddress?.countryCodeV2,
    utmSource: utm?.source ?? undefined,
    utmCampaign: utm?.campaign ?? undefined,
    referrer: visit?.source ?? undefined,
    clickId: clickIdOf(o.customAttributes),
    isSubscription: o.tags.some((t) => /subscription|recurring|kaching/i.test(t)),
    hasUpsell: o.tags.some((t) => UPSELL_TAG.test(t)),
    lines: o.lineItems.nodes.map((l) => ({
      product: l.title,
      quantity: l.quantity,
      price: money(l.originalUnitPriceSet.shopMoney.amount),
      unitCost: money(l.variant?.inventoryItem.unitCost?.amount, l.variant?.inventoryItem.unitCost?.currencyCode),
    })),
  };
}

/** Shopify's answer when the app has no read_customers scope (or no access to protected customer data). */
export const isCustomerDenied = (e: unknown) => /ACCESS_DENIED|access denied|read_customers|protected customer/i.test(String((e as Error)?.message ?? e));

/** How many orders a sync will read; undefined when Shopify won't say (the sync goes on without a total). */
export async function countUpdatedOrders(c: Credentials, since?: string): Promise<number | undefined> {
  try {
    const d = await gql<{ ordersCount: { count: number } | null }>(
      c,
      `query CrmOrdersCount($q: String) { ordersCount(query: $q, limit: null) { count } }`,
      { q: since ? `updated_at:>='${since}'` : null },
    );
    return d.ordersCount?.count;
  } catch {
    return undefined;
  }
}

/** Permissions the store actually granted to the app. */
export async function grantedScopes(c: Credentials): Promise<string[]> {
  const d = await gql<{ currentAppInstallation: { accessScopes: { handle: string }[] } }>(
    c,
    `{ currentAppInstallation { accessScopes { handle } } }`,
  );
  return d.currentAppInstallation.accessScopes.map((s) => s.handle);
}

/**
 * Orders created or changed since a moment (all of them when empty), page by page, for the CRM's own copy.
 * Of the customer it asks only for the id and the number of orders. Returns the store's timezone.
 */
export async function eachUpdatedOrders(
  c: Credentials,
  opts: { since?: string; withCustomer: boolean; currency: string },
  onPage: (orders: CrmOrder[]) => Promise<void>,
): Promise<string> {
  const { shop } = await gql<{ shop: { ianaTimezone: string } }>(c, `{ shop { ianaTimezone } }`);
  const tz = shop.ianaTimezone || "UTC";
  const query = `
query CrmOrders($q: String, $after: String) {
  orders(first: 50, after: $after, query: $q, sortKey: UPDATED_AT) {
    pageInfo { hasNextPage endCursor }
    nodes {
      updatedAt
      cancelledAt
      paymentGatewayNames
      ${opts.withCustomer ? "customer { legacyResourceId numberOfOrders }" : ""}
      ${ORDER_FIELDS}
    }
  }
}`;
  type Raw = RawOrder & {
    updatedAt: string;
    cancelledAt: string | null;
    paymentGatewayNames?: string[];
    customer?: { legacyResourceId: string; numberOfOrders: string } | null;
  };
  type Page = { orders: { pageInfo: { hasNextPage: boolean; endCursor: string }; nodes: Raw[] } };
  let after: string | null = null;
  const next = async (attempt = 0): Promise<Page> => {
    try {
      return await gql<Page>(c, query, { q: opts.since ? `updated_at:>='${opts.since}'` : null, after });
    } catch (e) {
      // A long first read can use up Shopify's query allowance, which refills in seconds.
      if (attempt >= 5 || !/THROTTLED|\b429\b/.test(String((e as Error)?.message))) throw e;
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
      return next(attempt + 1);
    }
  };
  for (;;) {
    const d = await next();
    await onPage(
      (await toOrders(d.orders.nodes, tz, opts.currency)).map(({ raw: o, order }) => ({
        ...order,
        updatedAt: o.updatedAt,
        cancelled: !!o.cancelledAt,
        gateways: o.paymentGatewayNames ?? [],
        customerId: o.customer?.legacyResourceId,
        customerOrders: o.customer ? num(o.customer.numberOfOrders) : undefined,
      })),
    );
    if (!d.orders.pageInfo.hasNextPage) return tz;
    after = d.orders.pageInfo.endCursor;
  }
}

export type StoreProduct = { id: string; title: string; price: number; maxPrice: number; currency: string; description: string; images: string[] };

/** Active products with their photos, the latest changed first. */
export async function listProducts(c: Credentials): Promise<StoreProduct[]> {
  const key = hashKey("shopify-products", c.shop, c.clientId ?? "", c.accessToken ?? "");
  return (
    await cached(key, async () => {
      type Node = {
        id: string;
        title: string;
        description: string;
        priceRangeV2: { minVariantPrice: { amount: string; currencyCode: string }; maxVariantPrice: { amount: string } };
        media: { nodes: { preview: { image: { url: string } | null } | null }[] };
      };
      const d = await gql<{ products: { nodes: Node[] } }>(
        c,
        `{ products(first: 60, query: "status:active", sortKey: UPDATED_AT, reverse: true) { nodes { id title description(truncateAt: 400) priceRangeV2 { minVariantPrice { amount currencyCode } maxVariantPrice { amount } } media(first: 3) { nodes { preview { image { url } } } } } } }`,
      );
      return d.products.nodes.map((p) => ({
        id: p.id,
        title: p.title,
        description: p.description,
        price: num(p.priceRangeV2.minVariantPrice.amount),
        maxPrice: num(p.priceRangeV2.maxVariantPrice.amount),
        currency: p.priceRangeV2.minVariantPrice.currencyCode,
        images: p.media.nodes.map((m) => m.preview?.image?.url ?? "").filter(Boolean),
      }));
    })
  ).value;
}

export async function fetchOrders(c: Credentials, range: DateRange, currency: string): Promise<Order[]> {
  const key = hashKey("shopify", c.shop, c.clientId ?? "", c.accessToken ?? "", range, currency);
  return (await cached(key, () => fetchOrdersLive(c, range, currency))).value;
}

async function fetchOrdersLive(c: Credentials, range: DateRange, currency: string): Promise<Order[]> {
  const { shop } = await gql<{ shop: { ianaTimezone: string } }>(c, `{ shop { ianaTimezone } }`);
  const tz = shop.ianaTimezone || "UTC";
  // Widen the UTC window by a day each side, then keep only days inside the range in shop time.
  const pad = (d: string, days: number) => {
    const x = new Date(`${d}T00:00:00Z`);
    x.setUTCDate(x.getUTCDate() + days);
    return x.toISOString().slice(0, 10);
  };
  const q = `created_at:>=${pad(range.from, -1)} created_at:<=${pad(range.to, 1)} -status:cancelled`;
  const out: Order[] = [];
  let after: string | null = null;
  for (let page = 0; page < 200; page++) {
    const d: { orders: { pageInfo: { hasNextPage: boolean; endCursor: string }; nodes: RawOrder[] } } =
      await gql(c, ORDERS_QUERY, { q, after });
    for (const { order } of await toOrders(d.orders.nodes, tz, currency)) {
      if (order.date < range.from || order.date > range.to) continue;
      out.push(order);
    }
    if (!d.orders.pageInfo.hasNextPage) break;
    after = d.orders.pageInfo.endCursor;
  }
  return out;
}

export type FunnelDay = { date: string; sessions: number; carts: number; checkouts: number; completed: number };
export type Funnel = {
  /** analytics = Shopify reports (sessions that reached checkout); contato = abandoned checkouts with contact info. */
  source: "analytics" | "contato";
  days: FunnelDay[];
};

/**
 * Store funnel per day. Uses ShopifyQL (sessions → cart → checkout → purchase) when the app has
 * read_reports; otherwise counts checkouts where the buyer left contact info (abandoned, not
 * recovered) — the caller adds the orders to get checkouts started.
 */
export async function fetchFunnel(c: Credentials, range: DateRange): Promise<Funnel> {
  const key = hashKey("shopify-funnel", c.shop, c.clientId ?? "", c.accessToken ?? "", range);
  return (await cached(key, () => fetchFunnelLive(c, range))).value;
}

async function fetchFunnelLive(c: Credentials, range: DateRange): Promise<Funnel> {
  try {
    const q = `FROM sessions SHOW sessions, sessions_with_cart_additions, sessions_that_reached_checkout, sessions_that_completed_checkout TIMESERIES day SINCE ${range.from} UNTIL ${range.to}`;
    const d = await gql<{
      shopifyqlQuery: { parseErrors: string[]; tableData: { rows: Record<string, string>[] } | null } | null;
    }>(c, `query($q: String!) { shopifyqlQuery(query: $q) { parseErrors tableData { rows } } }`, { q });
    const t = d.shopifyqlQuery;
    if (t && !t.parseErrors.length && t.tableData) {
      return {
        source: "analytics",
        days: t.tableData.rows.map((r) => ({
          date: String(r.day ?? "").slice(0, 10),
          sessions: num(r.sessions),
          carts: num(r.sessions_with_cart_additions),
          checkouts: num(r.sessions_that_reached_checkout),
          completed: num(r.sessions_that_completed_checkout),
        })),
      };
    }
  } catch {
    // No read_reports scope yet (or reports unavailable): fall back below.
  }

  const { shop } = await gql<{ shop: { ianaTimezone: string } }>(c, `{ shop { ianaTimezone } }`);
  const tz = shop.ianaTimezone || "UTC";
  const byDay = new Map<string, number>();
  let after: string | null = null;
  for (let page = 0; page < 20; page++) {
    const d: {
      abandonedCheckouts: { pageInfo: { hasNextPage: boolean; endCursor: string }; nodes: { createdAt: string; completedAt: string | null }[] };
    } = await gql(
      c,
      `query($q: String!, $after: String) { abandonedCheckouts(first: 100, after: $after, query: $q, sortKey: CREATED_AT) { pageInfo { hasNextPage endCursor } nodes { createdAt completedAt } } }`,
      { q: `created_at:>=${range.from} created_at:<=${range.to}T23:59:59`, after },
    );
    for (const n of d.abandonedCheckouts.nodes) {
      if (n.completedAt) continue; // recovered → already an order
      const day = localDay(n.createdAt, tz);
      if (day >= range.from && day <= range.to) byDay.set(day, (byDay.get(day) ?? 0) + 1);
    }
    if (!d.abandonedCheckouts.pageInfo.hasNextPage) break;
    after = d.abandonedCheckouts.pageInfo.endCursor;
  }
  return {
    source: "contato",
    days: [...byDay.entries()].map(([date, n]) => ({ date, sessions: 0, carts: 0, checkouts: n, completed: 0 })),
  };
}

/** AfterSell's standard tag, put on every order in which the customer accepted an offer after paying. */
const AFTERSELL = "tag:'AfterSell Upsell'";
export type AcceptedOffer = { name: string; createdAt: string; first: number; total: number; added: number };

/** Orders with an accepted AfterSell offer. The offer is added after the order exists, so it is the total minus the first total. */
export async function listAcceptedOffers(c: Credentials, periods: number[]) {
  return (
    await cached(
      hashKey("shopify-aftersell", c.shop, c.clientId ?? "", c.accessToken ?? "", periods),
      async () => {
        const { shop } = await gql<{ shop: { currencyCode: string; ianaTimezone: string } }>(c, `{ shop { currencyCode ianaTimezone } }`);
        const today = new Date().toLocaleDateString("sv-SE", { timeZone: shop.ianaTimezone });
        const from = (days: number) => {
          const d = new Date(`${today}T00:00:00Z`);
          d.setUTCDate(d.getUTCDate() - (days - 1));
          return d.toISOString().slice(0, 10);
        };
        const counts: Record<number, number> = {};
        for (const p of periods) {
          const r = await gql<{ ordersCount: { count: number } }>(c, `query AcceptedBase($q: String!) { ordersCount(query: $q, limit: null) { count } }`, { q: `created_at:>=${from(p)}` });
          counts[p] = r.ordersCount.count;
        }
        type Money = { shopMoney: { amount: string } };
        type Node = { name: string; createdAt: string; originalTotalPriceSet: Money; totalPriceSet: Money };
        const offers: (AcceptedOffer & { day: string })[] = [];
        let after: string | null = null;
        for (let i = 0; i < 100; i++) {
          const r: { orders: { pageInfo: { hasNextPage: boolean; endCursor: string }; nodes: Node[] } } = await gql(
            c,
            `query AcceptedOffers($q: String!, $after: String) { orders(first: 100, after: $after, query: $q, sortKey: CREATED_AT, reverse: true) { pageInfo { hasNextPage endCursor } nodes { name createdAt originalTotalPriceSet { shopMoney { amount } } totalPriceSet { shopMoney { amount } } } } }`,
            { q: `${AFTERSELL} created_at:>=${from(Math.max(...periods))}`, after },
          );
          for (const o of r.orders.nodes) {
            const first = num(o.originalTotalPriceSet.shopMoney.amount);
            const total = num(o.totalPriceSet.shopMoney.amount);
            offers.push({ name: o.name, createdAt: o.createdAt, day: new Date(o.createdAt).toLocaleDateString("sv-SE", { timeZone: shop.ianaTimezone }), first, total, added: Math.max(0, total - first) });
          }
          if (!r.orders.pageInfo.hasNextPage) break;
          after = r.orders.pageInfo.endCursor;
        }
        return { currency: shop.currencyCode, timeZone: shop.ianaTimezone, today, starts: Object.fromEntries(periods.map((p) => [p, from(p)])) as Record<number, string>, counts, offers };
      },
      { ttl: 10 * 60_000 },
    )
  ).value;
}
