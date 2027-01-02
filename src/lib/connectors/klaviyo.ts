import type { Credentials, TestResult } from "../types";
import { num } from "./http";

/** Klaviyo, read only: https://developers.klaviyo.com/en/reference */
const HOST = "https://a.klaviyo.com";
const REVISION = "2026-10-15";

const fail = (status: number, m: string) => Object.assign(new Error(m), { friendly: true, status });

async function call<T>(c: Credentials, path: string, body?: unknown, attempt = 0): Promise<T> {
  const url = new URL(path, HOST);
  if (url.origin !== HOST) throw fail(0, "Endereço inesperado da Klaviyo.");
  let res: Response;
  try {
    res = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Klaviyo-API-Key ${c.apiKey?.trim()}`,
        revision: REVISION,
        Accept: "application/vnd.api+json",
        ...(body ? { "Content-Type": "application/vnd.api+json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw fail(0, "A Klaviyo não respondeu.");
  }
  // Reports allow 2 requests a minute, so waiting is part of the normal path.
  if (res.status === 429 && attempt < 4) {
    const wait = Number(res.headers.get("retry-after")) || 30;
    if (wait <= 90) {
      await new Promise((r) => setTimeout(r, wait * 1000));
      return call(c, path, body, attempt + 1);
    }
  }
  if (res.status === 429) throw fail(429, "O limite de consultas da Klaviyo acabou por hoje. O CRM tenta de novo sozinho.");
  if (res.status === 401) throw fail(401, "A Klaviyo recusou a chave. Use uma Private API Key, que começa com pk_.");
  if (res.status === 403) throw fail(403, "Falta permissão na chave. Libere leitura de Accounts, Metrics, Flows e Campaigns.");
  if (res.status >= 500) throw fail(res.status, "A Klaviyo está fora do ar no momento.");
  if (!res.ok) throw fail(res.status, `A Klaviyo não aceitou a consulta (erro ${res.status}).`);
  return (await res.json()) as T;
}

export async function account(c: Credentials) {
  const j = await call<{ data: { id: string; attributes: { contact_information?: { organization_name?: string }; timezone?: string; preferred_currency?: string } }[] }>(c, "/api/accounts");
  const a = j.data[0];
  return { id: a?.id ?? "", name: a?.attributes.contact_information?.organization_name ?? "Klaviyo", timeZone: a?.attributes.timezone || "UTC", currency: (a?.attributes.preferred_currency || "USD").toUpperCase() };
}

/** Id of the "Placed Order" metric, the store's sales. Shopify's own when there is more than one. */
export async function orderMetric(c: Credentials): Promise<string> {
  type M = { id: string; attributes: { name: string; integration?: { name?: string } | null } };
  const found: M[] = [];
  let next: string | null | undefined = "/api/metrics";
  for (let i = 0; next && i < 20; i++) {
    const j: { data: M[]; links?: { next?: string | null } } = await call(c, next);
    found.push(...j.data.filter((m) => m.attributes.name === "Placed Order"));
    next = j.links?.next;
  }
  const m = found.find((x) => x.attributes.integration?.name === "Shopify") ?? found[0];
  if (!m) throw fail(404, "A Klaviyo ainda não recebe as vendas da loja. Ligue a Shopify dentro da Klaviyo.");
  return m.id;
}

export async function test(c: Credentials): Promise<TestResult> {
  const a = await account(c);
  await orderMetric(c);
  return { ok: true, message: `Conectado a ${a.name}` };
}

export type Sender = { id: string; name: string; channel: string; recipients: number; delivered: number; opens: number; clicks: number; orders: number; revenue: number; unsubscribes: number; spam: number };
/** Local wall-clock times of the account; the offset is ignored by Klaviyo. */
export type Frame = { start: string; end: string };

/** Results by flow or by campaign. */
export async function report(c: Credentials, kind: "flow" | "campaign", metric: string, frame: Frame): Promise<Sender[]> {
  const name = kind === "flow" ? "flow_name" : "campaign_message_name";
  const body = {
    data: {
      type: `${kind}-values-report`,
      attributes: {
        statistics: ["recipients", "delivered", "opens_unique", "clicks_unique", "conversions", "conversion_value", "unsubscribe_uniques", "spam_complaints"],
        timeframe: { start: `${frame.start}+00:00`, end: `${frame.end}+00:00` },
        conversion_metric_id: metric,
        group_by: [`${kind}_id`, `${kind}_message_id`, name, "send_channel"],
      },
    },
  };
  const by = new Map<string, Sender>();
  let path: string | null | undefined = `/api/${kind}-values-reports`;
  for (let i = 0; path && i < 5; i++) {
    const j: { data: { attributes: { results: { groupings: Record<string, string>; statistics: Record<string, unknown> }[] } }; links?: { next?: string | null } } = await call(c, path, body);
    for (const r of j.data.attributes.results) {
      const id = r.groupings[`${kind}_id`] ?? "";
      const channel = r.groupings.send_channel ?? "";
      const k = `${id}|${channel}`;
      const s = by.get(k) ?? { id, name: r.groupings[name] || id, channel, recipients: 0, delivered: 0, opens: 0, clicks: 0, orders: 0, revenue: 0, unsubscribes: 0, spam: 0 };
      by.set(k, s);
      const v = (x: string) => num(r.statistics[x]);
      s.recipients += v("recipients");
      s.delivered += v("delivered");
      s.opens += v("opens_unique");
      s.clicks += v("clicks_unique");
      s.orders += v("conversions");
      s.revenue += v("conversion_value");
      s.unsubscribes += v("unsubscribe_uniques");
      s.spam += v("spam_complaints");
    }
    path = j.links?.next;
  }
  return [...by.values()];
}

/** The store's sales by day, and the part Klaviyo credits to its messages. */
export async function sales(c: Credentials, metric: string, frame: Frame, timezone: string): Promise<{ date: string; total: number; attributed: number }[]> {
  const j = await call<{ data: { attributes: { dates: string[]; data: { dimensions: (string | null)[]; measurements: { sum_value?: number[] } }[] } } }>(c, "/api/metric-aggregates", {
    data: {
      type: "metric-aggregate",
      attributes: {
        metric_id: metric,
        measurements: ["sum_value"],
        interval: "day",
        page_size: 500,
        by: ["$attributed_channel"],
        filter: [`greater-or-equal(datetime,${frame.start})`, `less-than(datetime,${frame.end})`],
        timezone,
      },
    },
  });
  const a = j.data.attributes;
  return a.dates.map((d, i) => {
    let total = 0;
    let attributed = 0;
    for (const s of a.data) {
      const v = num(s.measurements.sum_value?.[i]);
      total += v;
      if (s.dimensions[0]) attributed += v;
    }
    return { date: d.slice(0, 10), total, attributed };
  });
}

/** Campaign names and send dates, by id. */
export async function campaigns(c: Credentials): Promise<Record<string, { name: string; sentAt?: string }>> {
  const out: Record<string, { name: string; sentAt?: string }> = {};
  for (const channel of ["email", "sms"]) {
    const qs = new URLSearchParams({ filter: `equals(messages.channel,"${channel}")`, "fields[campaign]": "name,send_time", sort: "-created_at" });
    let next: string | null | undefined = `/api/campaigns?${qs}`;
    for (let i = 0; next && i < 3; i++) {
      const j: { data: { id: string; attributes: { name: string; send_time?: string | null } }[]; links?: { next?: string | null } } = await call(c, next);
      for (const x of j.data) out[x.id] = { name: x.attributes.name, sentAt: x.attributes.send_time ?? undefined };
      next = j.links?.next;
    }
  }
  return out;
}
