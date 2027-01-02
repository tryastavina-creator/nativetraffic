import type { Settings, SupplierCost } from "./store";
import type { Order } from "./types";

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export const viaVoss = (o: Order) => /\bvoss\b/i.test(o.app ?? "");

/** Costs of one order (supplier, shipping, payment fee), the same everywhere: dashboard, campaigns and customers. */
export function orderCosts(settings: Settings, supplierCosts?: Record<string, SupplierCost>, realFees?: Map<string, number>) {
  const supplierCost = (product: string): number | undefined => {
    const name = product.toLowerCase();
    let best: [string, number] | undefined;
    for (const [k, v] of Object.entries(settings.productCosts ?? {})) {
      const key = k.toLowerCase().trim();
      if (key && name.includes(key) && (!best || key.length > best[0].length)) best = [key, v];
    }
    return best?.[1];
  };
  const knownUnitCost = (l: Order["lines"][number]) => l.unitCost || supplierCost(l.product);
  // Unknown product: the average unit cost learned from the Wiio uploads, else the default % of the price.
  const model = settings.supplierModel;
  const lineCost = (l: Order["lines"][number]) =>
    l.quantity * (knownUnitCost(l) ?? (model?.avgProductPerUnit || (l.price * settings.defaultCogsPercent) / 100));
  const exact = (o: Order) => supplierCosts?.[o.name ?? o.id];
  const tableShipping = (o: Order) => {
    const units = sum(o.lines.map((l) => l.quantity));
    if (!units || !settings.shippingFirstItem) return 0;
    return settings.shippingFirstItem + (units - 1) * (settings.shippingExtraItem || 0);
  };
  const shippingFor = (o: Order) => exact(o)?.shipping ?? tableShipping(o);
  const productCostFor = (o: Order) => exact(o)?.product ?? sum(o.lines.map(lineCost));
  /** What the processor really kept (Whop) when known, else the fee set in Configurações. */
  const hasRealFee = (o: Order) => !!realFees?.has(o.id);
  const vossFee = (o: Order) => (viaVoss(o) ? (o.total * (settings.vossFeePercent ?? 0)) / 100 : 0);
  const feeFor = (o: Order) =>
    (hasRealFee(o) ? o.total * realFees!.get(o.id)! : o.total * (settings.paymentFeePercent / 100) + settings.paymentFeeFixed) + vossFee(o);
  const costFor = (o: Order) => productCostFor(o) + shippingFor(o);
  /** What the order leaves to pay for ads: sale − refund − product − shipping − fee. */
  const marginFor = (o: Order) => o.total - o.refunded - costFor(o) - feeFor(o);
  return { exact, knownUnitCost, lineCost, shippingFor, feeFor, hasRealFee, costFor, marginFor };
}
