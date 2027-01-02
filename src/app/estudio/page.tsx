"use client";
import { Check, Download, ExternalLink, Eye, ImagePlus, Loader2, Minus, Plus, RotateCcw, Sparkles, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { StudioData } from "@/app/api/estudio/route";
import { PlatformLogo } from "@/components/PlatformLogo";
import { Disconnect, post } from "@/components/SyncFlow";
import { money } from "@/components/format";
import type { StoreProduct } from "@/lib/connectors/shopify";
import { LANGUAGES, MAX_ADS, PIPELINES, briefProblem, priceText, type Brief, type Pipeline, type StudioAd, type StudioStatus } from "@/lib/studioShared";
import { AdPreview, ratio } from "./AdPreview";

const LOGOS: Record<Pipeline, string[]> = { native: ["taboola", "revcontent", "outbrain"], meta: ["meta"] };
const srcOf = (x: string) => (/^[a-f0-9]{32}$/.test(x) ? `/api/assets/${x}` : x);
const small = (x: string) => (x.startsWith("https://cdn.shopify.com") ? `${x}${x.includes("?") ? "&" : "?"}width=200` : srcOf(x));
const angleOf = (a: { pipeline: Pipeline; angle: string }) => PIPELINES[a.pipeline].angles.find((x) => x.id === a.angle)?.label ?? a.angle;
const plural = (n: number) => `${n} ${n === 1 ? "anúncio" : "anúncios"}`;

type Picked = { name: string; about?: string; images: string[]; store?: StoreProduct };
const fromStore = (s: StoreProduct): Picked => ({ name: s.title, about: s.description, images: s.images, store: s });

export default function Estudio() {
  const [data, setData] = useState<StudioData | null>(null);
  const [error, setError] = useState("");
  const [pipeline, setPipeline] = useState<Pipeline>("native");
  const [open, setOpen] = useState<StudioAd | null>(null);
  const [like, setLike] = useState<StudioAd | null>(null);
  const [showDiscarded, setShowDiscarded] = useState(false);
  const composer = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/estudio");
      if (!r.ok) throw new Error();
      setData(await r.json());
      setError("");
    } catch {
      setError("Não foi possível carregar o estúdio. Atualize a página.");
    }
  }, []);
  useEffect(() => void load(), [load]);

  const working = !!data?.jobs.some((j) => j.status !== "failed");
  useEffect(() => {
    if (!working) return;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [working, load]);

  const change = async (ad: StudioAd, p: { status?: StudioStatus; headline?: string }) => {
    const r = await fetch("/api/estudio/ads", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: ad.id, ...p }) });
    if (!r.ok) setError("Não foi possível salvar. Tente de novo.");
    else setOpen((o) => (o?.id === ad.id && !p.status ? { ...o, ...p } : o?.id === ad.id ? null : o));
    await load();
  };
  const vary = (ad: StudioAd) => {
    setPipeline(ad.pipeline);
    setLike(ad);
    setOpen(null);
    composer.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const connected = !!data?.connection?.ok;
  const ads = (data?.ads ?? []).filter((a) => a.pipeline === pipeline);
  const jobs = (data?.jobs ?? []).filter((j) => j.pipeline === pipeline);
  const discarded = ads.filter((a) => a.status === "discarded");
  const column = (s: StudioStatus) => ads.filter((a) => a.status === s);
  const making = jobs.filter((j) => j.status !== "failed");
  const failed = jobs.filter((j) => j.status === "failed");

  return (
    <div>
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <PlatformLogo id="higgsfield" size={48} />
          <div>
            <h1 className="page-title">Estúdio de anúncios</h1>
            <p className="text-sm text-muted">Escolha o produto e a Higgsfield cria os anúncios.</p>
          </div>
        </div>
        {connected && (
          <div className="flex items-center gap-3 text-sm text-muted">
            <span className="pill pill-good">Higgsfield conectada</span>
            <span title="Soma das estimativas dos anúncios prontos">~{money(data!.monthUsd, "USD", 2)} este mês</span>
          </div>
        )}
      </header>

      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-bad/30 bg-bad/5 px-3 py-2 text-sm text-bad">
          {error}
        </p>
      )}
      {data && !connected && <Connect previous={data.connection?.message} onDone={load} />}

      <div className="mt-6 grid gap-3 sm:grid-cols-2" role="group" aria-label="Esteira">
        {(Object.keys(PIPELINES) as Pipeline[]).map((id) => {
          const p = PIPELINES[id];
          const waiting = (data?.ads ?? []).filter((a) => a.pipeline === id && a.status === "review").length;
          return (
            <button
              key={id}
              aria-pressed={pipeline === id}
              onClick={() => {
                setPipeline(id);
                setLike(null);
              }}
              className={`card card-pad text-left transition-colors ${pipeline === id ? "!border-brand/60" : "hover:!border-line2"}`}
            >
              <span className="flex items-center gap-2">
                {LOGOS[id].map((l) => (
                  <PlatformLogo key={l} id={l} size={22} />
                ))}
                <span className="ml-1 text-lg font-medium text-zinc-100">{p.label}</span>
                {waiting > 0 && <span className="pill ml-auto border-brand/20 bg-brand/15 text-brand">{waiting} para escolher</span>}
              </span>
              <span className="mt-2 block text-sm text-muted">{p.about}</span>
            </button>
          );
        })}
      </div>

      <div ref={composer} className="scroll-mt-6">
        <Composer key={pipeline} pipeline={pipeline} connected={connected} like={like} onClearLike={() => setLike(null)} onCreated={load} />
      </div>

      <h2 className="h-section">Esteira de {PIPELINES[pipeline].label}</h2>
      {failed.map((j) => (
        <div key={j.id} className="mb-3 flex items-start justify-between gap-3 rounded-lg border border-bad/30 bg-bad/5 px-3 py-2 text-sm">
          <span>
            <span className="text-zinc-100">
              {j.product} · {angleOf(j)}:
            </span>{" "}
            <span className="text-bad">{j.error}</span>
          </span>
          <button
            className="shrink-0 text-muted hover:text-zinc-100"
            aria-label="Fechar aviso"
            onClick={async () => {
              await fetch(`/api/estudio/ads?job=${j.id}`, { method: "DELETE" });
              load();
            }}
          >
            <X size={16} />
          </button>
        </div>
      ))}
      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Column title="Criando" count={making.reduce((s, j) => s + j.count, 0)} empty="Nenhum anúncio sendo criado.">
          {making.flatMap((j) =>
            Array.from({ length: j.count }, (_, i) => (
              <div key={`${j.id}-${i}`} className="overflow-hidden rounded-xl border border-line bg-panel2">
                <div className="flex items-center justify-center bg-gradient-to-br from-brand/20 to-transparent motion-safe:animate-pulse" style={{ aspectRatio: ratio(j.format), maxHeight: 220, width: "100%" }}>
                  <Loader2 size={20} className="text-brand motion-safe:animate-spin" />
                </div>
                <p className="px-3 py-2 text-xs text-muted">
                  {j.product} · {angleOf(j)}
                </p>
              </div>
            )),
          )}
        </Column>
        <Column title="Escolher" count={column("review").length} empty="Os anúncios prontos aparecem aqui.">
          {column("review").map((a) => (
            <AdCard key={a.id} ad={a} onOpen={() => setOpen(a)}>
              <button className="btn-primary flex-1 py-1.5 text-xs" onClick={() => change(a, { status: "approved" })}>
                <Check size={14} /> Aprovar
              </button>
              <button className="btn-ghost px-2.5 py-1.5" aria-label="Descartar" title="Descartar" onClick={() => change(a, { status: "discarded" })}>
                <Trash2 size={14} />
              </button>
            </AdCard>
          ))}
        </Column>
        <Column title="Aprovados" count={column("approved").length} empty="Aprove um anúncio para ele vir para cá.">
          {column("approved").map((a) => (
            <AdCard key={a.id} ad={a} onOpen={() => setOpen(a)}>
              {a.pipeline === "native" ? (
                <Link className="btn-ghost flex-1 py-1.5 text-xs" href="/criativos?tab=variants">
                  Biblioteca
                </Link>
              ) : (
                <a className="btn-ghost flex-1 py-1.5 text-xs" href={`/api/assets/${a.assetId}`} download={fileName(a)}>
                  <Download size={14} /> Baixar
                </a>
              )}
              <button className="btn-ghost flex-1 py-1.5 text-xs" onClick={() => change(a, { status: "live" })}>
                Está no ar
              </button>
            </AdCard>
          ))}
        </Column>
        <Column title="No ar" count={column("live").length} empty="Anúncios já publicados.">
          {column("live").map((a) => (
            <AdCard key={a.id} ad={a} onOpen={() => setOpen(a)}>
              <button className="btn-ghost flex-1 py-1.5 text-xs" onClick={() => vary(a)}>
                <Sparkles size={14} /> Criar variações
              </button>
            </AdCard>
          ))}
        </Column>
      </div>

      {discarded.length > 0 && (
        <div className="mt-6">
          <button className="text-sm text-muted hover:text-zinc-100" aria-expanded={showDiscarded} onClick={() => setShowDiscarded((v) => !v)}>
            {showDiscarded ? "Esconder" : "Mostrar"} descartados ({discarded.length})
          </button>
          {showDiscarded && (
            <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
              {discarded.map((a) => (
                <AdCard key={a.id} ad={a} onOpen={() => setOpen(a)}>
                  <button className="btn-ghost flex-1 py-1.5 text-xs" onClick={() => change(a, { status: "review" })}>
                    <RotateCcw size={14} /> Recuperar
                  </button>
                </AdCard>
              ))}
            </div>
          )}
        </div>
      )}

      {connected && (
        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 text-sm text-muted">
          <a className="inline-flex items-center gap-1.5 hover:text-zinc-100" href="https://console.higgsfield.ai" target="_blank" rel="noreferrer">
            Saldo e histórico na Higgsfield <ExternalLink size={14} />
          </a>
          <Disconnect
            disabled={working}
            consequence="Os anúncios já criados continuam salvos."
            label="Desconectar Higgsfield"
            onConfirm={async () => {
              const r = await fetch("/api/integrations?id=higgsfield", { method: "DELETE" });
              if (!r.ok) setError("Não foi possível desconectar. Tente de novo.");
              load();
            }}
          />
        </div>
      )}

      {open && <AdPreview key={open.id} ad={open} angle={angleOf(open)} fileName={fileName(open)} onClose={() => setOpen(null)} onChange={(p) => change(open, p)} onVary={() => vary(open)} />}
    </div>
  );
}

const fileName = (a: StudioAd) => `${a.product.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40)}-${a.pipeline}-${a.format.replace(":", "x")}-${a.id.slice(0, 4)}${a.id.slice(-2)}`;

function Column({ title, count, empty, children }: { title: string; count: number; empty: string; children: React.ReactNode }) {
  return (
    <section className="card p-3" aria-label={title}>
      <h3 className="flex items-center justify-between px-1 pb-3 text-sm font-medium text-zinc-100">
        {title} <span className="text-xs font-normal text-muted">{count}</span>
      </h3>
      {count ? <div className="space-y-3">{children}</div> : <p className="px-1 pb-2 text-sm text-faint">{empty}</p>}
    </section>
  );
}

function AdCard({ ad, onOpen, children }: { ad: StudioAd; onOpen: () => void; children: React.ReactNode }) {
  return (
    <article className="overflow-hidden rounded-xl border border-line bg-panel2">
      <button className="group relative block w-full" onClick={onOpen} aria-label={`Ver o anúncio de ${ad.product}, ${angleOf(ad)}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/assets/${ad.assetId}`} alt="" loading="lazy" className="w-full object-cover" style={{ aspectRatio: ratio(ad.format) }} />
        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md on-dark bg-black/70 px-2 py-1 text-xs text-white">
          <Eye size={13} /> Prévia
        </span>
      </button>
      <div className="p-3">
        <p className="truncate text-sm text-zinc-100">{ad.headline || ad.product}</p>
        <p className="mt-0.5 truncate text-xs text-muted">
          {angleOf(ad)} · {ad.format}
        </p>
        <div className="mt-3 flex gap-2">{children}</div>
      </div>
    </article>
  );
}

function Composer({ pipeline, connected, like, onClearLike, onCreated }: { pipeline: Pipeline; connected: boolean; like: StudioAd | null; onClearLike: () => void; onCreated: () => Promise<void> }) {
  const p = PIPELINES[pipeline];
  const [store, setStore] = useState<{ products: StoreProduct[]; connected: boolean; error?: string } | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [angles, setAngles] = useState<string[]>(p.angles.slice(0, 2).map((a) => a.id));
  const [format, setFormat] = useState<string>(p.formats[0].id);
  const [count, setCount] = useState(4);
  const [headline, setHeadline] = useState("");
  const [notes, setNotes] = useState("");
  const [language, setLanguage] = useState("en");
  /** What the user wrote; null follows the store. */
  const [ownPrice, setOwnPrice] = useState<string | null>(null);
  const storePrice = picked?.store ? priceText(picked.store, language) : "";
  const offer = pipeline === "meta" && angles.includes("offer");
  const shownPrice = ownPrice ?? storePrice;
  const [price, setPrice] = useState<{ key: string; usd?: number | null; error?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const sending = useRef(false);

  useEffect(() => {
    fetch("/api/estudio/products")
      .then((r) => r.json())
      .then(setStore)
      .catch(() => setStore({ products: [], connected: true, error: "Não foi possível carregar os produtos." }));
  }, []);

  // Starting from an ad already made: same product, idea and format.
  useEffect(() => {
    if (!like || !store) return;
    const s = store.products.find((x) => x.title === like.product);
    setPicked(s ? fromStore(s) : { name: like.product, images: [like.assetId] });
    setAngles([like.angle]);
    setFormat(like.format);
    setHeadline(like.headline ?? "");
  }, [like, store]);

  const brief: Brief = useMemo(
    () => ({ pipeline, product: picked?.name ?? "", about: picked?.about, images: picked?.images ?? [], like: like?.assetId, angles, format, language, headline, notes, price: offer ? shownPrice : undefined, count: Math.max(count, angles.length) }),
    [pipeline, picked, like, angles, format, language, headline, notes, offer, shownPrice, count],
  );
  const problem = briefProblem(brief);
  const key = JSON.stringify(brief);

  useEffect(() => {
    if (!connected || problem) return;
    let on = true;
    const t = setTimeout(
      () =>
        post("/api/estudio/estimate", brief)
          .then((j) => on && setPrice({ key, usd: j.usd }))
          .catch((e) => on && setPrice({ key, error: (e as Error).message })),
      700,
    );
    return () => {
      on = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, connected, problem]);
  const now = price?.key === key ? price : null;

  async function create() {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setMessage(null);
    try {
      await post("/api/estudio", brief);
      setMessage({ ok: true, text: `Criando ${plural(brief.count)}. Você pode sair desta página.` });
      onClearLike();
      await onCreated();
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
      sending.current = false;
    }
  }
  const toggle = (id: string) => setAngles((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]));

  return (
    <section className="card mt-4 p-5 md:p-6" aria-label={`Criar anúncios de ${p.label}`}>
      {like && (
        <div className="mb-6 flex items-center gap-3 rounded-lg border border-brand/30 bg-brand/10 p-2 pr-3 text-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/assets/${like.assetId}`} alt="" className="h-12 w-12 rounded-md object-cover" />
          <span className="flex-1 text-zinc-100">Novas versões deste anúncio</span>
          <button className="text-muted hover:text-zinc-100" aria-label="Não usar este anúncio" onClick={onClearLike}>
            <X size={16} />
          </button>
        </div>
      )}
      <div className="grid gap-8 lg:grid-cols-2">
        <div className="space-y-7">
          <Field title="Produto">
            <ProductPicker store={store} picked={picked} onPick={(x) => {
                setPicked(x);
                if (x?.name !== picked?.name) setOwnPrice(null);
              }}
            />
          </Field>
          <Field title="Formato">
            <div className="flex flex-wrap gap-2">
              {p.formats.map((f) => (
                <button key={f.id} aria-pressed={format === f.id} onClick={() => setFormat(f.id)} className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-left ${format === f.id ? "border-brand/60 bg-brand/10" : "border-line hover:border-line2"}`}>
                  <span aria-hidden className="flex h-7 w-7 items-center justify-center">
                    <span className="max-h-full max-w-full rounded-sm border border-current text-muted" style={{ aspectRatio: ratio(f.id), ...(Number(f.id.split(":")[0]) >= Number(f.id.split(":")[1]) ? { width: 26 } : { height: 26 }) }} />
                  </span>
                  <span>
                    <span className="block text-sm text-zinc-100">
                      {f.label} <span className="text-muted">{f.id}</span>
                    </span>
                    <span className="block text-xs text-muted">{f.hint}</span>
                  </span>
                </button>
              ))}
            </div>
          </Field>
        </div>
        <div className="space-y-7">
          <Field title="Ideias" hint="Escolha uma ou mais">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {p.angles.map((a) => (
                <button key={a.id} aria-pressed={angles.includes(a.id)} onClick={() => toggle(a.id)} className={`rounded-lg border px-3 py-2.5 text-left ${angles.includes(a.id) ? "border-brand/60 bg-brand/10" : "border-line hover:border-line2"}`}>
                  <span className="block text-sm text-zinc-100">{a.label}</span>
                  <span className="mt-0.5 block text-xs text-muted">{a.hint}</span>
                </button>
              ))}
            </div>
          </Field>
          <div className={`grid gap-4 ${pipeline === "meta" ? "sm:grid-cols-[1fr_auto]" : ""}`}>
            <label className="block">
              <span className="mb-1.5 block text-sm text-zinc-200">
                {pipeline === "native" ? "Headline" : "Título na imagem"} <span className="text-faint">(opcional)</span>
              </span>
              <input className="input" value={headline} maxLength={150} onChange={(e) => setHeadline(e.target.value)} />
              {pipeline === "native" && headline.length > 75 && <span className="mt-1 block text-xs text-warn">{headline.length} caracteres. O recomendado é até 75.</span>}
            </label>
            {pipeline === "meta" && (
              <label className="block">
                <span className="mb-1.5 block text-sm text-zinc-200">Idioma</span>
                <select className="input" value={language} onChange={(e) => setLanguage(e.target.value)}>
                  {LANGUAGES.map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {offer && (
            <label className="block">
              <span className="mb-1.5 block text-sm text-zinc-200">Preço na oferta</span>
              <input className="input" value={shownPrice} maxLength={40} onChange={(e) => setOwnPrice(e.target.value)} placeholder="Sem preço no anúncio" />
              {picked && (
                <span className="mt-1 flex justify-between gap-3 text-xs text-faint">
                  {ownPrice === null || ownPrice === storePrice ? (storePrice ? "Preço da Shopify" : "Este produto veio sem preço") : storePrice ? `Na Shopify: ${storePrice}` : ""}
                  {storePrice && ownPrice !== null && ownPrice !== storePrice && (
                    <button type="button" className="text-brand hover:underline" onClick={() => setOwnPrice(null)}>
                      Usar o da Shopify
                    </button>
                  )}
                </span>
              )}
            </label>
          )}
          <label className="block">
            <span className="mb-1.5 block text-sm text-zinc-200">
              Instruções <span className="text-faint">(opcional)</span>
            </span>
            <textarea className="input min-h-[64px]" rows={2} value={notes} maxLength={600} onChange={(e) => setNotes(e.target.value)} placeholder="Ex.: mulher de 60 anos na cozinha, luz da manhã" />
          </label>
        </div>
      </div>

      <div className="mt-7 flex flex-col gap-4 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="text-sm text-zinc-200">Quantidade</span>
          <span className="flex items-center rounded-lg border border-line">
            <button className="p-2 text-muted hover:text-zinc-100 disabled:opacity-30" aria-label="Menos" disabled={brief.count <= Math.max(1, angles.length)} onClick={() => setCount(brief.count - 1)}>
              <Minus size={15} />
            </button>
            <span className="w-7 text-center text-sm tabular-nums text-zinc-100" aria-live="polite">
              {brief.count}
            </span>
            <button className="p-2 text-muted hover:text-zinc-100 disabled:opacity-30" aria-label="Mais" disabled={brief.count >= MAX_ADS} onClick={() => setCount(brief.count + 1)}>
              <Plus size={15} />
            </button>
          </span>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <span className={`text-sm ${now?.error ? "text-bad" : "text-muted"}`} aria-live="polite">
            {!connected ? "Conecte a Higgsfield para criar" : problem || (now ? (now.error ?? (now.usd == null ? "Preço indisponível agora" : `Custo estimado: ${money(now.usd, "USD", 2)}`)) : "Calculando o custo…")}
          </span>
          <button className="btn-primary px-5 py-2.5" disabled={!connected || !!problem || busy || !now || !!now.error} onClick={create}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} Criar {plural(brief.count)}
          </button>
        </div>
      </div>
      {message && (
        <p role={message.ok ? "status" : "alert"} className={`mt-4 text-sm sm:text-right ${message.ok ? "text-accent" : "text-bad"}`}>
          {message.text}
        </p>
      )}
    </section>
  );
}

function Field({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={title}>
      <p className="mb-2.5 text-sm text-zinc-200">
        {title} {hint && <span className="text-faint">· {hint}</span>}
      </p>
      {children}
    </div>
  );
}

function ProductPicker({ store, picked, onPick }: { store: { products: StoreProduct[]; connected: boolean; error?: string } | null; picked: Picked | null; onPick: (p: Picked | null) => void }) {
  const [name, setName] = useState("");
  const [photo, setPhoto] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function read(f?: File) {
    if (!f) return;
    setBusy(true);
    setError("");
    try {
      const { id } = await post("/api/estudio/upload", { imageData: await shrink(f) });
      setPhoto(id);
      onPick({ name, images: [id] });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const own = !!photo && picked?.images[0] === photo;

  return (
    <div>
      <div className="grid max-h-[272px] grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4">
        <label className={`flex aspect-square cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden rounded-lg border border-dashed text-center text-xs text-muted focus-within:border-brand hover:border-brand/60 ${own ? "border-brand" : "border-line"}`}>
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy} onChange={(e) => read(e.target.files?.[0])} />
          {busy ? (
            <Loader2 size={18} className="animate-spin" />
          ) : photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={srcOf(photo)} alt="Trocar a foto enviada" className="h-full w-full object-cover" />
          ) : (
            <>
              <ImagePlus size={18} /> Enviar foto
            </>
          )}
        </label>
        {!store && Array.from({ length: 3 }, (_, i) => <div key={i} className="aspect-square rounded-lg bg-panel2 motion-safe:animate-pulse" />)}
        {store?.products.map((s) => {
          const on = !own && picked?.name === s.title;
          return (
            <button key={s.id} aria-pressed={on} title={s.title} onClick={() => onPick(fromStore(s))} className={`overflow-hidden rounded-lg border text-left ${on ? "border-brand ring-1 ring-brand" : "border-line hover:border-line2"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={small(s.images[0])} alt="" loading="lazy" className="aspect-[4/3] w-full bg-white object-contain" />
              <span className="block truncate px-2 pt-1.5 text-xs text-zinc-200">{s.title}</span>
              <span className="block truncate px-2 pb-1.5 text-xs text-muted">{priceText(s, "pt")}</span>
            </button>
          );
        })}
      </div>
      {photo && (
        <label className="mt-3 block">
          <span className="mb-1.5 block text-xs text-muted">Nome do produto da foto</span>
          <input
            className="input"
            value={name}
            maxLength={100}
            onChange={(e) => {
              setName(e.target.value);
              onPick({ name: e.target.value, images: [photo] });
            }}
          />
        </label>
      )}
      {(error || store?.error) && <p className="mt-2 text-xs text-bad">{error || store?.error}</p>}
      {store && !store.connected && (
        <p className="mt-2 text-xs text-muted">
          <Link className="text-brand hover:underline" href="/shopify">
            Conecte a Shopify
          </Link>{" "}
          para escolher da loja.
        </p>
      )}
    </div>
  );
}

/** At most 1600 px and JPEG, so the upload is quick. */
function shrink(f: File): Promise<string> {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      const x = c.getContext("2d")!;
      x.fillStyle = "#fff";
      x.fillRect(0, 0, c.width, c.height);
      x.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c.toDataURL("image/jpeg", 0.9));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      no(new Error("Não foi possível ler a foto. Use JPG, PNG ou WebP."));
    };
    img.src = url;
  });
}

function Connect({ previous, onDone }: { previous?: string; onDone: () => Promise<void> }) {
  const [keyId, setKeyId] = useState("");
  const [keySecret, setKeySecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(previous ?? "");
  return (
    <form
      className="card card-pad mt-6"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMessage("");
        try {
          const j = await post("/api/integrations", { provider: "higgsfield", credentials: { keyId, keySecret } });
          if (!j.result?.ok) setMessage(j.result?.message ?? "A Higgsfield não aceitou a chave.");
          await onDone();
        } catch (err) {
          setMessage((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <p className="font-medium text-zinc-100">Conectar a Higgsfield</p>
      <p className="mt-1 text-sm text-muted">
        Crie uma chave em{" "}
        <a className="text-brand hover:underline" href="https://console.higgsfield.ai" target="_blank" rel="noreferrer">
          console.higgsfield.ai
        </a>{" "}
        e cole as duas partes aqui. A API cobra do saldo dessa conta, por anúncio criado.
      </p>
      <div className="mt-4 grid items-end gap-3 md:grid-cols-[1fr_1fr_auto]">
        <label className="block">
          <span className="mb-1.5 block text-xs text-zinc-300">Key ID</span>
          <input className="input" type="password" required value={keyId} onChange={(e) => setKeyId(e.target.value)} autoComplete="off" spellCheck={false} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs text-zinc-300">Key secret</span>
          <input className="input" type="password" required value={keySecret} onChange={(e) => setKeySecret(e.target.value)} autoComplete="off" spellCheck={false} />
        </label>
        <button className="btn-primary" disabled={busy}>
          {busy && <Loader2 size={15} className="animate-spin" />} Conectar
        </button>
      </div>
      {message && (
        <p role="alert" className="mt-3 text-sm text-bad">
          {message}
        </p>
      )}
    </form>
  );
}
