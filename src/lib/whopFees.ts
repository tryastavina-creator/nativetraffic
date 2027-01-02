import "server-only";
import { listCrmOrders, syncState } from "./crmOrders";
import { listWhopPayments, whopState } from "./whopPayments";
import { feeRates } from "./whopStats";

let memo: { key: string; rates: Map<string, number> } | null = null;

/** Real Whop fee of each order paid there, as a share of the order (Shopify order id → 0.03). Redone after each sync. */
export async function whopFeeRates(): Promise<Map<string, number>> {
  const [shop, whop] = await Promise.all([syncState(), whopState()]);
  if (!whop.account) return new Map();
  const key = [shop.shop, shop.lastOkAt, whop.account, whop.lastOkAt].join("|");
  if (memo?.key !== key) memo = { key, rates: feeRates(await listWhopPayments(), await listCrmOrders()) };
  return memo.rates;
}
