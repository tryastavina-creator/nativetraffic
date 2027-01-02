"use client";
import { Check, Copy, ExternalLink, RefreshCw, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ShopifyStatus } from "@/app/api/shopify/status/route";
import { PlatformLogo } from "@/components/PlatformLogo";
import { Disconnect, SyncFlow, day, post, when } from "@/components/SyncFlow";
import { int, money } from "@/components/format";
import type { SyncProgress } from "@/lib/crmOrders";

const SCOPE_LABEL: Record<string, string> = {
  read_orders: "Pedidos e reembolsos",
  read_products: "Produtos",
  read_inventory: "Custo dos produtos",
  read_reports: "Funil da loja",
  read_customers: "Clientes",
};

export default function ShopifyPage() {
  const [d, setD] = useState<ShopifyStatus | null>(null);
  const [progress, setProgress] = useState<SyncProgress | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [starting, setStarting] = useState(false);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/shopify/status");
      if (!r.ok) throw new Error();
      const j = (await r.json()) as ShopifyStatus;
      setD(j);
      setProgress(j.progress);
    } catch {
      setError("Não foi possível carregar a conexão. Recarregue a página.");
    }
  }, []);

  useEffect(() => {
    load();
    // Shopify's approval screen sends the user back here.
    const q = new URLSearchParams(window.location.search);
    const st = q.get("status");
    if (!st) return;
    if (st === "ok") setNotice("Loja autorizada. A importação dos pedidos já começou.");
    else
      setError(
        st === "missing"
          ? "Salve primeiro o domínio, o Client ID e o Client secret."
          : st === "badshop"
            ? "O domínio precisa terminar em .myshopify.com."
            : `A Shopify recusou a autorização: ${q.get("detail") ?? "erro desconhecido"}`,
      );
    window.history.replaceState(null, "", "/shopify");
  }, [load]);

  // While a sync runs (started here or by the server), follow it; when it ends, reload the numbers.
  const running = !!progress;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(async () => {
      const j = await fetch("/api/shopify/status?live=1")
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      if (!j) return; // connection blip: ask again
      if (j.progress) setProgress(j.progress);
      else load();
    }, 1000);
    return () => clearInterval(t);
  }, [running, load]);

  const sync = async (full = false) => {
    setError("");
    setNotice("");
    setStarting(true);
    try {
      const j = await post("/api/shopify/sync", { full });
      if (j.progress) setProgress(j.progress);
      else await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStarting(false);
    }
  };

  const disconnect = async () => {
    const r = await fetch("/api/integrations?id=shopify", { method: "DELETE" });
    if (!r.ok) return setError("Não foi possível desconectar. Tente de novo.");
    setEditing(false);
    setNotice("Loja desconectada. Os pedidos já importados continuam salvos.");
    load();
  };

  const connected = !!d?.connection?.ok;
  const has = (s: string) => !!d?.scopes?.some((x) => x === s || x === s.replace("read_", "write_"));
  const all = has("read_all_orders");
  const authorize = `/api/shopify/install${all ? "?all=1" : ""}`;
  const problem = error || (!running && d?.sync.lastError) || "";

  return (
    <div>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <PlatformLogo id="shopify" size={52} />
          <div>
            <h1 className="page-title">Shopify</h1>
            <p className="text-sm text-muted">A loja que alimenta vendas, clientes e lucro do CRM.</p>
          </div>
        </div>
        {connected && (
          <button className="btn-primary" disabled={running || starting} onClick={() => sync()}>
            <RefreshCw size={16} className={running || starting ? "animate-spin" : ""} aria-hidden />
            {running || starting ? "Sincronizando…" : "Sincronizar agora"}
          </button>
        )}
      </header>

      {problem && (
        <div role="alert" className="mt-6 rounded-xl border border-bad/30 bg-bad/5 px-4 py-3 text-sm text-bad">
          {problem}
        </div>
      )}
      {notice && !problem && (
        <div role="status" className="mt-6 rounded-xl border border-accent/30 bg-accent/5 px-4 py-3 text-sm text-accent">
          {notice}
        </div>
      )}

      {!d ? (
        !error && <div className="card mt-6 h-52 animate-pulse" />
      ) : (
        <>
          <SyncFlow
            logo="shopify"
            title={connected ? (d.connection?.shop.replace(/\.myshopify\.com$/, "") ?? "") : "Sua loja"}
            noun="pedidos"
            count={d.orders.count}
            connected={connected}
            failed={!!d.sync.lastError && !running}
            progress={progress}
            facts={[
              { label: "Última sincronização", value: when(d.sync.lastOkAt), hint: "Automática a cada 20 minutos" },
              {
                label: "Período salvo",
                value: d.orders.count ? `${day(d.orders.firstDate).slice(0, 5)} a ${day(d.orders.lastDate).slice(0, 5)}` : "—",
                hint: d.orders.lastDate ? `Último em ${day(d.orders.lastDate)}` : "",
              },
              { label: "Pedidos no CRM", value: int(d.orders.count), hint: "Sem os cancelados" },
              {
                label: "Com cliente identificado",
                value: d.orders.count ? `${Math.round((d.orders.withCustomer / d.orders.count) * 100)}%` : "—",
                hint: d.sync.customerAccess === false ? "Falta a permissão de clientes" : "Base da tela Clientes",
              },
            ]}
          />

          {!connected ? (
            <Setup d={d} onSaved={load} onError={setError} onSync={() => sync()} />
          ) : (
            <>
              <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
                <section className="card card-pad">
                  <h2 className="text-base font-medium">Pedidos por dia</h2>
                  <p className="text-xs text-faint">Últimos 30 dias, no fuso da loja</p>
                  <div className="mt-4 h-52">
                    <ResponsiveContainer>
                      <BarChart data={d.days} margin={{ left: 0, right: 0, top: 6 }}>
                        <CartesianGrid stroke="rgb(var(--line))" vertical={false} />
                        <XAxis dataKey="date" tickFormatter={(x: string) => `${x.slice(8, 10)}/${x.slice(5, 7)}`} minTickGap={28} stroke="rgb(var(--faint))" fontSize={11} tickLine={false} axisLine={false} />
                        <YAxis allowDecimals={false} width={30} stroke="rgb(var(--faint))" fontSize={11} tickLine={false} axisLine={false} />
                        <Tooltip
                          cursor={{ fill: "rgb(var(--lift) / 0.06)" }}
                          contentStyle={{ background: "var(--tip)", border: "1px solid rgb(var(--line2))", borderRadius: 12, fontSize: 12 }}
                          itemStyle={{ color: "rgb(var(--z200))" }}
                          labelStyle={{ color: "rgb(var(--muted))" }}
                          labelFormatter={(x: string) => day(x)}
                          formatter={(v: number, _n, item) => [`${int(v)} · ${money(item.payload.revenue, d.currency)}`, "Pedidos"]}
                        />
                        <Bar dataKey="orders" fill="var(--c-revenue)" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>

                <section className="card card-pad">
                  <h2 className="text-base font-medium">O que a loja liberou</h2>
                  {d.scopes ? (
                    <ul className="mt-4 space-y-3 text-sm">
                      {d.neededScopes.map((s) => (
                        <li key={s} className="flex items-center gap-2.5">
                          <Tick ok={has(s)} />
                          <span className={has(s) ? "text-zinc-200" : "text-muted"}>{SCOPE_LABEL[s] ?? s}</span>
                          {!has(s) && <span className="ml-auto text-xs text-warn">falta</span>}
                        </li>
                      ))}
                      <li className="flex items-center gap-2.5">
                        <Tick ok={all} />
                        <span className={all ? "text-zinc-200" : "text-muted"}>Pedidos com mais de 60 dias</span>
                        {!all && <span className="ml-auto text-xs text-faint">opcional</span>}
                      </li>
                    </ul>
                  ) : (
                    <p className="mt-4 text-sm text-muted">A Shopify não respondeu quais permissões o app tem.</p>
                  )}
                  {d.scopes && d.connection?.clientId && !d.neededScopes.every(has) && (
                    <a href={authorize} className="btn-ghost mt-5 w-full">
                      Autorizar de novo
                    </a>
                  )}
                  {d.scopes && d.connection?.clientId && !all && (
                    <details className="mt-5 text-sm">
                      <summary className="cursor-pointer text-brand">Trazer o histórico completo</summary>
                      <p className="mt-2 text-xs leading-relaxed text-muted">
                        A Shopify entrega só os últimos 60 dias por padrão. Libere <code>read_all_orders</code> no seu app da Shopify e depois autorize aqui.
                      </p>
                      <a href="/api/shopify/install?all=1" className="btn-ghost mt-3 w-full">
                        Já liberei, autorizar
                      </a>
                    </details>
                  )}
                </section>
              </div>

              <div className="mb-4 mt-10 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-medium tracking-tight">Últimos pedidos</h2>
                <Link href="/clientes" className="text-sm text-brand hover:underline">
                  Ver clientes
                </Link>
              </div>
              <div className="card overflow-x-auto">
                <table className="tbl w-full min-w-[760px]">
                  <thead>
                    <tr>
                      <th>Pedido</th>
                      <th>Data</th>
                      <th>Produto</th>
                      <th>Origem</th>
                      <th>País</th>
                      <th className="text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.recent.map((o) => (
                      <tr key={o.id}>
                        <td className="font-medium">{o.name}</td>
                        <td className="whitespace-nowrap text-muted">{when(o.createdAt, d.sync.timeZone)}</td>
                        <td className="max-w-[260px] truncate text-muted" title={o.product}>
                          {o.product}
                        </td>
                        <td>
                          <span className="flex items-center gap-2 whitespace-nowrap">
                            <PlatformLogo id={o.origin} />
                            {o.originLabel}
                          </span>
                        </td>
                        <td className="text-muted">{o.country ?? "—"}</td>
                        <td className="text-right">
                          {money(o.total, d.currency, 2)}
                          {o.original && <div className="text-xs text-faint">{money(o.original.total, o.original.currency, 2)} na loja</div>}
                          {o.refunded > 0 && <div className="text-xs text-bad">−{money(o.refunded, d.currency, 2)} reembolsado</div>}
                        </td>
                      </tr>
                    ))}
                    {!d.recent.length && (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-muted">
                          {running ? "Os pedidos aparecem aqui quando a importação terminar." : "Nenhum pedido importado ainda. Clique em Sincronizar agora."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <h2 className="h-section">Conexão</h2>
              {editing ? (
                <div className="card card-pad max-w-xl">
                  <Credentials
                    d={d}
                    onSaved={(ok) => {
                      if (ok) setEditing(false);
                      load();
                      if (ok) sync();
                    }}
                    onError={setError}
                    onCancel={() => setEditing(false)}
                  />
                </div>
              ) : (
                <div className="card card-pad flex flex-wrap items-center gap-3">
                  <div className="mr-auto min-w-0">
                    <div className="truncate text-sm">{d.connection?.shop}</div>
                    <div className="text-xs text-faint">{d.connection?.message}</div>
                  </div>
                  <button className="btn-ghost" disabled={running || starting} onClick={() => sync(true)} title="Lê todos os pedidos de novo e corrige os que já estão salvos">
                    Importar tudo de novo
                  </button>
                  <button className="btn-ghost" onClick={() => setEditing(true)}>
                    Trocar loja ou app
                  </button>
                  <Disconnect onConfirm={disconnect} disabled={running} consequence="O CRM para de receber vendas." label="Desconectar loja" />
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

function Tick({ ok }: { ok: boolean }) {
  return (
    <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${ok ? "bg-accent/15 text-accent" : "bg-panel2 text-faint"}`}>
      {ok ? <Check size={12} aria-label="Liberado" /> : <X size={12} aria-label="Não liberado" />}
    </span>
  );
}

/* --------------------------------- setup --------------------------------- */

function Setup({ d, onSaved, onError, onSync }: { d: ShopifyStatus; onSaved: () => void; onError: (m: string) => void; onSync: () => void }) {
  const saved = !!d.connection;
  const [back, setBack] = useState(false);
  const step = saved && !back ? 2 : 1;
  return (
    <ol className="mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
      <Step n={1} step={step} title="Dados do app">
        {step === 1 ? (
          <>
            <p className="text-sm text-muted">
              Crie um app no{" "}
              <a href="https://dev.shopify.com/dashboard" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">
                Dev Dashboard da Shopify <ExternalLink size={13} aria-hidden />
              </a>{" "}
              e cole nele estes dois valores:
            </p>
            <CopyBox label="URL de redirecionamento" value={d.callback} />
            <CopyBox label="Permissões" value={d.neededScopes.join(",")} />
            <p className="mb-4 mt-5 text-sm text-muted">Depois, traga os dados do app para cá:</p>
            <Credentials
              d={d}
              onSaved={(ok) => {
                setBack(false);
                onSaved();
                if (ok) onSync();
              }}
              onError={onError}
              onCancel={saved ? () => setBack(false) : undefined}
            />
          </>
        ) : (
          <>
            <p className="break-all text-sm">{d.connection?.shop}</p>
            <button className="mt-2 text-sm text-brand hover:underline" onClick={() => setBack(true)}>
              Alterar dados
            </button>
          </>
        )}
      </Step>
      <Step n={2} step={step} title="Autorizar na loja">
        <p className="text-sm text-muted">Você vai para a Shopify, aprova o app e volta para esta página já conectado.</p>
        {step === 2 && (
          <>
            {d.connection?.message && <p className="mt-3 rounded-lg border border-warn/25 bg-warn/5 px-3 py-2 text-sm text-warn">{d.connection.message}</p>}
            {d.connection?.clientId ? (
              <>
                <CopyBox label="Confira no app a URL de redirecionamento" value={d.callback} />
                <a href="/api/shopify/install" className="btn-primary mt-5 w-full">
                  Autorizar na Shopify
                </a>
              </>
            ) : (
              <p className="mt-3 text-sm text-muted">O token não foi aceito. Confira em Alterar dados.</p>
            )}
          </>
        )}
      </Step>
      <Step n={3} step={step} title="Importar pedidos">
        <p className="text-sm text-muted">Começa sozinho depois da autorização. Pedidos novos, alterados e reembolsos entram a cada 20 minutos.</p>
        <p className="mt-3 text-sm text-muted">Nome, e-mail e telefone dos clientes não são copiados para o CRM.</p>
      </Step>
    </ol>
  );
}

function Step({ n, step, title, children }: { n: number; step: number; title: string; children: React.ReactNode }) {
  const done = n < step;
  const on = n === step;
  return (
    <li className={`card card-pad ${on ? "!border-brand/40" : done ? "" : "opacity-70"}`} aria-current={on ? "step" : undefined}>
      <div className="mb-4 flex items-center gap-3">
        <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs ${done ? "bg-accent/15 text-accent" : on ? "bg-brand text-onbrand" : "bg-panel2 text-muted"}`}>
          {done ? <Check size={14} aria-label="Concluído" /> : n}
        </span>
        <h2 className="font-medium">{title}</h2>
      </div>
      {children}
    </li>
  );
}

function CopyBox({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-4">
      <div className="mb-1.5 text-xs text-zinc-300">{label}</div>
      <div className="flex items-start gap-2 rounded-lg border border-line bg-bg py-1.5 pl-3 pr-1.5">
        <code className="min-w-0 flex-1 break-all py-1 text-xs text-muted">{value}</code>
        <button
          type="button"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-panel2 hover:text-zinc-100"
          aria-label={copied ? "Copiado" : `Copiar ${label.toLowerCase()}`}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            } catch {}
          }}
        >
          {copied ? <Check size={14} className="text-accent" /> : <Copy size={14} />}
        </button>
      </div>
    </div>
  );
}

function Credentials({ d, onSaved, onError, onCancel }: { d: ShopifyStatus; onSaved: (ok: boolean) => void; onError: (m: string) => void; onCancel?: () => void }) {
  const c = d.connection;
  // A store connected by an old fixed token has no Client ID.
  const [old, setOld] = useState(!!c?.accessToken && !c.clientId);
  const [v, setV] = useState({ shop: c?.shop ?? "", clientId: c?.clientId ?? "", clientSecret: c?.clientSecret ?? "", accessToken: c && !c.clientId ? c.accessToken : "" });
  const [busy, setBusy] = useState(false);
  const field = (k: keyof typeof v, label: string, o: { placeholder?: string; help?: string; secret?: boolean } = {}) => (
    <label className="block">
      <span className="mb-1.5 block text-xs text-zinc-300">{label}</span>
      <input className="input" required type={o.secret ? "password" : "text"} placeholder={o.placeholder} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} autoComplete="off" spellCheck={false} />
      {o.help && <span className="mt-1 block text-xs text-faint">{o.help}</span>}
    </label>
  );
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        onError("");
        // The token from the approval screen stays only while the store and the app are the same.
        const same = !!c?.clientId && c.clientId === v.clientId.trim() && c.shop === v.shop.trim();
        try {
          const j = await post("/api/integrations", {
            provider: "shopify",
            credentials: old
              ? { shop: v.shop, clientId: "", clientSecret: "", accessToken: v.accessToken }
              : { shop: v.shop, clientId: v.clientId, clientSecret: v.clientSecret, accessToken: same ? c.accessToken : "" },
          });
          onSaved(!!j.result?.ok);
        } catch (err) {
          onError((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {field("shop", "Domínio interno da loja", { placeholder: "minhaloja.myshopify.com", help: "Termina em .myshopify.com. Não é o domínio público." })}
      {old ? (
        field("accessToken", "Token de acesso", { placeholder: "shpat_…", secret: true, help: "Só para apps criados no admin da loja antes de 2026." })
      ) : (
        <>
          {field("clientId", "Client ID")}
          {field("clientSecret", "Client secret", { secret: true, help: "Fica criptografado no servidor." })}
        </>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-primary" disabled={busy}>
          {busy ? "Verificando…" : "Salvar e continuar"}
        </button>
        {onCancel && (
          <button type="button" className="btn-ghost" onClick={onCancel}>
            Cancelar
          </button>
        )}
      </div>
      <button type="button" className="text-xs text-brand hover:underline" onClick={() => setOld(!old)}>
        {old ? "Usar Client ID e secret" : "Tenho um token antigo (shpat_)"}
      </button>
    </form>
  );
}
