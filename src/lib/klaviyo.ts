import "server-only";
import { klaviyo } from "./connectors";
import type { Frame, Sender } from "./connectors/klaviyo";
import { getConnection, readDoc, writeDoc } from "./store";

/** Mirror of Klaviyo's results, in the "klaviyo" document. No subscriber data is read. */
export type KlaviyoSender = Sender & { sentAt?: string };
export type KlaviyoDoc = {
  account?: { id: string; name: string; timeZone: string; currency: string };
  periods: Record<string, { flows: KlaviyoSender[]; campaigns: KlaviyoSender[] }>;
  sales: { date: string; total: number; attributed: number }[];
  syncedAt?: string;
  triedAt?: string;
  error?: string;
};
export const KLAVIYO_DAYS = [30, 7, 90];
const DOC = "klaviyo";
const EMPTY: KlaviyoDoc = { periods: {}, sales: [] };
const EVERY = 2 * 3600_000;

const g = globalThis as unknown as { __ntKlaviyo?: Promise<void> | null };
export const klaviyoSyncing = () => !!g.__ntKlaviyo;
export const readKlaviyo = () => readDoc<KlaviyoDoc>(DOC, EMPTY);

/** Automatic every 2 hours: the reports allow 225 requests a day. */
export function syncKlaviyo(force = false): Promise<void> {
  g.__ntKlaviyo ??= run(force).finally(() => {
    g.__ntKlaviyo = null;
  });
  return g.__ntKlaviyo;
}

const local = (at: number, timeZone: string) => new Date(at).toLocaleString("sv-SE", { timeZone }).replace(" ", "T");
function frame(days: number, timeZone: string): Frame {
  const now = Date.now();
  const start = new Date(`${local(now, timeZone).slice(0, 10)}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return { start: start.toISOString().slice(0, 19), end: local(now, timeZone) };
}

async function run(force: boolean) {
  const conn = await getConnection("klaviyo");
  if (!conn?.lastTestOk) return;
  let d = await readKlaviyo();
  if (!force && d.triedAt && Date.now() - Date.parse(d.triedAt) < EVERY) return;
  const c = conn.credentials;
  // Disconnected meanwhile: what arrives late is not kept.
  const save = async () => {
    if (await getConnection("klaviyo")) await writeDoc(DOC, d);
  };
  try {
    const account = await klaviyo.account(c);
    // Another account was connected: its numbers must not mix with the previous one's.
    if (d.account && d.account.id !== account.id) d = { periods: {}, sales: [] };
    d.account = account;
    d.triedAt = new Date().toISOString();
    const metric = await klaviyo.orderMetric(c);
    d.sales = await klaviyo.sales(c, metric, frame(90, account.timeZone), account.timeZone);
    const names = await klaviyo.campaigns(c).catch(() => ({}) as Awaited<ReturnType<typeof klaviyo.campaigns>>);
    for (const days of KLAVIYO_DAYS) {
      const f = frame(days, account.timeZone);
      const [flows, campaigns] = await Promise.all([klaviyo.report(c, "flow", metric, f), klaviyo.report(c, "campaign", metric, f)]);
      d.periods[days] = { flows, campaigns: campaigns.map((x) => ({ ...x, ...names[x.id] })) };
      await save();
    }
    d.syncedAt = new Date().toISOString();
    d.error = undefined;
  } catch (e) {
    d.triedAt = new Date().toISOString();
    d.error = (e as Error).message;
  }
  await save();
}
