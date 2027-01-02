import { NextResponse } from "next/server";
import { getConnection, listVariants } from "@/lib/store";
import { advanceStudio, createAds, readStudio } from "@/lib/studio";
import { briefProblem, type Brief, type StudioAd, type StudioJob } from "@/lib/studioShared";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export type StudioData = {
  connection: { ok: boolean; message: string } | null;
  ads: StudioAd[];
  jobs: Omit<StudioJob, "body" | "endpoint" | "requestId">[];
  /** Estimated spend of what was made this month, in dollars. */
  monthUsd: number;
};

export async function GET() {
  await advanceStudio().catch(() => {});
  const [conn, d, variants] = await Promise.all([getConnection("higgsfield"), readStudio(), listVariants()]);
  const published = new Set(variants.filter((v) => v.published?.length).map((v) => v.id));
  const month = new Date().toISOString().slice(0, 7);
  const body: StudioData = {
    connection: conn ? { ok: !!conn.lastTestOk, message: conn.lastTestMessage ?? "" } : null,
    // A native ad that went to a campaign from the library is live, whatever the column it was left in.
    ads: d.ads.map((a) => (a.variantId && published.has(a.variantId) && a.status === "approved" ? { ...a, status: "live" as const } : a)).reverse(),
    jobs: d.jobs.filter((j) => j.status !== "done").map(({ body: _b, endpoint: _e, requestId: _r, ...j }) => j).reverse(),
    monthUsd: d.jobs.filter((j) => j.status === "done" && j.createdAt.startsWith(month)).reduce((s, j) => s + ((j.usd ?? 0) * (j.count - (j.missing ?? 0))) / j.count, 0),
  };
  return NextResponse.json(body);
}

/** Creates the ads of a brief. This spends Higgsfield balance. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Brief;
  const problem = briefProblem(b);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  try {
    return NextResponse.json({ requests: await createAds(b) }, { status: 202 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: (e as { status?: number }).status === 400 ? 400 : 502 });
  }
}
