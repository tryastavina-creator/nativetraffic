import { PLATFORM_LABEL, platformFromOrder } from "./registry";
import type { CrmOrder } from "./types";

/** Customers built from the saved orders. Pure functions: the caller brings the orders and the margin of each one. */
export type Customer = {
  id: string;
  country?: string;
  orders: number;
  /** Orders Shopify counts but the app can't read (older than its access allows). */
  missingOrders: number;
  revenue: number;
  refunded: number;
  /** Sales − refunds − product − shipping − fees, before ads. */
  margin: number;
  firstDate: string;
  lastDate: string;
  /** Source of the first saved order. */
  origin: string;
  originLabel: string;
  campaign?: string;
  products: string[];
  history: { name: string; date: string; total: number; refunded: number; margin: number; products: string[]; source: string }[];
};

export type OriginRow = {
  origin: string;
  label: string;
  customers: number;
  repeatRate: number;
  revenuePerCustomer: number;
  marginPerCustomer: number;
  refundRate: number;
};

export type CustomerSummary = {
  customers: number;
  repeat: number;
  repeatRate: number;
  revenuePerCustomer: number;
  marginPerCustomer: number;
  refundRate: number;
  orders: number;
  /** Orders without a customer (no permission, or a sale Shopify has no customer for). */
  ordersWithoutCustomer: number;
  firstDate?: string;
  lastDate?: string;
};

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const div = (a: number, b: number) => (b ? a / b : 0);
export const originOf = (o: CrmOrder) => (o.isSubscription ? "subscription" : platformFromOrder(o));
export const originLabel = (id: string) => PLATFORM_LABEL[id] ?? id;

export function buildCustomers(orders: CrmOrder[], marginOf: (o: CrmOrder) => number): Customer[] {
  const by = new Map<string, CrmOrder[]>();
  for (const o of orders) {
    if (!o.customerId) continue;
    const list = by.get(o.customerId);
    if (list) list.push(o);
    else by.set(o.customerId, [o]);
  }
  return [...by.entries()].map(([id, list]) => {
    const os = [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const first = os[0];
    const last = os[os.length - 1];
    const known = Math.max(...os.map((o) => o.customerOrders ?? 0));
    const origin = originOf(first);
    return {
      id,
      country: last.country ?? first.country,
      orders: os.length,
      missingOrders: Math.max(0, known - os.length),
      revenue: sum(os.map((o) => o.total)),
      refunded: sum(os.map((o) => o.refunded)),
      margin: sum(os.map(marginOf)),
      firstDate: first.date,
      lastDate: last.date,
      origin,
      originLabel: originLabel(origin),
      campaign: first.utmCampaign,
      products: [...new Set(os.flatMap((o) => o.lines.map((l) => l.product)))],
      history: os
        .map((o) => ({
          name: o.name ?? o.id,
          date: o.date,
          total: o.total,
          refunded: o.refunded,
          margin: marginOf(o),
          products: o.lines.map((l) => (l.quantity > 1 ? `${l.quantity}× ${l.product}` : l.product)),
          source: originLabel(originOf(o)),
        }))
        .reverse(),
    };
  });
}

const isRepeat = (c: Customer) => c.orders + c.missingOrders > 1;

export function summarize(customers: Customer[], orders: CrmOrder[]): CustomerSummary {
  const revenue = sum(customers.map((c) => c.revenue));
  const repeat = customers.filter(isRepeat).length;
  const days = orders.map((o) => o.date).sort();
  return {
    customers: customers.length,
    repeat,
    repeatRate: div(repeat, customers.length) * 100,
    revenuePerCustomer: div(revenue, customers.length),
    marginPerCustomer: div(sum(customers.map((c) => c.margin)), customers.length),
    refundRate: div(sum(customers.map((c) => c.refunded)), revenue) * 100,
    orders: orders.length,
    ordersWithoutCustomer: orders.filter((o) => !o.customerId).length,
    firstDate: days[0],
    lastDate: days[days.length - 1],
  };
}

export function byOrigin(customers: Customer[]): OriginRow[] {
  const by = new Map<string, Customer[]>();
  for (const c of customers) by.set(c.origin, [...(by.get(c.origin) ?? []), c]);
  return [...by.entries()]
    .map(([origin, cs]) => {
      const revenue = sum(cs.map((c) => c.revenue));
      return {
        origin,
        label: originLabel(origin),
        customers: cs.length,
        repeatRate: div(cs.filter(isRepeat).length, cs.length) * 100,
        revenuePerCustomer: div(revenue, cs.length),
        marginPerCustomer: div(sum(cs.map((c) => c.margin)), cs.length),
        refundRate: div(sum(cs.map((c) => c.refunded)), revenue) * 100,
      };
    })
    .sort((a, b) => b.customers - a.customers);
}
