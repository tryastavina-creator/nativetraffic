import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { higgsfield } from "./connectors";
import type { HfError } from "./connectors/higgsfield";
import { normProduct } from "./naming";
import { getAsset, getConnection, getSettings, listSavedHeadlines, listVariants, putAsset, readDoc, saveVariants, updateVariant, writeDoc } from "./store";
import { PIPELINES, requestsFor, type Brief, type StudioAd, type StudioJob, type StudioStatus } from "./studioShared";

/** Ads made with Higgsfield: requests on their way and finished images, in the "estudio" document. */
type Doc = { jobs: StudioJob[]; ads: StudioAd[] };
const DOC = "estudio";
const HOUR = 3600_000;

/** On globalThis because the routes and the background job are bundled apart. */
const g = globalThis as unknown as { __ntStudio?: { lock: Promise<unknown>; advancing: Promise<void> | null; urls: Map<string, { url: string; at: number }>; prices: Map<string, { usd: number; at: number }> } };
const live = (g.__ntStudio ??= { lock: Promise.resolve(), advancing: null, urls: new Map(), prices: new Map() });

export const readStudio = () => readDoc<Doc>(DOC, { jobs: [], ads: [] });

/** One change at a time, so two never overwrite each other. */
function change<T>(fn: (d: Doc) => T | Promise<T>): Promise<T> {
  const next = live.lock.then(async () => {
    const d = await readStudio();
    const out = await fn(d);
    d.jobs = d.jobs.slice(-1000);
    await writeDoc(DOC, d);
    return out;
  });
  live.lock = next.catch(() => {});
  return next;
}
const patchJob = (id: string, p: Partial<StudioJob>) =>
  change((d) => {
    const j = d.jobs.find((x) => x.id === id);
    if (j) Object.assign(j, p);
  });

async function credentials() {
  const conn = await getConnection("higgsfield");
  if (!conn?.lastTestOk) throw Object.assign(new Error("Conecte a Higgsfield primeiro."), { friendly: true, status: 400 });
  return conn.credentials;
}

/** Addresses Higgsfield can open. Images saved here are sent to it, since the CRM may not be reachable from outside. */
async function imageUrls(b: Brief): Promise<string[]> {
  const c = await credentials();
  return Promise.all(
    [...b.images.slice(0, 3), ...(b.like ? [b.like] : [])].map(async (x) => {
      if (x.startsWith("https://")) return x;
      const known = live.urls.get(x);
      if (known && Date.now() - known.at < HOUR) return known.url;
      const a = await getAsset(x);
      if (!a) throw Object.assign(new Error("A foto não foi encontrada. Envie de novo."), { friendly: true, status: 400 });
      const url = await higgsfield.upload(c, a.bytes, a.mime);
      live.urls.set(x, { url, at: Date.now() });
      return url;
    }),
  );
}

/** Price of a brief in dollars; undefined when Higgsfield doesn't give one. */
export async function priceOf(b: Brief): Promise<number | undefined> {
  const c = await credentials();
  const each = await Promise.all(requestsFor(b, await imageUrls(b)).map((r) => price(c, r.endpoint, r.body)));
  return each.every((x) => x !== undefined) ? each.reduce<number>((a, x) => a + x!, 0) : undefined;
}
async function price(c: Record<string, string>, endpoint: string, body: Record<string, unknown>) {
  const key = createHash("sha256").update(JSON.stringify([c.keyId, endpoint, body])).digest("hex");
  const known = live.prices.get(key);
  if (known && Date.now() - known.at < HOUR) return known.usd;
  const usd = await higgsfield.estimate(c, endpoint, body);
  if (usd !== undefined) {
    if (live.prices.size > 500) live.prices.clear();
    live.prices.set(key, { usd, at: Date.now() });
  }
  return usd;
}

/** Saves the requests, then sends them without making the page wait. */
export async function createAds(b: Brief): Promise<number> {
  const c = await credentials();
  const now = new Date().toISOString();
  const jobs: StudioJob[] = await Promise.all(
    requestsFor(b, await imageUrls(b)).map(async (r) => ({
      id: randomUUID(),
      pipeline: b.pipeline,
      product: b.product.trim().slice(0, 150),
      format: b.format,
      headline: b.headline?.trim().slice(0, 150) || undefined,
      createdAt: now,
      status: "sending" as const,
      usd: await price(c, r.endpoint, r.body).catch(() => undefined),
      ...r,
    })),
  );
  await change((d) => void d.jobs.push(...jobs));
  void Promise.all(jobs.map((j) => send(c, j))).catch(() => {});
  return jobs.length;
}

async function send(c: Record<string, string>, j: StudioJob) {
  try {
    const requestId = await higgsfield.submit(c, j.endpoint, j.body, j.id);
    await patchJob(j.id, { requestId, status: "waiting" });
  } catch (e) {
    const { status, message } = e as HfError;
    // No answer or a server error: it may have been accepted. Stays "sending" and is asked again with the same key.
    if (!status || status >= 500) return;
    await patchJob(j.id, { status: "failed", error: message });
  }
}

/** Moves every pending request forward: resends the ones without an answer and collects the finished images. */
export function advanceStudio(): Promise<void> {
  live.advancing ??= advance().finally(() => {
    live.advancing = null;
  });
  return live.advancing;
}
async function advance() {
  const pending = (await readStudio()).jobs.filter((j) => j.status === "sending" || j.status === "waiting");
  if (!pending.length) return;
  const c = await credentials();
  await Promise.all(
    pending.map(async (j) => {
      const age = Date.now() - Date.parse(j.createdAt);
      if (j.status === "sending") {
        if (age > HOUR) return patchJob(j.id, { status: "failed", error: "A Higgsfield não confirmou o pedido. Confira o histórico em console.higgsfield.ai antes de repetir." });
        if (age > 45_000) return send(c, j);
        return;
      }
      let s;
      try {
        s = await higgsfield.status(c, j.requestId!);
      } catch (e) {
        if ((e as HfError).status === 404) await patchJob(j.id, { status: "failed", error: "A Higgsfield não encontrou mais este pedido." });
        return; // anything else passes: asked again next time
      }
      if (s.status === "completed") return collect(j, s.images ?? []);
      if (s.status === "nsfw") return patchJob(j.id, { status: "failed", error: "Barrado pela moderação da Higgsfield. Não foi cobrado." });
      if (s.status === "failed" || s.status === "canceled") return patchJob(j.id, { status: "failed", error: "A Higgsfield não conseguiu criar. Não foi cobrado." });
    }),
  );
}

async function collect(j: StudioJob, images: { url: string; index?: number }[]) {
  // Higgsfield deletes its files after 7 days, so each image is kept here. A failed download is tried again next time.
  const ads: StudioAd[] = await Promise.all(
    images.map(async (im, i) => {
      const r = await fetch(im.url, { cache: "no-store", signal: AbortSignal.timeout(60_000) });
      const mime = (r.headers.get("content-type") ?? "").split(";")[0];
      if (!r.ok || !/^image\/(png|jpeg|webp)$/.test(mime)) throw new Error("download");
      const assetId = await putAsset(Buffer.from(await r.arrayBuffer()), mime);
      return { id: `${j.id}-${im.index ?? i}`, jobId: j.id, pipeline: j.pipeline, assetId, product: j.product, angle: j.angle, format: j.format, headline: j.headline, createdAt: new Date().toISOString(), status: "review" as const };
    }),
  ).catch(() => []);
  if (images.length && !ads.length) return;
  await change((d) => {
    const job = d.jobs.find((x) => x.id === j.id);
    if (!job || job.status === "done") return;
    d.ads.push(...ads);
    if (ads.length) Object.assign(job, { status: "done", missing: Math.max(0, j.count - ads.length) || undefined });
    else Object.assign(job, { status: "failed", error: "A Higgsfield terminou sem devolver imagens." });
  });
}

/** "PrevenMD™ OmniPro (Rechargeable)" → the code used in campaign names (OMNIPRO) when one matches. */
async function productCode(title: string) {
  const [variants, saved, settings] = await Promise.all([listVariants(), listSavedHeadlines(), getSettings()]);
  const known = new Set([...variants.map((v) => v.product), ...saved.map((h) => h.product), ...Object.values(settings.creativeProducts ?? {})].map((p) => normProduct(p ?? "")).filter((p) => p.length > 2));
  const full = normProduct(title.replace(/\(.*?\)/g, ""));
  return [...known].filter((k) => full.includes(k)).sort((a, b) => b.length - a.length)[0] ?? full;
}

export async function updateAd(id: string, p: { status?: StudioStatus; headline?: string }): Promise<StudioAd | null> {
  return change(async (d) => {
    const ad = d.ads.find((x) => x.id === id);
    if (!ad) return null;
    if (p.headline !== undefined) ad.headline = p.headline.trim().slice(0, 150) || undefined;
    if (p.status) ad.status = p.status;
    if (ad.pipeline !== "native") return ad;
    const inLibrary = ad.status === "approved" || ad.status === "live";
    if (ad.variantId && (await listVariants()).some((v) => v.id === ad.variantId)) {
      await updateVariant(ad.variantId, { headline: ad.headline ?? "", ...(p.status ? { status: inLibrary ? "new" : "archived" } : {}) });
    } else if (inLibrary) {
      // The library deletes the image together with the creative, so it gets a copy of its own.
      const a = await getAsset(ad.assetId);
      if (!a) return ad;
      const assetId = await putAsset(a.bytes, a.mime);
      ad.variantId = randomBytes(8).toString("hex");
      const angle = PIPELINES.native.angles.find((x) => x.id === ad.angle)?.label ?? ad.angle;
      await saveVariants([
        {
          id: ad.variantId,
          createdAt: new Date().toISOString(),
          origin: "ai",
          product: await productCode(ad.product),
          note: `Higgsfield · ${angle}`,
          source: { platform: "taboola", accountId: "", campaignId: "", campaignName: "Estúdio de anúncios", itemId: "", title: ad.headline ?? "", imageUrl: `/api/assets/${assetId}`, url: "" },
          assetId,
          headline: ad.headline ?? "",
          model: "higgsfield",
          mode: "studio",
          style: ad.angle,
          prompt: "",
          status: "new",
        },
      ]);
    }
    return ad;
  });
}

export const dismissJob = (id: string) =>
  change((d) => {
    d.jobs = d.jobs.filter((j) => j.id !== id || j.status !== "failed");
  });
