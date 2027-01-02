"use client";
import { ExternalLink } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { RedtrackData } from "@/app/api/redtrack/route";
import { ConnectKey } from "@/components/ConnectKey";
import { Chips, DayBars, MirrorHeader, Notice } from "@/components/Mirror";
import { PlatformLogo } from "@/components/PlatformLogo";
import { Disconnect, SyncFlow, day } from "@/components/SyncFlow";
import { int, money, pct } from "@/components/format";
import type { RtRow } from "@/lib/connectors/redtrack";

const PRESETS = [
  ["today", "Hoje"],
  ["yesterday", "Ontem"],
  ["7d", "7 dias"],
  ["30d", "30 dias"],
  ["month", "Este mês"],
] as const;
const GROUPS = [
  ["campaign", "Campanhas"],
  ["source", "Fontes"],
  ["landing", "Landings"],
  ["offer", "Ofertas"],
  ["country", "Países"],
  ["device", "Aparelhos"],
] as const;
type Preset = (typeof PRESETS)[number][0];
type Group = (typeof GROUPS)[number][0];
type Sort = "cost" | "revenue" | "profit" | "clicks" | "conversions";
const COLS: [Sort, string][] = [
  ["clicks", "Cliques"],
  ["conversions", "Compras"],
  ["cost", "Custo"],
  ["revenue", "Receita"],
  ["profit", "Resultado"],
];
const value = (r: RtRow, k: Sort) => (k === "profit" ? r.revenue - r.cost : r[k]);
const SAVED = "nt:redtrack:source";
const roas = (revenue: number, cost: number) => (cost ? (revenue / cost).toFixed(2) : "—");

export default function RedtrackPage() {
  const [d, setD] = useState<RedtrackData | null>(null);
  const [preset, setPreset] = useState<Preset>("7d");
  const [group, setGroup] = useState<Group>("campaign");
  const [source, setSource] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    let s = "";
    try {
      s = localStorage.getItem(SAVED) ?? "";
    } catch {}
    setSource(s);
  }, []);
  const pick = (s: string) => {
    setSource(s);
    try {
      localStorage.setItem(SAVED, s);
    } catch {}
  };

  const load = useCallback(async (refresh = false) => {
    if (source === null) return;
    const n = ++seq.current;
    setLoading(true);
    setError("");
    try {
      const r = await fetch(`/api/redtrack?preset=${preset}&group=${group}&source=${encodeURIComponent(source)}${refresh ? "&refresh=1" : ""}`);
      if (!r.ok) throw new Error();
      const j = await r.json();
      if (n === seq.current) setD(j);
    } catch {
      if (n === seq.current) setError("Não foi possível carregar os dados. Recarregue a página.");
    } finally {
      if (n === seq.current) setLoading(false);
    }
  }, [preset, group, source]);
  useEffect(() => {
    load();
  }, [load]);

  const saved = (ok: boolean) => {
    if (ok) setEditing(false);
    load();
  };
  const disconnect = async () => {
    const r = await fetch(`/api/integrations?id=${d?.connection?.id}`, { method: "DELETE" });
    if (!r.ok) return setError("Não foi possível desconectar. Tente de novo.");
    setNotice("RedTrack desconectado.");
    load();
  };

  const connected = !!d?.connection?.ok;
  const cur = d?.currency ?? "USD";
  const sum = (k: "revenue" | "cost" | "clicks" | "conversions") => d?.days.reduce((a, x) => a + x[k], 0) ?? 0;
  const has = connected && !d?.error;

  return (
    <div>
      <MirrorHeader logo="redtrack" title="RedTrack" sub="O relatório do tracker, sem sair do CRM." busy={loading} onSync={connected ? () => load(true) : undefined} />
      <Notice problem={error || d?.error || ""} notice={notice} />
      {!d ? (
        !error && <div className="card mt-6 h-52 animate-pulse" />
      ) : (
        <>
          {connected && (
            <div className="mt-6 space-y-3">
              {d.sources.length > 0 && (
                <div className="flex flex-wrap gap-1" role="group" aria-label="Fonte de tráfego">
                  {[{ key: "", name: "Todas as fontes" }, ...d.sources].map((s) => (
                    <button key={s.key} className={`chip inline-flex items-center gap-2 ${s.key === d.source ? "chip-on" : ""}`} aria-pressed={s.key === d.source} disabled={loading} onClick={() => pick(s.key)}>
                      {s.key && <PlatformLogo id={s.key} size={18} />}
                      {s.name}
                    </button>
                  ))}
                </div>
              )}
              <Chips label="Período" options={PRESETS} value={preset} onChange={setPreset} />
            </div>
          )}
          <SyncFlow
            logo="redtrack"
            title="RedTrack"
            noun="cliques"
            count={sum("clicks")}
            connected={connected}
            failed={!!d.error}
            progress={null}
            facts={[
              { label: "Receita", value: has ? money(sum("revenue"), cur) : "—", hint: `${day(d.range.from)} a ${day(d.range.to)}` },
              { label: "Custo", value: has ? money(sum("cost"), cur) : "—", hint: d.source ? `Só ${d.sources.find((s) => s.key === d.source)?.name}` : "O que o RedTrack recebeu das fontes" },
              { label: "ROAS", value: has ? roas(sum("revenue"), sum("cost")) : "—", hint: "Receita dividida pelo custo" },
              { label: "Compras", value: has ? int(sum("conversions")) : "—", hint: "Contadas pelo RedTrack" },
            ]}
          />
          {!connected ? (
            <section className="card card-pad mt-4 grid gap-8 lg:grid-cols-2">
              <div>
                <h2 className="font-medium">Conectar em 1 minuto</h2>
                <ol className="mt-4 space-y-3 text-sm text-muted">
                  <li>
                    1. No{" "}
                    <a href="https://app.redtrack.io" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">
                      RedTrack <ExternalLink size={13} aria-hidden />
                    </a>
                    , abra <b className="font-medium text-zinc-200">Tools → Integrations → API</b>.
                  </li>
                  <li>
                    2. Copie a <b className="font-medium text-zinc-200">API key</b> e cole aqui. O plano precisa incluir o acesso à API.
                  </li>
                </ol>
                <p className="mt-4 text-sm text-muted">O CRM só lê relatórios. Se o RedTrack já estiver em Integrações, ele aparece aqui sozinho.</p>
              </div>
              <ConnectKey provider="redtrack" name="RedTrack" field="apiKey" label="API key" failure={d.connection && !d.connection.ok ? d.connection.message : ""} onSaved={saved} />
            </section>
          ) : (
            <>
              {!!d.problems?.length && (
                <section className="card card-pad mt-4">
                  <h2 className="text-base font-medium">Avisos do RedTrack</h2>
                  <ul className="mt-3 space-y-3 text-sm">
                    {d.problems.map((p, i) => (
                      <li key={i} className="flex flex-wrap items-baseline gap-2">
                        <span className={`pill ${p.critical ? "pill-bad" : "pill-flat"}`}>{p.critical ? "Grave" : "Atenção"}</span>
                        <span className="font-medium">{p.what}</span>
                        <span className="text-muted">{p.description}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {has && d.days.length > 1 && <DayBars title="Receita por dia" sub="Passe o mouse para ver custo e ROAS" rows={d.days} field="revenue" name="Receita" color="var(--c-revenue)" tip={(r) => `${money(r.revenue, cur)} · custo ${money(r.cost, cur)} · ROAS ${roas(r.revenue, r.cost)}`} />}
              {has && (
                <section className="mt-10">
                  <div className="mb-4">
                    <Chips label="Dividir por" options={GROUPS} value={group} onChange={setGroup} />
                  </div>
                  <Breakdown rows={d.rows} cur={cur} loading={loading} first={GROUPS.find((g) => g[0] === group)![1]} />
                  {d.cut && <p className="mt-3 text-xs text-warn">O RedTrack envia no máximo 1.000 linhas. Use um período menor para ver todas.</p>}
                </section>
              )}
              <h2 className="h-section">Conexão</h2>
              {editing ? (
                <div className="card card-pad max-w-xl">
                  <ConnectKey provider="redtrack" name="RedTrack" field="apiKey" label="Nova API key" onSaved={saved} onCancel={() => setEditing(false)} />
                </div>
              ) : (
                <div className="card card-pad flex flex-wrap items-center gap-3">
                  <div className="mr-auto text-sm">{d.connection?.message}</div>
                  <button className="btn-ghost" onClick={() => setEditing(true)}>
                    Trocar chave
                  </button>
                  <Disconnect onConfirm={disconnect} disabled={loading} consequence="Tráfego e Visão geral também perdem o RedTrack." label="Desconectar RedTrack" />
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

const PAGE = 50;
function Breakdown({ rows, cur, loading, first }: { rows: RtRow[]; cur: string; loading: boolean; first: string }) {
  const [sort, setSort] = useState<Sort>("cost");
  const [find, setFind] = useState("");
  const [shown, setShown] = useState(PAGE);
  const list = rows.filter((r) => r.name.toLowerCase().includes(find.trim().toLowerCase())).sort((a, b) => value(b, sort) - value(a, sort));
  return (
    <>
      <input className="input mb-3 max-w-xs" type="search" placeholder="Buscar pelo nome" aria-label="Buscar pelo nome" value={find} onChange={(e) => setFind(e.target.value)} />
      <div className={`card overflow-x-auto ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
        <table className="tbl w-full min-w-[960px]">
          <thead>
            <tr>
              <th>{first}</th>
              {COLS.map(([k, text]) => (
                <th key={k} className="text-right" aria-sort={sort === k ? "descending" : undefined}>
                  <button className={sort === k ? "text-zinc-100" : "hover:text-zinc-200"} onClick={() => setSort(k)}>
                    {text}
                    {sort === k && " ↓"}
                  </button>
                </th>
              ))}
              <th className="text-right">ROAS</th>
              <th className="text-right">Custo por compra</th>
              <th className="text-right">Clique na landing</th>
              <th className="text-right">Compra por clique</th>
            </tr>
          </thead>
          <tbody>
            {list.slice(0, shown).map((r) => {
              const profit = r.revenue - r.cost;
              return (
                <tr key={r.id}>
                  <td className="max-w-[300px] truncate" title={r.name}>
                    {r.name}
                  </td>
                  <td className="text-right">{int(r.clicks)}</td>
                  <td className="text-right">{int(r.conversions)}</td>
                  <td className="text-right">{money(r.cost, cur)}</td>
                  <td className="text-right">{money(r.revenue, cur)}</td>
                  <td className={`text-right ${profit < 0 ? "text-bad" : profit > 0 ? "text-accent" : "text-muted"}`}>{money(profit, cur)}</td>
                  <td className="text-right">{roas(r.revenue, r.cost)}</td>
                  <td className="text-right text-muted">{r.conversions ? money(r.cost / r.conversions, cur, 2) : "—"}</td>
                  <td className="text-right text-muted">{r.lpViews ? pct((r.lpClicks / r.lpViews) * 100) : "—"}</td>
                  <td className="text-right text-muted">{r.clicks ? pct((r.conversions / r.clicks) * 100, 2) : "—"}</td>
                </tr>
              );
            })}
            {!list.length && (
              <tr>
                <td colSpan={10} className="py-10 text-center text-muted">
                  {find ? "Nada com esse nome." : "Sem dados no período."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-faint">Resultado é receita menos custo de mídia. Não desconta produto, frete nem taxas.</p>
      {list.length > shown && (
        <button className="btn-ghost mt-3" onClick={() => setShown(shown + PAGE)}>
          Mostrar mais ({int(list.length - shown)})
        </button>
      )}
    </>
  );
}
