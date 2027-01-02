"use client";
import { PlatformLogo } from "@/components/PlatformLogo";
import { ArrowDownRight, ArrowUpRight, CircleDollarSign, Megaphone, Minus, RefreshCw, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Area,
  CartesianGrid,
  AreaChart,
  LineChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { compact, int, money, pct } from "@/components/format";
import type { Metrics } from "@/lib/metrics";

type Payload = Metrics & { previous: Metrics | null };

const PRESETS = [
  ["today", "Hoje"],
  ["yesterday", "Ontem"],
  ["7d", "7 dias"],
  ["14d", "14 dias"],
  ["30d", "30 dias"],
  ["month", "Este mês"],
  ["custom", "Personalizado"],
] as const;

const COMPARE = [
  ["none", "Sem comparação"],
  ["previous", "Período anterior"],
  ["custom", "Outro período"],
] as const;

const fmtDate = (d: string) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}` : "");
const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
};

function loadPrefs() {
  try {
    return JSON.parse(localStorage.getItem("nt_dash") ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

export default function Dashboard() {
  const [preset, setPreset] = useState("14d");
  const [from, setFrom] = useState(daysAgo(13));
  const [to, setTo] = useState(today());
  // Comparison only when asked for.
  const [compare, setCompare] = useState("none");
  const [cfrom, setCfrom] = useState(daysAgo(27));
  const [cto, setCto] = useState(daysAgo(14));
  const [applied, setApplied] = useState(0); // bump to refetch custom ranges
  const [m, setM] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0); // "Atualizar" button
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  // Turning comparison off hides it at once (no waiting for the next response).
  useEffect(() => {
    if (compare === "none") setM((x) => (x && x.previous ? { ...x, previous: null } : x));
  }, [compare]);

  // Remember the viewer's last choice.
  useEffect(() => {
    const p = loadPrefs();
    if (p.preset) setPreset(p.preset);
    if (p.compare) setCompare(p.compare);
    if (p.from) setFrom(p.from);
    if (p.to) setTo(p.to);
    if (p.cfrom) setCfrom(p.cfrom);
    if (p.cto) setCto(p.cto);
  }, []);

  const query = useMemo(() => {
    const q = new URLSearchParams({ preset, compare });
    if (preset === "custom") {
      q.set("from", from);
      q.set("to", to);
    }
    if (compare === "custom") {
      q.set("cfrom", cfrom);
      q.set("cto", cto);
    }
    return q.toString();
    // custom dates only apply when the user clicks "Aplicar"
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, compare, applied]);

  useEffect(() => {
    // Only the latest request may fill the screen (a slow older one — e.g. with comparison — must not win).
    let live = true;
    setLoading(true);
    setError("");
    try {
      localStorage.setItem("nt_dash", JSON.stringify({ preset, compare, from, to, cfrom, cto }));
    } catch {}
    fetch(`/api/metrics?${query}${refresh ? `&refresh=${refresh}` : ""}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Erro ao carregar");
        if (!live) return;
        setM(compare === "none" ? { ...j, previous: null } : j);
        setUpdatedAt(new Date());
      })
      .catch((e: Error) => live && setError(e.message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, refresh]);

  const cur = m?.currency ?? "USD";
  const k = m?.kpis;
  const p = compare === "none" ? undefined : m?.previous?.kpis;
  const spendOk = m?.dataSources.hasSpend ?? true;
  const ordersOk = m?.dataSources.hasOrders ?? true;
  const full = spendOk && ordersOk;
  const noOrders = "Conecte a Shopify";
  const noSpend = "Aguardando custo de tráfego";

  /** % change vs comparison period. */
  const ch = (a?: number, b?: number) => (a === undefined || b === undefined ? undefined : { cur: a, prev: b });

  return (
    <div>
      <header className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm text-muted">
            <span className={`h-2 w-2 rounded-full ring-4 ${loading ? "bg-warn ring-warn/15" : error ? "bg-bad ring-bad/15" : "bg-zinc-100 ring-lift/10"}`} />
            {loading
              ? "Atualizando…"
              : updatedAt
                ? `Atualizado às ${updatedAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
                : "Sem dados"}
          </div>
          <h1 className="page-title">Resultado da operação</h1>
          <p className="mt-1 text-sm text-muted">
            {m ? `${fmtDate(m.range.from)} → ${fmtDate(m.range.to)}` : "Carregando…"}
            {m?.previous && (
              <span className="text-faint">
                {" "}
                · comparando com {fmtDate(m.previous.range.from)} → {fmtDate(m.previous.range.to)}
              </span>
            )}
            {m && (
              <span className="ml-2">
                · pedidos: {m.dataSources.orders ? <Source name={m.dataSources.orders} /> : "—"} · custo:{" "}
                {m.dataSources.spend.length ? m.dataSources.spend.map((s) => <Source key={s} name={s} />) : "—"}
                {m.supplier?.lastUploadAt && (
                  <Link
                    href="/settings"
                    className={`ml-1 hover:text-zinc-200 ${(m.supplier.daysSinceUpload ?? 0) > 3 ? "text-warn" : ""}`}
                    title={`Último envio da Wiio: ${new Date(m.supplier.lastUploadAt).toLocaleString("pt-BR")}. Pedidos depois dessa data usam a média aprendida.`}
                  >
                    · custos Wiio exatos até {m.supplier.coveredTo ? m.supplier.coveredTo.split("-").reverse().slice(0, 2).join("/") : "—"}
                    {(m.supplier.daysSinceUpload ?? 0) > 3 ? ` (envio há ${m.supplier.daysSinceUpload} dias)` : ""}
                  </Link>
                )}
                {!m.supplier?.lastUploadAt && !m.dataSources.demo && (
                  <Link href="/settings" className="ml-1 text-warn hover:text-zinc-200">
                    · envie a planilha da Wiio para custos exatos
                  </Link>
                )}
                {!!m.excluded?.count && (
                  <Link href="/trafego" className="ml-1 hover:text-zinc-200" title="Campanhas marcadas como &quot;Ignorar gasto&quot; na aba Tráfego">
                    · {m.excluded.count} campanha(s) ignorada(s) (−{money(m.excluded.spend, m.currency)})
                  </Link>
                )}
              </span>
            )}
          </p>
        </div>

        <div className="flex shrink-0 flex-col gap-2 xl:items-end">
          <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-panel p-1">
            {PRESETS.map(([id, label]) => (
              <button key={id} onClick={() => setPreset(id)} className={`chip ${preset === id ? "chip-on" : ""}`}>
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {preset === "custom" && (
              <span className="flex items-center gap-1.5">
                <input id="d-from" type="date" className="input w-auto py-1.5" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
                <span className="text-faint">até</span>
                <input id="d-to" type="date" className="input w-auto py-1.5" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
              </span>
            )}
            <select id="d-compare" className="input w-auto py-1.5" value={compare} onChange={(e) => setCompare(e.target.value)}>
              {COMPARE.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
            {compare === "custom" && (
              <span className="flex items-center gap-1.5">
                <input id="c-from" type="date" className="input w-auto py-1.5" value={cfrom} max={cto} onChange={(e) => setCfrom(e.target.value)} />
                <span className="text-faint">até</span>
                <input id="c-to" type="date" className="input w-auto py-1.5" value={cto} min={cfrom} onChange={(e) => setCto(e.target.value)} />
              </span>
            )}
            {(preset === "custom" || compare === "custom") && (
              <button className="btn-primary py-1.5" onClick={() => setApplied((n) => n + 1)}>
                Aplicar
              </button>
            )}
            <button className="btn-ghost py-1.5" disabled={loading} onClick={() => setRefresh(Date.now())}>
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} aria-hidden />
              Atualizar
            </button>
          </div>
        </div>
      </header>

      {error && <div className="mt-5 rounded-lg border border-bad/30 bg-bad/5 px-4 py-2 text-sm text-bad">{error}</div>}

      {m?.dataSources.demo && (
        <Banner tone="warn" action={{ href: "/integrations", label: "Conectar integrações →" }}>
          Modo demonstração — os números abaixo são fictícios até você conectar a Shopify e as fontes de tráfego.
        </Banner>
      )}
      {m && !m.dataSources.demo && !ordersOk && (
        <Banner tone="warn" action={{ href: "/shopify", label: "Conectar Shopify →" }}>
          O custo de tráfego já está chegando. Falta conectar a Shopify para ver receita, ROAS, CPA e lucro.
        </Banner>
      )}
      {m && !m.dataSources.demo && !spendOk && (
        <Banner tone="info" action={{ href: "/integrations", label: "Conectar RedTrack →" }}>
          Receita vem da Shopify. Investimento, ROAS, CPA e lucro aparecem quando o RedTrack ou as fontes de tráfego forem
          conectados.
        </Banner>
      )}
      {!!m?.warnings.length && <p className="mt-3 text-xs text-faint">{m.warnings.join(" · ")}</p>}

      <div className={`transition-opacity ${loading ? "opacity-50" : ""}`}>
        <div className="mt-8 grid gap-4 lg:grid-cols-3">
          <Hero
            icon={Wallet}
            color={C.profit}
            label={spendOk ? "Lucro líquido" : "Lucro antes dos ads"}
            value={k && ordersOk ? money(k.netProfit, cur) : "—"}
            bad={!!k && k.netProfit < 0}
            hint={!ordersOk ? noOrders : spendOk ? "Já sem ads, produto, frete, taxas e reembolsos" : "Já sem produto, frete, taxas e reembolsos"}
            change={ordersOk ? ch(k?.netProfit, p?.netProfit) : undefined}
            data={ordersOk ? m?.daily : undefined}
            series="profit"
            cur={cur}
          />
          <Hero
            icon={CircleDollarSign}
            color={C.revenue}
            label="Receita"
            value={k && ordersOk ? money(k.revenue, cur) : "—"}
            hint={!ordersOk ? noOrders : k ? `${int(k.sales)} vendas na Shopify` : ""}
            change={ordersOk ? ch(k?.revenue, p?.revenue) : undefined}
            data={ordersOk ? m?.daily : undefined}
            series="revenue"
            cur={cur}
          />
          <Hero
            icon={Megaphone}
            color={C.investment}
            label="Investimento"
            value={k && spendOk ? money(k.investment, cur) : "—"}
            hint={spendOk ? "Gasto total em anúncios" : noSpend}
            change={spendOk ? ch(k?.investment, p?.investment) : undefined}
            invert
            data={spendOk ? m?.daily : undefined}
            series="investment"
            cur={cur}
          />
        </div>

        <div className="card mt-4 grid grid-cols-2 gap-px overflow-hidden bg-line md:grid-cols-3 xl:grid-cols-6">
          <Kpi label="ROAS" value={k && full ? `${k.roas.toFixed(2)}x` : "—"} hint={spendOk ? "Receita ÷ investimento" : noSpend} change={full ? ch(k?.roas, p?.roas) : undefined} />
          <Kpi label="Margem" value={k && full ? pct(k.margin) : "—"} hint={spendOk ? "Lucro ÷ receita" : noSpend} bad={!!k && k.margin < 0} change={full ? ch(k?.margin, p?.margin) : undefined} points />
          <Kpi label="CPA real" value={k && full ? money(k.cpa, cur, 2) : "—"} hint={!spendOk ? noSpend : k ? `${int(k.trackedSales)} de ${int(k.sales)} vendas com origem` : ""} change={full ? ch(k?.cpa, p?.cpa) : undefined} invert />
          <Kpi label="Ticket médio" value={k && ordersOk ? money(k.aov, cur, 2) : "—"} hint="Valor por pedido" change={ordersOk ? ch(k?.aov, p?.aov) : undefined} />
          <Kpi label="Upsell" value={k && ordersOk && m ? pct(m.upsell.anyRate) : "—"} hint="Pedidos com produto extra" change={ordersOk && m?.previous ? ch(m.upsell.anyRate, m.previous.upsell.anyRate) : undefined} points />
          <Kpi label="Reembolsos" value={k ? pct(k.refundRate, 2) : "—"} hint={k ? money(k.refunds, cur) : ""} bad={!!k && k.refundRate > 5} change={ch(k?.refundRate, p?.refundRate)} invert points />
        </div>

        {k && ordersOk && k.checkoutSource && (
          <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1fr_2fr]">
            <Kpi
              card
              label="Checkouts iniciados"
              value={int(k.checkouts)}
              hint={
                k.checkoutSource === "shopify"
                  ? "Sessões que chegaram ao checkout (Shopify)"
                  : k.checkoutSource === "redtrack"
                    ? "InitiateCheckout do RedTrack"
                    : "Checkouts com contato preenchido (Shopify)"
              }
              change={ch(k.checkouts, p?.checkouts)}
            />
            <Kpi
              card
              label="Conversão do checkout"
              value={pct(k.checkoutConv)}
              hint="Compras ÷ checkouts iniciados"
              change={ch(k.checkoutConv, p?.checkoutConv)}
              points
            />
            {m?.funnel ? (
              <FunnelCard f={m.funnel} />
            ) : (
              <div className="card card-pad text-xs text-muted">
                {k.rtCheckouts > 0 && k.checkoutSource !== "redtrack" && <div>RedTrack: {int(k.rtCheckouts)} InitiateCheckout no período.</div>}
                <div className="mt-1 text-faint">
                  O funil completo (sessões → carrinho → checkout → compra) aparece quando a Shopify for autorizada de novo com a
                  permissão de relatórios.
                </div>
              </div>
            )}
          </div>
        )}

        <h2 className="h-section">Evolução diária</h2>
        {m && <PnlChart daily={m.daily} cur={cur} hasSpend={spendOk} hasOrders={ordersOk} />}

        <h2 className="h-section">Canais e plataformas</h2>
        <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_270px]">
          <div className="card overflow-x-auto">
            <table className="tbl w-full min-w-[760px]">
              <thead>
                <tr>
                  <th>Plataforma</th>
                  <th className="text-right">Pedidos</th>
                  <th className="text-right">Investimento</th>
                  <th className="text-right">Receita</th>
                  <th className="text-right">ROAS</th>
                  <th className="text-right">CPA</th>
                  <th className="text-right">Ticket</th>
                  <th className="text-right">Reemb.</th>
                  <th className="text-right">Lucro</th>
                </tr>
              </thead>
              <tbody>
                {m?.platforms.flatMap((pl) => [
                  <tr key={pl.platform}>
                    <td>
                      <span className="flex items-center gap-2">
                        <PlatformLogo id={pl.platform} />
                        {pl.label}
                      </span>
                    </td>
                    <td className="text-right">{int(pl.orders)}</td>
                    <td className="text-right">{pl.spend ? money(pl.spend, cur) : "—"}</td>
                    <td className="text-right">{money(pl.revenue, cur)}</td>
                    <td className={`text-right ${ordersOk && pl.spend && pl.roas < 1 ? "text-bad" : ""}`}>{pl.spend && ordersOk ? `${pl.roas.toFixed(2)}x` : "—"}</td>
                    <td className="text-right">{pl.spend && pl.orders ? money(pl.cpa, cur, 2) : "—"}</td>
                    <td className="text-right">{pl.orders ? money(pl.aov, cur) : "—"}</td>
                    <td className="text-right text-muted">{pct(pl.refundRate)}</td>
                    <td className={`text-right font-medium ${!full ? "text-muted" : pl.profit < 0 ? "text-bad" : "text-accent"}`}>{full ? money(pl.profit, cur) : "—"}</td>
                  </tr>,
                  // Spend per account (shown when the source has more than one, or a disconnected one).
                  ...((pl.accounts?.length ?? 0) > 1 || pl.accounts?.some((a) => a.archived)
                    ? pl.accounts.map((a) => (
                        <tr key={`${pl.platform}-${a.label}-${a.archived}`} className="text-[11px] text-muted">
                          <td className="pl-8">
                            {a.label}
                            {a.archived && <span className="ml-1.5 rounded bg-panel2 px-1 text-[10px] text-faint">desconectada</span>}
                          </td>
                          <td />
                          <td className="text-right">{money(a.spend, cur)}</td>
                          <td colSpan={6} />
                        </tr>
                      ))
                    : []),
                ])}
              </tbody>
            </table>
          </div>

          <div className="card card-pad">
            <div className="label">{spendOk ? "Divisão do investimento" : "Divisão da receita"}</div>
            <div className="mt-1 text-2xl font-medium tracking-tight">{k ? money(spendOk ? k.investment : k.revenue, cur) : "—"}</div>
            <ul className="mt-5 space-y-4 text-sm">
              {m?.platforms
                .filter((pl) => (spendOk ? pl.spend : pl.revenue) > 0)
                .map((pl) => {
                  const share = spendOk ? (pl.spend / (k?.investment || 1)) * 100 : (pl.revenue / (k?.revenue || 1)) * 100;
                  return (
                    <li key={pl.platform}>
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2 text-zinc-200">
                          <PlatformLogo id={pl.platform} />
                          {pl.label}
                        </span>
                        <span className="text-muted">{pct(share)}</span>
                      </div>
                      <div className="mt-2 h-1.5 rounded-full bg-brand/10">
                        <div className="h-1.5 rounded-full bg-[var(--c-revenue)]" style={{ width: `${Math.min(100, share)}%` }} />
                      </div>
                    </li>
                  );
                })}
            </ul>
          </div>
        </div>

        <h2 className="h-section">Campanhas</h2>
        <div className="card overflow-x-auto">
          <table className="tbl w-full min-w-[680px]">
            <thead>
              <tr>
                <th>Campanha (utm_campaign)</th>
                <th>Plataforma</th>
                <th className="text-right">Pedidos</th>
                <th className="text-right">Receita</th>
                <th className="text-right">Ticket</th>
                <th className="text-right">Upsell</th>
                <th className="text-right">Última venda</th>
              </tr>
            </thead>
            <tbody>
              {m?.campaigns.map((c) => (
                <tr key={c.campaign}>
                  <td className="max-w-[280px] truncate" title={c.campaign}>
                    {c.campaign}
                  </td>
                  <td>
                    <span className="flex items-center gap-2 text-muted">
                      <PlatformLogo id={c.platform} />
                      {c.label}
                    </span>
                  </td>
                  <td className="text-right">{int(c.orders)}</td>
                  <td className="text-right">{money(c.revenue, cur)}</td>
                  <td className="text-right">{money(c.aov, cur)}</td>
                  <td className="text-right">{pct(c.upsellRate, 0)}</td>
                  <td className="text-right text-muted">{fmtDate(c.lastOrder)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {m && ordersOk && m.upsell.front && <UpsellFunnel m={m} cur={cur} />}

        {m && ordersOk && m.untracked.length > 0 && <UntrackedSales m={m} cur={cur} />}

        <h2 className="h-section">Custos e produtos</h2>
        <div className="grid gap-3 lg:grid-cols-[360px_1fr]">
          <div className="card card-pad space-y-3 text-sm">
            <CostRow label="Investimento em ads" value={spendOk ? k?.investment : undefined} cur={cur} sub={spendOk ? "" : noSpend} />
            <CostRow
              label="Custo de produto (COGS)"
              value={k?.productCost}
              cur={cur}
              sub={
                k
                  ? [
                      k.costCoverage.exact ? `${k.costCoverage.exact} pedidos com custo exato da Wiio` : "",
                      k.costCoverage.table ? `${k.costCoverage.table} pela tabela` : "",
                      k.costCoverage.estimated ? `${k.costCoverage.estimated} estimados (envie a planilha da Wiio)` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ") || pct((k.productCost / (k.revenue || 1)) * 100) + " da receita"
                  : ""
              }
            />
            <CostRow label="Frete do fornecedor" value={k?.shipping} cur={cur} sub={k && k.shipping ? "Tabela da Wiio em Configurações" : "Configure a tabela de frete em Configurações"} />
            <CostRow label="Taxas de pagamento" value={k?.fees} cur={cur} sub={
                (k?.realFeeOrders
                  ? `Taxa real da Whop em ${int(k.realFeeOrders)} de ${int(k.sales)} pedidos`
                  : "Estimada pela taxa em Configurações") + (k?.vossOrders ? `, mais a taxa da Voss em ${int(k.vossOrders)}` : "")
              } />
            <CostRow label="Reembolsos" value={k?.refunds} cur={cur} sub={k ? pct(k.refundRate, 2) + " da receita" : ""} />
          </div>
          <div className="card overflow-x-auto">
            <table className="tbl w-full min-w-[560px]">
              <thead>
                <tr>
                  <th>Produto</th>
                  <th className="text-right">Pedidos</th>
                  <th className="text-right">Unidades</th>
                  <th className="text-right">Receita</th>
                  <th className="text-right">Ticket</th>
                  <th className="text-right">COGS</th>
                </tr>
              </thead>
              <tbody>
                {m?.products.map((pr) => (
                  <tr key={pr.product}>
                    <td>{pr.product}</td>
                    <td className="text-right">{int(pr.orders)}</td>
                    <td className="text-right">{int(pr.units)}</td>
                    <td className="text-right">{money(pr.revenue, cur)}</td>
                    <td className="text-right">{money(pr.aov, cur)}</td>
                    <td className="text-right text-muted">{money(pr.cost, cur)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------- P&L chart ------------------------------- */

type Daily = Metrics["daily"][number];
/** Validated on the card surface for colour-blind viewers. */
const C = { revenue: "var(--c-revenue)", investment: "var(--c-investment)", profit: "var(--c-profit)" };
const MONEY = [
  { key: "revenue", label: "Receita", color: C.revenue },
  { key: "investment", label: "Investimento", color: C.investment },
  { key: "profit", label: "Lucro", color: C.profit },
] as const;
/** Other scales: each gets its own small chart, never a second axis. */
const OTHER = [
  { key: "sales", label: "Vendas", fmt: (v: number, _c: string) => int(v) },
  { key: "cpa", label: "CPA", fmt: (v: number, c: string) => money(v, c, 2) },
  { key: "roas", label: "ROAS", fmt: (v: number, _c: string) => `${v.toFixed(2)}x` },
  { key: "margin", label: "Margem", fmt: (v: number, _c: string) => pct(v) },
] as const;

const dayLabel = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const TIP = {
  contentStyle: { background: "var(--tip)", border: "1px solid rgb(var(--line2))", borderRadius: 12, fontSize: 12, boxShadow: "0 12px 32px rgb(0 0 0 / calc(var(--shadow) * 0.6))" },
  itemStyle: { color: "rgb(var(--z200))" },
  labelStyle: { color: "rgb(var(--muted))", marginBottom: 4 },
  cursor: { stroke: "rgb(var(--z500))", strokeWidth: 1 },
};
const AXIS = { stroke: "rgb(var(--faint))", fontSize: 11, tickLine: false, axisLine: false } as const;

function PnlChart({ daily, cur, hasSpend, hasOrders }: { daily: Daily[]; cur: string; hasSpend: boolean; hasOrders: boolean }) {
  // A series whose source is not connected would draw a false zero.
  const lines = MONEY.filter((s) => (s.key === "investment" ? hasSpend : hasOrders));
  const other = OTHER.filter((s) => hasOrders && (s.key === "sales" || hasSpend));
  const [on, setOn] = useState<string[]>(MONEY.map((s) => s.key));
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("nt_pnl_series") ?? "null");
      const known = Array.isArray(saved) ? saved.filter((x) => MONEY.some((s) => s.key === x)) : [];
      if (known.length) setOn(known);
    } catch {}
  }, []);
  const toggle = (k: string) => {
    const next = on.includes(k) ? on.filter((x) => x !== k) : [...on, k];
    if (!next.length) return;
    setOn(next);
    try {
      localStorage.setItem("nt_pnl_series", JSON.stringify(next));
    } catch {}
  };

  return (
    <>
      <div className="card card-pad">
        <div className="mb-5 flex flex-wrap gap-1.5">
          {lines.map((s) => {
            const sel = on.includes(s.key);
            return (
              <button
                key={s.key}
                aria-pressed={sel}
                onClick={() => toggle(s.key)}
                className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-colors ${sel ? "border-line bg-panel2 text-zinc-100" : "border-transparent text-faint hover:text-muted"}`}
              >
                <span className="h-2 w-2 rounded-full" style={{ background: sel ? s.color : "rgb(var(--z600))" }} />
                {s.label}
              </button>
            );
          })}
        </div>
        <div className="h-72">
          <ResponsiveContainer>
            <AreaChart data={daily} margin={{ left: 0, right: 8, top: 6 }}>
              <CartesianGrid stroke="rgb(var(--line))" vertical={false} />
              <XAxis dataKey="date" tickFormatter={dayLabel} minTickGap={24} {...AXIS} />
              <YAxis tickFormatter={(v: number) => compact(v)} width={44} {...AXIS} />
              <Tooltip {...TIP} labelFormatter={dayLabel} formatter={(v: number, name: string) => [money(v, cur), name]} />
              {lines.filter((s) => on.includes(s.key)).map((s) => (
                <Area
                  key={s.key}
                  isAnimationActive={false}
                  type="linear"
                  dataKey={s.key}
                  name={s.label}
                  stroke={s.color}
                  fill={s.color}
                  fillOpacity={0.08}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  activeDot={{ r: 4, stroke: "rgb(var(--panel))", strokeWidth: 2 }}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {other.map((s) => (
          <div key={s.key} className="card p-4">
            <div className="label">{s.label} por dia</div>
            <div className="mt-2 h-24">
              <ResponsiveContainer>
                <LineChart data={daily} margin={{ left: 0, right: 6, top: 6, bottom: 0 }} syncId="day">
                  <XAxis dataKey="date" tickFormatter={dayLabel} interval="preserveStartEnd" minTickGap={60} {...AXIS} />
                  <YAxis tickFormatter={(v: number) => compact(v)} width={34} tickCount={3} {...AXIS} />
                  <Tooltip {...TIP} labelFormatter={dayLabel} formatter={(v: number) => [s.fmt(v, cur), s.label]} />
                  <Line isAnimationActive={false} type="linear" dataKey={s.key} stroke="rgb(var(--muted))" strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: "rgb(var(--panel))", strokeWidth: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

/* --------------------------------- funnel --------------------------------- */

function FunnelCard({ f }: { f: NonNullable<Metrics["funnel"]> }) {
  // Checkout is compared with sessions (links may go straight to checkout, skipping the cart);
  // purchase is compared with checkout.
  const steps = [
    { label: "Sessões", v: f.sessions, base: 0, of: "" },
    { label: "Carrinho", v: f.carts, base: f.sessions, of: "das sessões" },
    { label: "Checkout", v: f.checkouts, base: f.sessions, of: "das sessões" },
    { label: "Compra", v: f.completed, base: f.checkouts, of: "dos checkouts" },
  ];
  return (
    <div className="card card-pad">
      <div className="label mb-3">Funil da loja (Shopify)</div>
      <div className="grid grid-cols-4 gap-2">
        {steps.map((s, i) => (
          <div key={s.label}>
            <div className="text-[11px] text-faint">{s.label}</div>
            <div className="text-lg font-medium">{int(s.v)}</div>
            {i > 0 && (
              <div className={`text-[11px] ${i === 3 && s.base && s.v / s.base < 0.2 ? "text-warn" : "text-muted"}`}>
                {s.base ? pct((s.v / s.base) * 100) : "—"} {s.of}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------- sales without UTM --------------------------- */

function UntrackedSales({ m, cur }: { m: Payload; cur: string }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <h2 className="h-section flex items-center gap-2">
        Vendas sem UTM
        <span className="pill border-warn/20 bg-warn/10 text-warn">{m.untracked.length}</span>
      </h2>
      <div className="card overflow-x-auto">
        <table className="tbl w-full min-w-[480px]">
          <thead>
            <tr>
              <th>Pedido</th>
              <th>Data</th>
              <th className="text-right">Valor</th>
              <th>Origem</th>
            </tr>
          </thead>
          <tbody>
            {m.untracked.slice(0, all ? 30 : 5).map((o) => (
              <tr key={o.name}>
                <td className="font-medium">{o.name}</td>
                <td className="text-muted">{fmtDate(o.date)}</td>
                <td className="text-right">{money(o.total, cur, 2)}</td>
                <td className="max-w-[320px] truncate text-muted" title={o.campaign || o.referrer}>
                  {o.campaign ? `campanha "${o.campaign}"` : o.referrer || "direto / sem referência"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!all && m.untracked.length > 5 && (
          <button className="w-full border-t border-line py-3 text-sm text-brand transition-colors hover:bg-lift/[0.02]" onClick={() => setAll(true)}>
            Ver {m.untracked.length > 30 ? "as 30 mais recentes" : `todas as ${m.untracked.length}`}
          </button>
        )}
      </div>
    </>
  );
}

/* ------------------------------ upsell funnel ----------------------------- */

function UpsellFunnel({ m, cur }: { m: Payload; cur: string }) {
  const u = m.upsell;
  const prev = m.previous?.upsell;
  return (
    <>
      <h2 className="h-section">Upsells e funil</h2>
      <div className="grid gap-3 lg:grid-cols-[320px_1fr]">
        <div className="card card-pad space-y-4">
          <div>
            <div className="label">Produto principal (front-end)</div>
            <div className="mt-1 font-medium">{u.front}</div>
            <div className="text-xs text-faint">{int(u.frontOrders)} pedidos no período</div>
          </div>
          <Stat label="Pedidos com algum upsell" value={pct(u.anyRate)} change={prev ? { cur: u.anyRate, prev: prev.anyRate } : undefined} />
          <Stat label="Upsell pós-compra (tag do app)" value={pct(u.postPurchaseRate)} change={prev ? { cur: u.postPurchaseRate, prev: prev.postPurchaseRate } : undefined} />
          <div>
            <div className="label mb-1.5">Produtos extras por pedido</div>
            <div className="flex flex-wrap gap-1.5">
              {u.depth.map((d) => (
                <span key={d.extras} className="rounded bg-panel2 px-2 py-1 text-xs text-muted">
                  {d.extras === 0 ? "só o principal" : `+${d.extras}`}: <b className="text-zinc-200">{int(d.orders)}</b>
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="card card-pad">
          <div className="label mb-3">Taxa de conversão de cada upsell</div>
          {u.items.length === 0 ? (
            <p className="text-sm text-muted">Nenhum produto extra vendido no período.</p>
          ) : (
            <div className="space-y-4">
              {u.items.map((it, i) => {
                const before = prev?.items.find((x) => x.product === it.product);
                return (
                  <div key={it.product}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                      <span>
                        <span className="mr-2 rounded-md bg-brand/10 px-1.5 py-0.5 text-[11px] text-brand">UP{i + 1}</span>
                        {it.product}
                      </span>
                      <span className="flex items-baseline gap-3">
                        <span className="text-lg font-medium">{pct(it.rate)}</span>
                        {prev && <Delta change={{ cur: it.rate, prev: before?.rate ?? 0 }} points />}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 rounded-full bg-brand/10">
                      <div className="h-1.5 rounded-full bg-[var(--c-revenue)]" style={{ width: `${Math.min(100, it.rate)}%` }} />
                    </div>
                    <div className="mt-1 text-xs text-faint">
                      {int(it.orders)} de {int(u.frontOrders)} pedidos · {money(it.revenue, cur)} · {pct(it.share)} da receita
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <p className="mt-4 text-[11px] text-faint">
            Conversão = pedidos que levaram o produto ÷ pedidos do período. UP1, UP2… seguem a ordem de quem mais converte. Um
            produto novo no funil aparece aqui sozinho.
          </p>
        </div>
      </div>
    </>
  );
}

/* --------------------------------- pieces -------------------------------- */

type Change = { cur: number; prev: number };

/** Change vs previous period. `points` shows percentage points (for rates); `invert` makes a rise red (costs). */
function Delta({ change, invert, points }: { change: Change; invert?: boolean; points?: boolean }) {
  const { cur, prev } = change;
  let text: string;
  let dir: number;
  if (points) {
    const d = cur - prev;
    dir = Math.sign(Math.round(d * 10));
    text = `${d > 0 ? "+" : ""}${d.toFixed(1)} p.p.`;
  } else if (!prev) {
    dir = cur ? 1 : 0;
    text = cur ? "novo" : "0%";
  } else {
    const d = ((cur - prev) / Math.abs(prev)) * 100;
    dir = Math.sign(Math.round(d * 10));
    text = `${d > 0 ? "+" : ""}${d.toFixed(1)}%`;
  }
  const good = invert ? dir < 0 : dir > 0;
  const cls = dir === 0 ? "pill-flat" : good ? "pill-good" : "pill-bad";
  const Icon = dir > 0 ? ArrowUpRight : dir < 0 ? ArrowDownRight : Minus;
  return (
    <span className={`pill ${cls}`} title="Contra o período de comparação">
      <Icon size={13} aria-hidden />
      {text}
    </span>
  );
}

/** The three numbers the day is judged by, each with its daily line. */
function Hero({
  icon: Icon,
  color,
  label,
  value,
  hint,
  bad,
  change,
  invert,
  data,
  series,
  cur,
}: {
  icon: LucideIcon;
  color: string;
  label: string;
  value: string;
  hint: string;
  bad?: boolean;
  change?: Change;
  invert?: boolean;
  data?: Daily[];
  series: "revenue" | "investment" | "profit";
  cur: string;
}) {
  return (
    <section
      className="card relative overflow-hidden"
      style={{ backgroundImage: `radial-gradient(280px 200px at 0% 42%, color-mix(in srgb, ${color} 12%, transparent), transparent 70%), var(--card)` }}
    >
      <span className="absolute left-0 top-[92px] h-9 w-[3px] rounded-r-full" style={{ background: color }} aria-hidden />
      <div className="px-6 pt-6">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl border" style={{ color, borderColor: `color-mix(in srgb, ${color} 25%, transparent)`, background: `color-mix(in srgb, ${color} 10%, transparent)` }}>
            <Icon size={20} strokeWidth={1.7} aria-hidden />
          </span>
          <h2 className="text-base font-medium">{label}</h2>
          {change && value !== "—" && (
            <span className="ml-auto">
              <Delta change={change} invert={invert} />
            </span>
          )}
        </div>
        <div
          className={`mt-5 text-[36px] font-medium leading-none tracking-[-0.03em] ${bad ? "text-bad" : "bg-clip-text text-transparent"}`}
          style={bad ? undefined : { backgroundImage: "linear-gradient(95deg, var(--ink-fade))" }}
        >
          {value}
        </div>
        <p className="mt-2.5 text-[13px] text-muted">{hint}</p>
      </div>
      <div className="mt-3 h-24">
        {data && data.length > 1 && (
          <ResponsiveContainer>
            <AreaChart data={data} margin={{ left: 0, right: 0, top: 8, bottom: 0 }}>
              <defs>
                <linearGradient id={`hero-${series}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="date" hide />
              <YAxis hide domain={["dataMin", "dataMax"]} />
              <Tooltip {...TIP} labelFormatter={dayLabel} formatter={(v: number) => [money(v, cur), label]} />
              <Area isAnimationActive={false} type="linear" dataKey={series} baseValue="dataMin" stroke={color} strokeWidth={2} strokeLinejoin="round" fill={`url(#hero-${series})`} activeDot={{ r: 4, stroke: "rgb(var(--panel))", strokeWidth: 2 }} />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}

function Kpi({
  label,
  value,
  hint,
  bad,
  card,
  change,
  invert,
  points,
}: {
  label: string;
  value: string;
  hint?: string;
  bad?: boolean;
  /** Stands alone (otherwise it is a cell of the strip). */
  card?: boolean;
  change?: Change;
  invert?: boolean;
  points?: boolean;
}) {
  return (
    <div className={card ? "card card-pad" : "bg-panel p-5"}>
      <div className="label">{label}</div>
      <div className="mt-2 flex flex-col items-start gap-1.5">
        <span className={`text-[22px] font-medium leading-tight tracking-tight ${bad ? "text-bad" : ""}`}>{value}</span>
        {change && value !== "—" && <Delta change={change} invert={invert} points={points} />}
      </div>
      {hint && <div className="mt-1.5 text-xs text-faint">{hint}</div>}
    </div>
  );
}

function Stat({ label, value, change }: { label: string; value: string; change?: Change }) {
  return (
    <div>
      <div className="label">{label}</div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="text-xl font-medium">{value}</span>
        {change && <Delta change={change} points />}
      </div>
    </div>
  );
}

function Banner({ tone, action, children }: { tone: "warn" | "info"; action: { href: string; label: string }; children: React.ReactNode }) {
  const cls = tone === "warn" ? "border-warn/30 bg-warn/5 text-warn" : "border-info/30 bg-info/5 text-info";
  return (
    <div className={`mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${cls}`}>
      <span>{children}</span>
      <Link href={action.href} className="btn-ghost">
        {action.label}
      </Link>
    </div>
  );
}

function CostRow({ label, value, cur, sub }: { label: string; value?: number; cur: string; sub?: string }) {
  return (
    <div className="flex items-start justify-between border-b border-line pb-3 last:border-0 last:pb-0">
      <div>
        <div className="text-zinc-200">{label}</div>
        {sub && <div className="text-xs text-faint">{sub}</div>}
      </div>
      <div className="font-medium">{value === undefined ? "—" : money(value, cur)}</div>
    </div>
  );
}

function Source({ name }: { name: string }) {
  return (
    <span className={`ml-1 rounded px-1.5 py-0.5 text-[11px] ${name === "demo" ? "bg-warn/10 text-warn" : "bg-panel2 text-muted"}`}>
      {name}
    </span>
  );
}
