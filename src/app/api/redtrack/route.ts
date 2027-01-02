import { NextResponse } from "next/server";
import { bustCache, friendlyError } from "@/lib/cache";
import { RT_GROUPS, fetchBreakdown, fetchProblems, fetchSources, type RtGroup, type RtProblem, type RtRow } from "@/lib/connectors/redtrack";
import { rangeFromPreset } from "@/lib/metrics";
import { getSettings, listConnections } from "@/lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PRESETS = ["today", "yesterday", "7d", "30d", "month"];
export type RedtrackData = {
  connection: { id: string; ok: boolean; message: string } | null;
  currency: string;
  range: { from: string; to: string };
  days: { date: string; revenue: number; cost: number; clicks: number; conversions: number }[];
  rows: RtRow[];
  /** RedTrack answers with at most 1,000 lines. */
  cut: boolean;
  problems: RtProblem[] | null;
  sources: { key: string; name: string }[];
  /** Key of the source the numbers are limited to; empty means all. */
  source: string;
  error?: string;
};

/** ?preset=7d&group=campaign&source=mediago&refresh=1 → RedTrack's report, read with the key already saved in the CRM. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const preset = PRESETS.includes(q.get("preset") ?? "") ? q.get("preset")! : "7d";
  const group: RtGroup = RT_GROUPS.find((g) => g === q.get("group")) ?? "campaign";
  const [conn, settings] = [(await listConnections()).find((c) => c.provider === "redtrack"), await getSettings()];
  const range = rangeFromPreset(preset);
  if (q.get("refresh") === "1") bustCache();
  const body: RedtrackData = { connection: conn ? { id: conn.id, ok: !!conn.lastTestOk, message: conn.lastTestMessage ?? "" } : null, currency: settings.currency, range, days: [], rows: [], cut: false, problems: null, sources: [], source: "" };
  if (conn?.lastTestOk) {
    const ic = settings.redtrackIcField || undefined;
    try {
      const sources = await fetchSources(conn.credentials, rangeFromPreset("today").to);
      const only = sources.find((s) => s.key === q.get("source"));
      body.sources = sources.map(({ key, name }) => ({ key, name }));
      body.source = only?.key ?? "";
      const [byDay, rows, problems] = await Promise.all([
        fetchBreakdown(conn.credentials, range, "date", ic, only?.ids),
        fetchBreakdown(conn.credentials, range, group, ic, only?.ids),
        fetchProblems(conn.credentials).catch(() => null),
      ]);
      const at = new Map(byDay.map((r) => [r.name.slice(0, 10), r]));
      for (const d = new Date(`${range.from}T00:00:00Z`); d.toISOString().slice(0, 10) <= range.to; d.setUTCDate(d.getUTCDate() + 1)) {
        const date = d.toISOString().slice(0, 10);
        const r = at.get(date);
        body.days.push({ date, revenue: r?.revenue ?? 0, cost: r?.cost ?? 0, clicks: r?.clicks ?? 0, conversions: r?.conversions ?? 0 });
      }
      body.rows = rows;
      body.cut = rows.length >= 1000;
      body.problems = problems;
    } catch (e) {
      body.error = friendlyError("RedTrack", e);
    }
  }
  return NextResponse.json(body);
}
