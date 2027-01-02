"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AftersellData } from "@/app/api/aftersell/route";
import { Chips, DayBars, MirrorHeader, Notice } from "@/components/Mirror";
import { Disconnect, SyncFlow, post, when } from "@/components/SyncFlow";
import { int, money, pct } from "@/components/format";
import { DataView } from "./DataView";

const PERIODS = [
  [7, "7 dias"],
  [30, "30 dias"],
  [60, "60 dias"],
] as const;
const LOGIN = "/api/mcp/login?id=aftersell";

export default function AftersellPage() {
  const [d, setD] = useState<AftersellData | null>(null);
  const [days, setDays] = useState<7 | 30 | 60>(30);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const seq = useRef(0);

  // Answer of the sign-in, once.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (!q.get("status")) return;
    if (q.get("status") === "ok") setNotice("AfterSell conectado. Lendo os funis.");
    else setError(q.get("detail") || "Não foi possível entrar no AfterSell. Tente de novo.");
    window.history.replaceState(null, "", "/aftersell");
  }, []);

  const load = useCallback(async () => {
    const n = ++seq.current;
    try {
      const r = await fetch(`/api/aftersell?days=${days}`);
      if (!r.ok) throw new Error();
      const j = await r.json();
      if (n === seq.current) setD(j);
    } catch {
      if (n === seq.current) setError("Não foi possível carregar os dados. Recarregue a página.");
    }
  }, [days]);
  useEffect(() => {
    load();
  }, [load]);
  const busy = !!d?.syncing;
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [busy, load]);

  const sync = async () => {
    setError("");
    setNotice("");
    await post("/api/aftersell", {}).catch((e: Error) => setError(e.message));
    await load();
  };
  const disconnect = async () => {
    const r = await fetch("/api/integrations?id=aftersell", { method: "DELETE" });
    if (!r.ok) return setError("Não foi possível desconectar. Tente de novo.");
    setNotice("AfterSell desconectado. As vendas continuam vindo da Shopify.");
    load();
  };

  const connected = !!d?.connection?.ok;
  const s = d?.sales;

  return (
    <div>
      <MirrorHeader logo="aftersell" title="AfterSell" sub="Quanto as ofertas depois da compra somam aos pedidos." busy={busy} onSync={connected ? sync : undefined} />
      <Notice problem={error || (connected && !busy && d?.error) || ""} notice={notice} />
      {!d ? (
        !error && <div className="card mt-6 h-52 animate-pulse" />
      ) : (
        <>
          <div className="mt-6">
            <Chips label="Período" options={PERIODS} value={days} onChange={setDays} />
          </div>
          <SyncFlow
            logo={d.shopify ? "shopify" : "aftersell"}
            title={d.shopify ? "Vendas pela Shopify" : "AfterSell"}
            noun="aceites"
            count={s?.accepted ?? 0}
            connected={d.shopify || connected}
            failed={!!d.salesError}
            progress={null}
            facts={[
              { label: "Somado aos pedidos", value: s ? money(s.added, s.currency, 2) : "—", hint: "Antes de reembolsos" },
              { label: "Pedidos com aceite", value: s ? int(s.accepted) : "—", hint: s ? `De ${int(s.orders)} pedidos no período` : "Vem da Shopify" },
              { label: "Parte dos pedidos", value: s?.orders ? pct((s.accepted / s.orders) * 100) : "—", hint: "Pedidos em que aceitaram uma oferta" },
              { label: "Valor por aceite", value: s?.accepted ? money(s.added / s.accepted, s.currency, 2) : "—", hint: "Média somada por pedido" },
            ]}
          />
          {d.salesError && <p className="card card-pad mt-4 text-sm text-warn">{d.salesError}</p>}
          {!d.shopify && (
            <p className="card card-pad mt-4 text-sm text-muted">
              Para ver as vendas das ofertas, conecte a loja em{" "}
              <Link href="/shopify" className="text-brand hover:underline">
                Shopify
              </Link>
              . O AfterSell marca lá cada pedido em que o cliente aceitou uma oferta.
            </p>
          )}
          {s && (
            <>
              <DayBars title="Somado por dia" sub="No fuso da loja" rows={s.days} field="added" name="Somado" color="var(--c-revenue)" tip={(r) => `${money(r.added, s.currency, 2)} em ${int(r.accepted)} ${r.accepted === 1 ? "pedido" : "pedidos"}`} />
              <Recent s={s} />
            </>
          )}

          <h2 className="h-section">Funis no AfterSell</h2>
          {connected ? (
            <>
              {d.funnelsError ? <p className="card card-pad text-sm text-warn">{d.funnelsError}</p> : d.funnels !== undefined ? <DataView data={d.funnels} /> : <p className="card card-pad text-sm text-muted">{busy ? "Lendo os funis…" : "Nenhum funil lido ainda."}</p>}
              <Reports reports={d.reports} />
              <div className="card card-pad mt-4 flex flex-wrap items-center gap-3">
                <div className="mr-auto text-sm">
                  {d.connection?.message}
                  <div className="text-xs text-faint">Última leitura: {when(d.syncedAt)}. Automática a cada 2 horas.</div>
                </div>
                <a className="btn-ghost" href={LOGIN}>
                  Entrar de novo
                </a>
                <Disconnect onConfirm={disconnect} disabled={busy} consequence="O CRM para de ler os funis." label="Desconectar AfterSell" />
              </div>
            </>
          ) : (
            <section className="card card-pad">
              <h3 className="font-medium">Entrar com o AfterSell</h3>
              <p className="mt-1 text-sm text-muted">Traz a lista de funis e os relatórios que a sua conta liberar. As vendas acima não dependem disto.</p>
              <ol className="mt-4 max-w-2xl space-y-3 text-sm text-muted">
                <li>
                  1. Na Shopify, abra o app AfterSell e a página <b className="font-medium text-zinc-200">Connect</b> do MCP. Copie o código, que vale 6 horas.
                </li>
                <li>
                  2. Clique em <b className="font-medium text-zinc-200">Entrar no AfterSell</b> e cole o código na tela deles.
                </li>
                <li>3. Digite o número que aparecer dentro do app e aprove só leitura.</li>
              </ol>
              {d.connection && !d.connection.ok && (
                <p role="alert" className="mt-4 text-sm text-bad">
                  {d.connection.message}
                </p>
              )}
              <a className="btn-primary mt-5 inline-flex" href={LOGIN}>
                Entrar no AfterSell
              </a>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Recent({ s }: { s: NonNullable<AftersellData["sales"]> }) {
  const [all, setAll] = useState(false);
  const list = all ? s.recent : s.recent.slice(0, 10);
  return (
    <section>
      <h2 className="mb-4 mt-10 text-lg font-medium tracking-tight">Últimos aceites</h2>
      <div className="card overflow-x-auto">
        <table className="tbl w-full min-w-[560px]">
          <thead>
            <tr>
              <th>Pedido</th>
              <th>Data</th>
              <th className="text-right">Primeira compra</th>
              <th className="text-right">Somado</th>
              <th className="text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {list.map((o) => (
              <tr key={o.name}>
                <td>{o.name}</td>
                <td className="whitespace-nowrap text-muted">{when(o.createdAt, s.timeZone)}</td>
                <td className="text-right text-muted">{money(o.first, s.currency, 2)}</td>
                <td className="text-right">{money(o.added, s.currency, 2)}</td>
                <td className="text-right">{money(o.total, s.currency, 2)}</td>
              </tr>
            ))}
            {!s.recent.length && (
              <tr>
                <td colSpan={5} className="py-10 text-center text-muted">
                  Nenhum pedido com oferta aceita no período.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {!all && s.recent.length > list.length && (
        <button className="btn-ghost mt-3" onClick={() => setAll(true)}>
          Mostrar mais ({int(s.recent.length - list.length)})
        </button>
      )}
      {all && s.accepted > s.recent.length && <p className="mt-3 text-xs text-faint">Mostrando os {int(s.recent.length)} mais recentes. Os totais contam todos.</p>}
    </section>
  );
}

function Reports({ reports }: { reports: AftersellData["reports"] }) {
  const list = reports.filter((r) => r.name !== "list_funnels");
  const [open, setOpen] = useState("");
  const [data, setData] = useState<unknown>();
  const [error, setError] = useState("");
  const seq = useRef(0);
  if (!list.length) return null;
  const ask = async (name: string) => {
    const n = ++seq.current;
    setOpen(name);
    setData(undefined);
    setError("");
    try {
      const j = await post("/api/aftersell/tool", { name });
      if (n === seq.current) setData(j.data);
    } catch (e) {
      if (n === seq.current) setError((e as Error).message);
    }
  };
  return (
    <section className="mt-6">
      <h3 className="font-medium">Relatórios da sua conta</h3>
      <p className="text-sm text-muted">Lidos na hora, direto do AfterSell.</p>
      <div className="mt-3 flex flex-wrap gap-1">
        {list.map((r) => (
          <button key={r.name} title={r.description} className={`chip border border-line ${open === r.name ? "chip-on" : ""}`} aria-pressed={open === r.name} onClick={() => ask(r.name)}>
            {r.title}
          </button>
        ))}
      </div>
      {open && <div className="mt-3">{error ? <p className="card card-pad text-sm text-bad">{error}</p> : data === undefined ? <div className="card h-24 animate-pulse" /> : <DataView data={data} />}</div>}
    </section>
  );
}
