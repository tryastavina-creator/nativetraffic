import "server-only";
import { cached, hashKey } from "./cache";
import { http } from "./connectors/http";

/**
 * European Central Bank daily reference rates, through Frankfurter (free, no key; only currency codes and dates are sent).
 * Without a rate it fails: a wrong total is worse than a warning.
 */
const BASE = "https://api.frankfurter.dev/v1";

const minus = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

/** Rates from one currency to another since `since`, as [day, rate] in date order. */
async function series(from: string, to: string, since: string): Promise<[string, number][]> {
  // From the start of the month, minus 10 days: there is no rate on weekends and holidays, so the last one before counts.
  const start = minus(`${since.slice(0, 7)}-01`, 10);
  const load = async () => {
    const r = await http<{ rates?: Record<string, Record<string, number>> }>(`${BASE}/${start}..?base=${encodeURIComponent(from)}&symbols=${encodeURIComponent(to)}`);
    const list = Object.entries(r.rates ?? {})
      .map(([day, x]): [string, number] => [day, x[to]])
      .filter(([, rate]) => rate > 0)
      .sort((a, b) => a[0].localeCompare(b[0]));
    if (!list.length) throw new Error("sem cotação");
    return list;
  };
  return (await cached(hashKey("fx", from, to, start), load, { ttl: 3 * 3600_000, maxStale: 24 * 3600_000 })).value;
}

export type Convert = (amount: number, currency: string, day: string) => number;

/** Converts amounts to `to` by the rate of their day. Loads what the given currencies need since their first day. */
export async function converter(to: string, needs: { currency: string; day: string }[]): Promise<Convert> {
  const first = new Map<string, string>();
  for (const { currency, day } of needs) if (currency !== to && (!first.has(currency) || day < first.get(currency)!)) first.set(currency, day);
  const tables = new Map<string, [string, number][]>();
  try {
    await Promise.all([...first].map(async ([currency, day]) => tables.set(currency, await series(currency, to, day))));
  } catch {
    throw Object.assign(new Error(`não foi possível buscar a cotação de ${[...first.keys()].join(", ")} para ${to}. Tente de novo em alguns minutos.`), { friendly: true });
  }
  return (amount, currency, day) => {
    if (currency === to || !amount) return amount;
    const table = tables.get(currency)!;
    let rate = table[0][1];
    for (const [d, r] of table) {
      if (d > day) break;
      rate = r;
    }
    return amount * rate;
  };
}
