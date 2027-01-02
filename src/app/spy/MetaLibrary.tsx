"use client";
import { ExternalLink, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ConnectKey } from "@/components/ConnectKey";
import { Disconnect } from "@/components/SyncFlow";
import { compact, int } from "@/components/format";
import { COUNTRIES, adUrl, libraryUrl, type LibAd } from "@/lib/metalibShared";

type Conn = { ok: boolean; message: string } | null;
type Ask = { q: string; country: string; active: boolean };
const PLACE: Record<string, string> = { facebook: "Facebook", instagram: "Instagram", messenger: "Messenger", audience_network: "Audience Network", threads: "Threads", whatsapp: "WhatsApp" };
const date = (iso: string) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "—");

/** Ads of the Meta Ad Library: searched here for the EU and the UK, on Meta's own site for the rest of the world. */
export function MetaLibrary() {
  const [conn, setConn] = useState<Conn | undefined>(undefined);
  const [ask, setAsk] = useState<Ask>({ q: "", country: "DE", active: true });
  const [done, setDone] = useState<Ask | null>(null);
  const [ads, setAds] = useState<LibAd[]>([]);
  const [after, setAfter] = useState<string | undefined>();
  const [sort, setSort] = useState<"days" | "recent" | "reach">("days");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [manage, setManage] = useState(false);

  const load = useCallback(async () => {
    const j = await fetch("/api/metalib")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .catch(() => null);
    if (j) setConn(j.connection);
    else setError("Não foi possível carregar a conexão. Recarregue a página.");
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const connected = !!conn?.ok;
  const inApi = COUNTRIES.find((c) => c.id === ask.country)?.api;

  async function search(what: Ask, cursor?: string) {
    setBusy(true);
    setError("");
    const qs = new URLSearchParams({ q: what.q.trim(), country: what.country, active: what.active ? "1" : "0", ...(cursor ? { after: cursor } : {}) });
    const j = await fetch(`/api/metalib?${qs}`)
      .then((r) => r.json())
      .catch(() => ({ error: "Sem conexão." }));
    setBusy(false);
    if (j.error) return setError(j.error);
    setAds((old) => (cursor ? [...old, ...(j.ads as LibAd[]).filter((a) => !old.some((o) => o.id === a.id))] : j.ads));
    setAfter(j.after);
    setDone(what);
  }

  const list = [...ads].sort((a, b) => (sort === "recent" ? b.start.localeCompare(a.start) : sort === "reach" ? (b.reach ?? 0) - (a.reach ?? 0) : b.days - a.days));
  const api = connected && inApi;

  return (
    <div>
      <p className="text-sm text-muted">Anúncios de concorrentes no Facebook e Instagram. Os que rodam há mais tempo costumam ser os que dão lucro.</p>

      <form
        className="card card-pad mt-4 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (api) search(ask);
          else window.open(libraryUrl(ask.q.trim(), ask.country, ask.active), "_blank", "noopener");
        }}
      >
        <label className="min-w-[200px] flex-1">
          <span className="mb-1.5 block text-xs text-zinc-300">Produto, marca ou promessa</span>
          <input className="input" required maxLength={100} placeholder="hearing aid" value={ask.q} onChange={(e) => setAsk({ ...ask, q: e.target.value })} />
        </label>
        <label>
          <span className="mb-1.5 block text-xs text-zinc-300">País</span>
          <select className="input w-auto" value={ask.country} onChange={(e) => setAsk({ ...ask, country: e.target.value })}>
            <optgroup label="Resultado aqui no CRM">
              {COUNTRIES.filter((c) => c.api).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Abre no site da Meta">
              {COUNTRIES.filter((c) => !c.api).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <label className="flex h-10 items-center gap-2 text-sm text-muted">
          <input type="checkbox" checked={ask.active} onChange={(e) => setAsk({ ...ask, active: e.target.checked })} /> Só ativos
        </label>
        <button className="btn-primary" disabled={busy}>
          {api ? <Search size={16} aria-hidden /> : <ExternalLink size={16} aria-hidden />}
          {busy ? "Buscando…" : api ? "Buscar anúncios" : "Abrir na Meta"}
        </button>
        {!inApi && <p className="w-full text-xs text-faint">Para este país a Meta não envia anúncios comerciais ao CRM. A busca abre pronta no site dela.</p>}
      </form>

      {error && (
        <p role="alert" className="mt-4 rounded-xl border border-bad/30 bg-bad/5 px-4 py-3 text-sm text-bad">
          {error}
        </p>
      )}

      {conn !== undefined && !connected && (
        <section className="card card-pad mt-4 grid gap-8 lg:grid-cols-2">
          <div>
            <h2 className="font-medium">Ver os resultados aqui no CRM</h2>
            <ol className="mt-4 space-y-3 text-sm text-muted">
              <li>
                1. Confirme sua identidade em <Out href="https://www.facebook.com/ID">facebook.com/ID</Out>. A Meta pode levar alguns dias.
              </li>
              <li>
                2. Crie um app em <Out href="https://developers.facebook.com/apps">Meta for Developers</Out>.
              </li>
              <li>
                3. Gere um token no <Out href="https://developers.facebook.com/tools/explorer">Graph API Explorer</Out> com esse app e cole aqui.
              </li>
            </ol>
            <p className="mt-4 text-sm text-muted">Sem conectar, a busca já funciona abrindo o site da Meta.</p>
          </div>
          <ConnectKey provider="metalib" name="Biblioteca" field="accessToken" label="Token de acesso" failure={conn && !conn.ok ? conn.message : ""} onSaved={load} />
        </section>
      )}

      {done && (
        <>
          <div className="mb-4 mt-8 flex flex-wrap items-center gap-3">
            <h2 className="mr-auto text-lg font-medium tracking-tight">
              {ads.length ? `${int(ads.length)}${after ? "+" : ""} anúncios para “${done.q.trim()}”` : `Nenhum anúncio para “${done.q.trim()}”`}
            </h2>
            <a className="inline-flex items-center gap-1 text-sm text-brand hover:underline" href={libraryUrl(done.q.trim(), done.country, done.active)} target="_blank" rel="noreferrer">
              Ver no site da Meta <ExternalLink size={13} aria-hidden />
            </a>
            {ads.length > 0 && (
              <select aria-label="Ordem" className="input w-auto py-1 text-xs" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
                <option value="days">Mais tempo rodando</option>
                <option value="recent">Mais novos</option>
                <option value="reach">Maior alcance</option>
              </select>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((a) => (
              <article key={a.id} className="card card-pad flex flex-col">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="min-w-0 truncate font-medium" title={a.page}>
                    {a.page}
                  </h3>
                  <span className={`pill whitespace-nowrap ${a.days >= 30 ? "pill-good" : "pill-flat"}`}>
                    {int(a.days)} {a.days === 1 ? "dia" : "dias"}
                  </span>
                </div>
                {a.title && <p className="mt-3 text-sm">{a.title}</p>}
                <p className="mt-2 line-clamp-5 whitespace-pre-line text-sm text-muted">{a.text || "Anúncio sem texto."}</p>
                <div className="mt-auto pt-4 text-xs text-faint">
                  Desde {date(a.start)}
                  {a.platforms.length > 0 && ` · ${a.platforms.map((p) => PLACE[p] ?? p).join(", ")}`}
                  {a.reach !== undefined && ` · ${compact(a.reach)} pessoas alcançadas na UE`}
                </div>
                <a className="btn-ghost mt-3 py-1.5 text-xs" href={adUrl(a.id)} target="_blank" rel="noreferrer">
                  Ver imagem ou vídeo na Meta <ExternalLink size={13} aria-hidden />
                </a>
              </article>
            ))}
          </div>
          {after && (
            <button className="btn-ghost mt-4" disabled={busy} onClick={() => search(done, after)}>
              {busy ? "Buscando…" : "Carregar mais"}
            </button>
          )}
        </>
      )}

      {connected && (
        <>
          <h2 className="h-section">Conexão</h2>
          {manage ? (
            <div className="card card-pad max-w-xl">
              <ConnectKey
                provider="metalib"
                name="Biblioteca"
                field="accessToken"
                label="Novo token"
                onSaved={(ok) => {
                  if (ok) setManage(false);
                  load();
                }}
                onCancel={() => setManage(false)}
              />
            </div>
          ) : (
            <div className="card card-pad flex flex-wrap items-center gap-3">
              <div className="mr-auto text-sm">{conn?.message}</div>
              <button className="btn-ghost" onClick={() => setManage(true)}>
                Trocar token
              </button>
              <Disconnect
                onConfirm={async () => {
                  const r = await fetch("/api/integrations?id=metalib", { method: "DELETE" });
                  if (!r.ok) return setError("Não foi possível desconectar. Tente de novo.");
                  setDone(null);
                  setAds([]);
                  load();
                }}
                disabled={busy}
                consequence="As buscas voltam a abrir no site da Meta."
                label="Desconectar Biblioteca"
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Out({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">
      {children} <ExternalLink size={13} aria-hidden />
    </a>
  );
}
