import type { Credentials, TestResult, WhopPayment } from "../types";
import { num } from "./http";

/** Whop's current API, read only: https://docs.whop.com/api-reference/payments/list-payments */
const API = "https://api.whop.com/api/v1";
const VERSION = "2026-12-25";

const friendly = (m: string) => Object.assign(new Error(m), { friendly: true });

async function get<T>(c: Credentials, path: string, attempt = 0): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    headers: { Authorization: `Bearer ${c.apiKey}`, "Api-Version-Date": VERSION, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  if (res.status === 429 && attempt < 5) {
    await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
    return get(c, path, attempt + 1);
  }
  if (res.status === 401) throw friendly("chave recusada. Copie de novo a chave inteira em Developer → Account API Keys.");
  if (res.status === 403) throw friendly("a chave não pode ler pagamentos. Libere a permissão payment:basic:read na Whop.");
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}: ${(await res.text()).slice(0, 400)}`);
  return (await res.json()) as T;
}

type Money = { amount: string; currency: string } | null;
type Raw = {
  id: string;
  account_id: string | null;
  created_at: string;
  paid_at: string | null;
  status: string;
  substatus: string;
  currency: string;
  total: Money;
  presentment_total: Money;
  usd_total: Money;
  amount_after_fees: Money;
  refunded_amount: Money;
  payment_method_type: string | null;
  payment_instrument?: { card?: { brand?: string | null } | null } | null;
  billing_address: { country?: string | null } | null;
  decline_code: string | null;
  billing_reason: string | null;
  line_items: { label: string | null; product_title: string | null; quantity: number }[] | null;
};
type Page = { data: Raw[]; page_info: { has_next_page: boolean; end_cursor: string | null; total_count?: number | null; total_count_capped?: boolean } };

function toPayment(p: Raw): WhopPayment {
  const total = num(p.total?.amount);
  return {
    id: p.id,
    createdAt: p.created_at,
    paidAt: p.paid_at ?? undefined,
    status: p.status,
    substatus: p.substatus,
    currency: (p.currency || p.total?.currency || "usd").toUpperCase(),
    total,
    otherTotals: [p.presentment_total, p.usd_total].filter((m) => m).map((m) => num(m!.amount)),
    // Without the value after fees, the fee is unknown, not the whole sale.
    fee: p.amount_after_fees ? Math.max(0, total - num(p.amount_after_fees.amount)) : undefined,
    refunded: num(p.refunded_amount?.amount),
    method: p.payment_instrument?.card?.brand ?? p.payment_method_type ?? undefined,
    product: p.line_items?.map((l) => `${l.quantity > 1 ? `${l.quantity}× ` : ""}${l.product_title ?? l.label ?? ""}`.trim()).filter(Boolean).join(", ") || undefined,
    country: p.billing_address?.country ?? undefined,
    declineCode: p.decline_code ?? undefined,
    renewal: p.billing_reason === "subscription_cycle" || undefined,
  };
}

/** The business behind the key. Its name may need a permission the key lacks; the payments themselves also tell the id. */
export async function account(c: Credentials): Promise<{ id: string; title?: string }> {
  const me = await get<{ id: string; title?: string }>(c, "/accounts/me").catch(() => null);
  if (me?.id) return { id: me.id, title: me.title };
  const p = await get<Page>(c, "/payments?first=1");
  return { id: p.data[0]?.account_id ?? "whop" };
}

export async function test(c: Credentials): Promise<TestResult> {
  await get<Page>(c, "/payments?first=1");
  const a = await account(c);
  return { ok: true, message: a.title ? `Conectado a ${a.title}` : "Conectado à Whop" };
}

const DISPUTES = [
  "dispute_warning", "dispute_needs_response", "dispute_warning_needs_response", "resolution_needs_response",
  "dispute_under_review", "dispute_warning_under_review", "resolution_under_review", "dispute_won",
  "dispute_warning_closed", "resolution_won", "dispute_lost", "dispute_closed", "resolution_lost",
];

/**
 * Payments created since a moment (all when empty), page by page. Whop can't filter by "changed since", so an
 * incremental read also asks for what was refunded since then and for every disputed payment, whatever its age.
 */
export async function eachPayment(
  c: Credentials,
  opts: { createdAfter?: string; refundedAfter?: string },
  onTotal: (n: number | undefined) => void,
  onPage: (p: WhopPayment[]) => Promise<void>,
) {
  const lists: [string, string][][] = [opts.createdAfter ? [["created_after", opts.createdAfter]] : []];
  if (opts.refundedAfter) lists.push([["refunded_after", opts.refundedAfter]], DISPUTES.map((d) => ["substatuses", d]));
  for (const [i, filter] of lists.entries()) {
    let after: string | null = null;
    for (;;) {
      const q = new URLSearchParams([...filter, ["first", "100"], ["order", "created_at"], ["direction", "desc"]]);
      if (after) q.set("after", after);
      // The total only makes sense when there is a single list to read.
      else if (i === 0 && lists.length === 1) q.set("include_total_count", "true");
      const d: Page = await get<Page>(c, `/payments?${q}`);
      if (!after && i === 0) onTotal(d.page_info.total_count_capped ? undefined : (d.page_info.total_count ?? undefined));
      await onPage(d.data.map(toPayment));
      if (!d.page_info.has_next_page || !d.page_info.end_cursor) break;
      after = d.page_info.end_cursor;
    }
  }
}
