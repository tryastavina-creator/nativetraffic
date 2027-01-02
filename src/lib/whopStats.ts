import type { CrmOrder, WhopPayment } from "./types";

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export const isPaid = (p: WhopPayment) => p.status === "paid";
/** The first try never became money: declined by the bank or by Whop's risk checks. */
export const isDeclined = (p: WhopPayment) => !isPaid(p) && !p.renewal && (["failed", "blocked"].includes(p.substatus) || !!p.declineCode);
export const isOpenDispute = (p: WhopPayment) => /^(dispute|resolution)_/.test(p.substatus) && !/_(won|lost|closed)$/.test(p.substatus);
/** What a lost chargeback took, beyond anything already refunded. */
export const lostToDispute = (p: WhopPayment) => (p.substatus === "dispute_lost" ? Math.max(0, p.total - p.refunded) : 0);
export const netOf = (p: WhopPayment) => p.total - (p.fee ?? 0) - p.refunded - lostToDispute(p);

export type WhopTotals = {
  received: number;
  payments: number;
  fees: number;
  feePercent: number;
  refunded: number;
  disputeLoss: number;
  net: number;
  declined: number;
  approval: number | null;
};

export function totalsOf(list: WhopPayment[]): WhopTotals {
  const paid = list.filter(isPaid);
  const declined = list.filter(isDeclined).length;
  const received = sum(paid.map((p) => p.total));
  const fees = sum(paid.map((p) => p.fee ?? 0));
  return {
    received,
    payments: paid.length,
    fees,
    feePercent: received ? (fees / received) * 100 : 0,
    refunded: sum(paid.map((p) => p.refunded)),
    disputeLoss: sum(paid.map(lostToDispute)),
    net: sum(paid.map(netOf)),
    declined,
    approval: paid.length + declined ? (paid.length / (paid.length + declined)) * 100 : null,
  };
}

export const viaWhop = (o: CrmOrder) => !!o.gateways?.some((x) => /whop/i.test(x));

const WINDOW = 30 * 60_000;

/**
 * Pairs each paid payment with the Shopify order it paid: gateway "Whop", same amount (in any of the payment's
 * currencies) and at most 30 minutes apart. Closest pairs first, each order used once.
 */
export function matchOrders(payments: WhopPayment[], orders: CrmOrder[]): Map<string, CrmOrder> {
  const pairs: { p: WhopPayment; o: CrmOrder; gap: number }[] = [];
  const candidates = orders.filter(viaWhop).map((o) => ({ o, t: Date.parse(o.createdAt) })).sort((a, b) => a.t - b.t);
  for (const p of payments) {
    if (!isPaid(p)) continue;
    const t = Date.parse(p.paidAt ?? p.createdAt);
    let lo = 0;
    let hi = candidates.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (candidates[mid].t < t - WINDOW) lo = mid + 1;
      else hi = mid;
    }
    for (let i = lo; i < candidates.length && candidates[i].t <= t + WINDOW; i++) {
      const { o, t: ot } = candidates[i];
      if ([p.total, ...p.otherTotals].some((x) => Math.abs(x - (o.original?.total ?? o.total)) < 0.015)) pairs.push({ p, o, gap: Math.abs(ot - t) });
    }
  }
  pairs.sort((a, b) => a.gap - b.gap);
  const out = new Map<string, CrmOrder>();
  const used = new Set<string>();
  for (const { p, o } of pairs) {
    if (out.has(p.id) || used.has(o.id)) continue;
    out.set(p.id, o);
    used.add(o.id);
  }
  return out;
}

/** Order id → share of the sale Whop kept. A share, because the payment may have settled in another currency. */
export function feeRates(payments: WhopPayment[], orders: CrmOrder[]): Map<string, number> {
  const pairs = matchOrders(payments, orders);
  const out = new Map<string, number>();
  for (const p of payments) {
    const o = pairs.get(p.id);
    if (o && p.fee !== undefined && p.total > 0) out.set(o.id, p.fee / p.total);
  }
  return out;
}
