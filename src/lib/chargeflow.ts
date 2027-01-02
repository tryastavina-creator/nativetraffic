import "server-only";
import { chargeflow } from "./connectors";
import type { CfAlert, Dispute } from "./connectors/chargeflow";
import { getConnection, readDoc, writeDoc } from "./store";

/** Disputes and alerts of the last 180 days, in the "chargeflow" document. No customer data is kept. */
export type ChargeflowDoc = { disputes: Dispute[]; alerts: CfAlert[]; syncedAt?: string; triedAt?: string; error?: string; alertsError?: string };
const DOC = "chargeflow";
const DAY = 86400_000;

const g = globalThis as unknown as { __ntChargeflow?: Promise<void> | null };
export const chargeflowSyncing = () => !!g.__ntChargeflow;
export const readChargeflow = () => readDoc<ChargeflowDoc>(DOC, { disputes: [], alerts: [] });

export function syncChargeflow(): Promise<void> {
  g.__ntChargeflow ??= run().finally(() => {
    g.__ntChargeflow = null;
  });
  return g.__ntChargeflow;
}
async function run() {
  const conn = await getConnection("chargeflow");
  if (!conn?.lastTestOk) return;
  const since = new Date(Date.now() - 180 * DAY).toISOString();
  const now = new Date().toISOString();
  const d = await readChargeflow();
  const [disputes, alerts] = await Promise.allSettled([chargeflow.disputes(conn.credentials, since), chargeflow.alerts(conn.credentials, since)]);
  // Each list keeps its last good copy when it can't be read.
  if (disputes.status === "fulfilled") Object.assign(d, { disputes: disputes.value, syncedAt: now, error: undefined });
  else d.error = (disputes.reason as Error).message;
  if (alerts.status === "fulfilled") Object.assign(d, { alerts: alerts.value, alertsError: undefined });
  else {
    const { status, message } = alerts.reason as { status?: number; message: string };
    d.alertsError = status === 401 || status === 403 ? "Os alertas não estão liberados na sua conta. Peça ao suporte da Chargeflow para liberar a leitura pela API." : message;
  }
  d.triedAt = now;
  // Disconnected meanwhile: what arrived late is not kept.
  if (await getConnection("chargeflow")) await writeDoc(DOC, d);
}
