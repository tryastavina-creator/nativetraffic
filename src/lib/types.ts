export type DateRange = { from: string; to: string }; // YYYY-MM-DD, inclusive

export type Category = "store" | "traffic" | "tracker" | "payments" | "fulfillment" | "ai" | "retention" | "research" | "mcp";

export type FieldDef = {
  key: string;
  label: string;
  type?: "text" | "password" | "url";
  placeholder?: string;
  help?: string;
  optional?: boolean;
};

export type ProviderDef = {
  id: string;
  name: string;
  category: Category;
  description: string;
  docsUrl?: string;
  fields: FieldDef[];
  /** Short badge shown in the integrations grid. */
  status?: "stable" | "beta";
  color: string;
  initials: string;
};

export type Credentials = Record<string, string>;

export type Connection = {
  id: string; // provider id, or "mcp:<slug>" for custom MCP servers
  provider: string;
  label?: string;
  credentials: Credentials;
  createdAt: string;
  lastTestAt?: string;
  lastTestOk?: boolean;
  lastTestMessage?: string;
  /** Disconnected by the user: no longer used for live data, but its spend history stays in the reports. */
  archivedAt?: string;
};

/** Daily ad spend reported by a traffic source or tracker. */
export type SpendRow = {
  date: string;
  platform: string; // provider id, e.g. "taboola"
  spend: number;
  clicks?: number;
  impressions?: number;
  conversions?: number;
  revenue?: number;
  /** InitiateCheckout count (RedTrack). */
  ic?: number;
  /** Account the row came from (connection label), for per-account totals. */
  account?: string;
  archived?: boolean;
};

/** Order kept in the CRM. The customer is only Shopify's id: no name, e-mail, phone or address is read or stored. */
export type CrmOrder = Order & {
  updatedAt: string;
  cancelled: boolean;
  customerId?: string;
  /** Orders this customer has in Shopify, including any older than what the app can read. */
  customerOrders?: number;
  /** Who processed the payment, e.g. ["Whop"]. */
  gateways?: string[];
};

/** A Whop payment as the CRM keeps it: no name, e-mail, phone or address. Amounts in `currency`. */
export type WhopPayment = {
  id: string;
  createdAt: string;
  paidAt?: string;
  status: string;
  substatus: string;
  currency: string;
  total: number;
  /** The same sale in the buyer's currency and in dollars, to find its Shopify order. */
  otherTotals: number[];
  /** Missing when Whop didn't say what was left after its fees. */
  fee?: number;
  refunded: number;
  method?: string;
  product?: string;
  country?: string;
  declineCode?: string;
  renewal?: boolean;
};

export type OrderLine = { product: string; quantity: number; price: number; unitCost: number };

export type Order = {
  id: string;
  /** Human order number, e.g. "#1031". */
  name?: string;
  date: string;
  createdAt: string;
  /** Amounts in the CRM's currency. */
  total: number;
  refunded: number;
  /** What the store charged, when it sold in another currency. */
  original?: { total: number; currency: string };
  /** App that created the order, e.g. "Voss Checkout". */
  app?: string;
  country?: string;
  utmSource?: string;
  utmCampaign?: string;
  /** Last-visit referrer, e.g. "https://nowhealthy.site/". */
  referrer?: string;
  /** RedTrack's id of the ad click, when the order carries it. */
  clickId?: string;
  isSubscription?: boolean;
  /** Bought a post-purchase / order-bump upsell (tag set by Zipify OCU, AfterSell…). */
  hasUpsell?: boolean;
  lines: OrderLine[];
};

export type TestResult = { ok: boolean; message: string; details?: unknown };
