"use client";
import { PlatformLogo } from "@/components/PlatformLogo";
import Link from "next/link";
import { Fragment, useCallback, useEffect, useState } from "react";
import { int, money, pct } from "@/components/format";
import type { SyncState } from "@/lib/crmOrders";
import type { Customer, CustomerSummary, OriginRow } from "@/lib/customers";

type Data = {
  currency: string;
  sync: SyncState;
  summary: CustomerSummary;
  origins: OriginRow[];
  total: number;
  pageSize: number;
  customers: Customer[];
};

const day = (d?: string) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}` : "—");
const SMALL = 30;

export default function Clientes() {
  const [d, setD] = useState<Data | null>(null);
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [origin, setOrigin] = useState("");
  const [repeat, setRepeat] = useState(false);
  const [sort, setSort] = useState("recent");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState("");
  const [busy, setBusy] = useState("load");
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(q);
      setPage(0);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const ctrl = new AbortController();
    const p = new URLSearchParams({ q: search, origin, sort, page: String(page), ...(repeat ? { repeat: "1" } : {}) });
    setBusy((b) => b || "load");
    fetch(`/api/customers?${p}`, { signal: ctrl.signal })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        setD(j);
        setBusy("");
      })
      .catch((e) => {
        if (ctrl.signal.aborted) return;
        setError(e.message || "Não foi possível carregar os clientes.");
        setBusy("");
      });
    return () => ctrl.abort();
  }, [search, origin, sort, page, repeat, tick]);

  const sync = useCallback(async () => {
    setBusy("sync");
    setError("");
    try {
      const r = await fetch("/api/customers", { method: "POST" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setTick((t) => t + 1);
    } catch (e) {
      setError((e as Error).message || "Não foi possível falar com a Shopify.");
      setBusy("");
    }
  }, []);

  const cur = d?.currency ?? "USD";
  const s = d?.summary;
  const store = d?.sync.shop.replace(/\.myshopify\.com$/, "");
  const pages = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;

  return (
    <div>
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Clientes</h1>
          <p className="mt-1 max-w-xl text-sm text-muted">
            Quem compra de novo e quanto cada fonte deixa por cliente. Nome, e-mail e telefone ficam só na Shopify.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-faint">
            Atualizado: {d?.sync.lastOkAt ? new Date(d.sync.lastOkAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "nunca"}
          </span>
          <button className="btn-primary" disabled={!!busy} onClick={sync}>
            {busy === "sync" ? "Atualizando…" : "Atualizar"}
          </button>
        </div>
      </header>

      {(error || d?.sync.lastError) && (
        <div className="mt-5 rounded-lg border border-bad/30 bg-bad/5 px-4 py-3 text-sm text-bad">{error || d?.sync.lastError}</div>
      )}
      {d?.sync.customerAccess === false && (
        <div className="mt-5 rounded-lg border border-warn/30 bg-warn/5 px-4 py-3 text-sm text-warn">
          Os {int(s?.orders ?? 0)} pedidos foram salvos, mas o app da Shopify não tem permissão para ligar cada um ao cliente. Libere{" "}
          <code>read_customers</code> no app e autorize de novo em <Link href="/shopify" className="underline">Shopify</Link>.
        </div>
      )}
      {d && !s?.orders && !error && !d.sync.lastError && (
        <div className="card card-pad mt-6 text-sm text-muted">Nenhum pedido salvo ainda. Conecte a loja na aba Shopify e clique em Atualizar.</div>
      )}

      {s && s.customers > 0 && (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="Clientes" value={int(s.customers)} hint={`${day(s.firstDate)} a ${day(s.lastDate)}`} />
            <Tile label="Compraram de novo" value={pct(s.repeatRate)} hint={`${int(s.repeat)} clientes`} />
            <Tile label="Receita por cliente" value={money(s.revenuePerCustomer, cur, 2)} hint={`${pct(s.refundRate)} reembolsado`} />
            <Tile label="Margem por cliente" value={money(s.marginPerCustomer, cur, 2)} hint="Antes do gasto com anúncio" />
          </div>
          {s.ordersWithoutCustomer > 0 && (
            <p className="mt-3 text-xs text-faint">Pedidos sem cliente ligado, fora destes números: {int(s.ordersWithoutCustomer)}.</p>
          )}

          <h2 className="h-section">Por origem da primeira compra</h2>
          <div className="card overflow-x-auto">
            <table className="tbl w-full min-w-[640px]">
              <thead>
                <tr>
                  <th>Origem</th>
                  <th className="text-right">Clientes</th>
                  <th className="text-right">Compraram de novo</th>
                  <th className="text-right">Receita / cliente</th>
                  <th className="text-right">Margem / cliente</th>
                  <th className="text-right">Reembolso</th>
                </tr>
              </thead>
              <tbody>
                {d.origins.map((o) => (
                  <tr key={o.origin}>
                    <td>
                      <span className="flex items-center gap-2">
                        <PlatformLogo id={o.origin} />
                        {o.label}
                        {o.customers < SMALL && <span className="text-[11px] text-faint">amostra pequena</span>}
                      </span>
                    </td>
                    <td className="text-right">{int(o.customers)}</td>
                    <td className="text-right">{pct(o.repeatRate)}</td>
                    <td className="text-right">{money(o.revenuePerCustomer, cur, 2)}</td>
                    <td className={`text-right ${o.marginPerCustomer < 0 ? "text-bad" : ""}`}>{money(o.marginPerCustomer, cur, 2)}</td>
                    <td className="text-right">{pct(o.refundRate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2 className="h-section">Lista de clientes</h2>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <input
              className="input w-full sm:w-72"
              placeholder="Pedido, produto, campanha ou país"
              aria-label="Buscar clientes"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <select
              className="input w-auto"
              aria-label="Origem"
              value={origin}
              onChange={(e) => {
                setOrigin(e.target.value);
                setPage(0);
              }}
            >
              <option value="">Todas as origens</option>
              {d.origins.map((o) => (
                <option key={o.origin} value={o.origin}>
                  {o.label}
                </option>
              ))}
            </select>
            <select
              className="input w-auto"
              aria-label="Ordenar"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(0);
              }}
            >
              <option value="recent">Compra mais recente</option>
              <option value="margin">Maior margem</option>
              <option value="orders">Mais pedidos</option>
            </select>
            <button
              className={`chip border border-line py-2 ${repeat ? "chip-on" : ""}`}
              aria-pressed={repeat}
              onClick={() => {
                setRepeat((v) => !v);
                setPage(0);
              }}
            >
              Só quem comprou de novo
            </button>
          </div>
          <div className={`card overflow-x-auto transition-opacity ${busy ? "opacity-60" : ""}`}>
            {d.customers.length === 0 ? (
              <p className="p-4 text-sm text-muted">Nenhum cliente com esse filtro.</p>
            ) : (
              <table className="tbl w-full min-w-[760px]">
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th>Origem</th>
                    <th>Produtos</th>
                    <th className="text-right">Pedidos</th>
                    <th className="text-right">Receita</th>
                    <th className="text-right">Margem</th>
                    <th className="text-right">Última compra</th>
                  </tr>
                </thead>
                <tbody>
                  {d.customers.map((c) => (
                    <Fragment key={c.id}>
                      <tr>
                        <td>
                          <button className="text-left hover:text-brand" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? "" : c.id)}>
                            {open === c.id ? "▾" : "▸"} …{c.id.slice(-6)}
                            {c.country && <span className="ml-2 text-xs text-faint">{c.country}</span>}
                          </button>
                        </td>
                        <td>
                          <span className="flex items-center gap-2 whitespace-nowrap">
                            <PlatformLogo id={c.origin} />
                            {c.originLabel}
                          </span>
                        </td>
                        <td className="max-w-[260px] truncate text-muted" title={c.products.join(", ")}>
                          {c.products.join(", ")}
                        </td>
                        <td className="text-right">{int(c.orders + c.missingOrders)}</td>
                        <td className="text-right">{money(c.revenue, cur, 2)}</td>
                        <td className={`text-right ${c.margin < 0 ? "text-bad" : ""}`}>{money(c.margin, cur, 2)}</td>
                        <td className="whitespace-nowrap text-right">{day(c.lastDate)}</td>
                      </tr>
                      {open === c.id && (
                        <tr>
                          <td colSpan={7} className="bg-panel2">
                            <ul className="space-y-1.5">
                              {c.history.map((h) => (
                                <li key={h.name} className="flex flex-wrap gap-x-4 gap-y-0.5 text-sm">
                                  <span className="w-16 text-zinc-300">{h.name}</span>
                                  <span className="w-20 text-muted">{day(h.date)}</span>
                                  <span className="w-24">{money(h.total, cur, 2)}</span>
                                  <span className="text-muted">
                                    {h.products.join(", ")} · {h.source}
                                  </span>
                                  {h.refunded > 0 && <span className="text-bad">{money(h.refunded, cur, 2)} reembolsado</span>}
                                </li>
                              ))}
                            </ul>
                            {c.missingOrders > 0 && (
                              <p className="mt-2 text-xs text-warn">
                                Mais {int(c.missingOrders)} na Shopify que o app não consegue ler. A origem mostrada pode não ser a da primeira compra.
                              </p>
                            )}
                            <p className="mt-2 text-xs text-muted">
                              {c.campaign && <>Campanha: {c.campaign} · </>}
                              <a className="text-brand hover:underline" href={`https://admin.shopify.com/store/${store}/customers/${c.id}`} target="_blank" rel="noreferrer">
                                Abrir na Shopify
                              </a>
                            </p>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          {pages > 1 && (
            <div className="mt-3 flex items-center justify-end gap-3 text-xs text-muted">
              <button className="btn-ghost py-1.5" disabled={page === 0} onClick={() => setPage(page - 1)}>
                Anterior
              </button>
              {page + 1} de {pages}
              <button className="btn-ghost py-1.5" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>
                Próxima
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="card card-pad">
      <div className="label">{label}</div>
      <div className="mt-2 text-2xl font-medium">{value}</div>
      <div className="mt-1 text-xs text-faint">{hint}</div>
    </div>
  );
}
