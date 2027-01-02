"use client";
import { ExternalLink, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { WhopRow, WhopStatus } from "@/app/api/whop/status/route";
import { PlatformLogo } from "@/components/PlatformLogo";
import { Disconnect, Facts, SyncFlow, day, post, when } from "@/components/SyncFlow";
import { compact, int, money, pct } from "@/components/format";
import type { SyncProgress } from "@/lib/crmOrders";

type Tone = "good" | "bad" | "flat";
const STATUS: Record<string, [string, Tone]> = {
  succeeded: ["Pago", "good"],
  pending: ["Pendente", "flat"],
  requires_capture: ["Autorizado", "flat"],
  failed: ["Recusado", "bad"],
  blocked: ["Bloqueado por risco", "bad"],
  past_due: ["Em atraso", "bad"],
  canceled: ["Cancelado", "flat"],
  refunded: ["Reembolsado", "bad"],
  auto_refunded: ["Reembolsado pela Whop", "bad"],
  partially_refunded: ["Reembolso parcial", "bad"],
  incomplete: ["Incompleto", "flat"],
  drafted: ["Rascunho", "flat"],
  uncollectible: ["Não cobrado", "bad"],
};
function statusOf(s: string): [string, Tone] {
  if (STATUS[s]) return STATUS[s];
  if (/^(dispute|resolution)_/.test(s) || /^open_(dispute|resolution)$/.test(s)) {
    if (/_won$/.test(s)) return ["Disputa ganha", "good"];
    if (/_lost$/.test(s)) return ["Disputa perdida", "bad"];
    if (/_closed$/.test(s)) return ["Disputa encerrada", "flat"];
    return [/needs_response$/.test(s) ? "Disputa: responder" : "Em disputa", "bad"];
  }
  return [s.replace(/_/g, " "), "flat"];
}
const METHOD: Record<string, string> = { visa: "Visa", mastercard: "Mastercard", amex: "Amex", apple_pay: "Apple Pay", google_pay: "Google Pay", paypal: "PayPal", card: "Cartão" };
const methodOf = (m?: string) => (m ? (METHOD[m] ?? m.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase())) : "—");

export default function WhopPage() {
  const [d, setD] = useState<WhopStatus | null>(null);
  const [progress, setProgress] = useState<SyncProgress | null>(null);
  const [currency, setCurrency] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [starting, setStarting] = useState(false);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/whop/status${currency ? `?currency=${currency}` : ""}`);
      if (!r.ok) throw new Error();
      const j = (await r.json()) as WhopStatus;
      setD(j);
      setProgress(j.progress);
    } catch {
      setError("Não foi possível carregar a conexão. Recarregue a página.");
    }
  }, [currency]);
  useEffect(() => {
    load();
  }, [load]);

  const running = !!progress;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(async () => {
      const j = await fetch("/api/whop/status?live=1")
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      if (!j) return;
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
      const j = await post("/api/whop/sync", { full });
      if (j.progress) setProgress(j.progress);
      else await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStarting(false);
    }
  };

  const disconnect = async () => {
    const r = await fetch("/api/integrations?id=whop", { method: "DELETE" });
    if (!r.ok) return setError("Não foi possível desconectar. Tente de novo.");
    setEditing(false);
    setNotice("Whop desconectada. Os pagamentos já importados continuam salvos.");
    load();
  };

  const saved = async (ok: boolean) => {
    if (ok) setEditing(false);
    await load();
    if (ok) sync();
  };

  const connected = !!d?.connection?.ok;
  const busy = running || starting;
  const problem = error || (!running && connected && d?.sync.lastError) || "";
  const t = d?.totals;
  const cur = d?.currency ?? "USD";

  return (
    <div>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <PlatformLogo id="whop" size={52} />
          <div>
            <h1 className="page-title">Whop</h1>
            <p className="text-sm text-muted">Quanto entrou, quanto ficou em taxas e o que voltou em reembolso ou disputa.</p>
          </div>
        </div>
        {connected && (
          <button className="btn-primary" disabled={busy} onClick={() => sync()}>
            <RefreshCw size={16} className={busy ? "animate-spin" : ""} aria-hidden />
            {busy ? "Sincronizando…" : "Sincronizar agora"}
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

      {!d || !t ? (
        !error && <div className="card mt-6 h-52 animate-pulse" />
      ) : (
        <>
          <SyncFlow
            logo="whop"
            title={connected ? (d.sync.title ?? "Whop") : "Whop"}
            noun="pagamentos"
            count={d.saved.count}
            connected={connected}
            failed={!!d.sync.lastError && !running}
            progress={progress}
            facts={[
              { label: "Última sincronização", value: when(d.sync.lastOkAt), hint: "Automática a cada 20 minutos" },
              {
                label: "Período salvo",
                value: d.saved.count ? `${day(d.saved.firstDate).slice(0, 5)} a ${day(d.saved.lastDate).slice(0, 5)}` : "—",
                hint: d.saved.firstDate ? `Desde ${day(d.saved.firstDate)}` : "",
              },
              {
                label: "Com pedido na Shopify",
                value: d.match?.paid ? `${int(d.match.matched)} de ${int(d.match.paid)}` : "—",
                hint: d.match ? "Pagamentos dos últimos 30 dias" : "Sem pedidos da Shopify para comparar",
              },
              { label: "Disputas abertas", value: int(d.openDisputes.length), hint: d.openDisputes.length ? "Veja abaixo" : "Nada para responder" },
            ]}
          />

          {!connected ? (
            <section className="card card-pad mt-4 grid gap-8 lg:grid-cols-2">
              <div>
                <h2 className="font-medium">Conectar em 1 minuto</h2>
                <ol className="mt-4 space-y-3 text-sm text-muted">
                  <li>
                    1. Abra{" "}
                    <a href="https://whop.com/dashboard/developer" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">
                      Developer na Whop <ExternalLink size={13} aria-hidden />
                    </a>{" "}
                    e, em <b className="font-medium text-zinc-200">Account API Keys</b>, clique em <b className="font-medium text-zinc-200">Create</b>.
                  </li>
                  <li>
                    2. Dê só a permissão <code className="text-zinc-200">payment:basic:read</code>. Com ela o CRM lê os pagamentos, mas não cobra nem reembolsa.
                  </li>
                  <li>3. Cole a chave aqui. A importação começa sozinha.</li>
                </ol>
                <p className="mt-4 text-sm text-muted">Nome, e-mail, telefone e endereço dos compradores não são copiados para o CRM.</p>
              </div>
              <KeyForm current={d.connection?.apiKey} failure={d.connection && !d.connection.ok ? d.connection.message : ""} onSaved={saved} onError={setError} />
            </section>
          ) : (
            <>
              <div className="mb-4 mt-10 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-medium tracking-tight">Últimos 30 dias</h2>
                {d.currencies.length > 1 && (
                  <div className="flex gap-1.5" role="group" aria-label="Moeda">
                    {d.currencies.map((c) => (
                      <button key={c} className={`chip ${c === cur ? "chip-on" : ""}`} aria-pressed={c === cur} onClick={() => setCurrency(c)}>
                        {c}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <Facts
                className="card overflow-hidden"
                items={[
                  { label: "Recebido", value: money(t.received, cur, 2), hint: `${int(t.payments)} pagamentos` },
                  { label: "Taxas da Whop", value: money(t.fees, cur, 2), hint: t.received ? `${pct(t.feePercent, 2)} do recebido` : "—" },
                  {
                    label: "Reembolsos e disputas",
                    value: money(t.refunded + t.disputeLoss, cur, 2),
                    hint: t.received ? `${pct(((t.refunded + t.disputeLoss) / t.received) * 100)} do recebido` : "—",
                  },
                  { label: "Ficou para você", value: money(t.net, cur, 2), hint: "Antes de produto, frete e anúncios" },
                ]}
              />

              <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
                <section className="card card-pad">
                  <h3 className="text-base font-medium">Recebido por dia</h3>
                  <p className="text-xs text-faint">Em {cur}, antes de taxas e reembolsos</p>
                  <div className="mt-4 h-52">
                    <ResponsiveContainer>
                      <BarChart data={d.days} margin={{ left: 0, right: 0, top: 6 }}>
                        <CartesianGrid stroke="rgb(var(--line))" vertical={false} />
                        <XAxis dataKey="date" tickFormatter={(x: string) => day(x).slice(0, 5)} minTickGap={28} stroke="rgb(var(--faint))" fontSize={11} tickLine={false} axisLine={false} />
                        <YAxis width={44} tickFormatter={(v: number) => compact(v)} stroke="rgb(var(--faint))" fontSize={11} tickLine={false} axisLine={false} />
                        <Tooltip
                          cursor={{ fill: "rgb(var(--lift) / 0.06)" }}
                          contentStyle={{ background: "var(--tip)", border: "1px solid rgb(var(--line2))", borderRadius: 12, fontSize: 12 }}
                          itemStyle={{ color: "rgb(var(--z200))" }}
                          labelStyle={{ color: "rgb(var(--muted))" }}
                          labelFormatter={(x: string) => day(x)}
                          formatter={(v: number, _n, item) => [`${money(v, cur, 2)} · ${int(item.payload.payments)} pagamentos`, "Recebido"]}
                        />
                        <Bar dataKey="received" fill="var(--c-revenue)" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>

                <section className="card card-pad">
                  <h3 className="text-base font-medium">Pagamentos aprovados</h3>
                  <div className="mt-3 text-3xl font-medium tracking-tight">{t.approval === null ? "—" : pct(t.approval)}</div>
                  <p className="mt-1 text-sm text-muted">{t.declined ? `${int(t.declined)} recusados pelo banco ou pelo antifraude` : "Nenhuma recusa no período"}</p>
                  <hr className="my-5 border-line" />
                  <h3 className="text-base font-medium">Whop e Shopify</h3>
                  {!d.match ? (
                    <p className="mt-2 text-sm text-muted">
                      Conecte a loja na aba{" "}
                      <Link href="/shopify" className="text-brand hover:underline">
                        Shopify
                      </Link>{" "}
                      para conferir se todo pagamento virou pedido.
                    </p>
                  ) : (
                    <>
                      <p className="mt-2 text-sm text-muted">
                        {!d.match.paid
                          ? "Nenhum pagamento no período para comparar."
                          : d.match.without.length
                            ? `${int(d.match.paid - d.match.matched)} de ${int(d.match.paid)} pagamentos sem pedido na loja.`
                            : "Todo pagamento tem o pedido correspondente na loja."}
                      </p>
                      {d.match.ordersOnly.length > 0 && <p className="mt-2 text-sm text-muted">Pedidos pagos pela Whop sem pagamento aqui: {d.match.ordersOnly.join(", ")}.</p>}
                      <p className="mt-3 text-xs text-faint">A venda já entra no Dashboard pela Shopify, então a Whop não é somada de novo. O lucro desses pedidos usa a taxa real daqui.</p>
                    </>
                  )}
                </section>
              </div>

              {d.openDisputes.length > 0 && (
                <Table title="Disputas abertas" hint="Responda na Whop dentro do prazo, senão a disputa é perdida." rows={d.openDisputes} tz={d.timeZone} />
              )}
              {!!d.match?.without.length && (
                <Table title="Pagos sem pedido na Shopify" hint="O cliente pagou e a loja pode não ter recebido o pedido. Confira se foi enviado." rows={d.match.without} tz={d.timeZone} />
              )}
              <Table
                title="Últimos pagamentos"
                rows={d.recent}
                tz={d.timeZone}
                empty={running ? "Os pagamentos aparecem aqui quando a importação terminar." : "Nenhum pagamento importado ainda. Clique em Sincronizar agora."}
              />

              <h2 className="h-section">Conexão</h2>
              {editing ? (
                <div className="card card-pad max-w-xl">
                  <KeyForm current={d.connection?.apiKey} onSaved={saved} onError={setError} onCancel={() => setEditing(false)} />
                </div>
              ) : (
                <div className="card card-pad flex flex-wrap items-center gap-3">
                  <div className="mr-auto min-w-0">
                    <div className="truncate text-sm">{d.connection?.message}</div>
                    <div className="text-xs text-faint">Chave {d.connection?.apiKey}, só leitura no CRM</div>
                  </div>
                  <button className="btn-ghost" disabled={busy} onClick={() => sync(true)}>
                    Importar tudo de novo
                  </button>
                  <button className="btn-ghost" onClick={() => setEditing(true)}>
                    Trocar chave
                  </button>
                  <Disconnect onConfirm={disconnect} disabled={busy} consequence="O CRM para de receber os pagamentos." label="Desconectar Whop" />
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

function Table({ title, hint, rows, tz, empty }: { title: string; hint?: string; rows: WhopRow[]; tz: string; empty?: string }) {
  return (
    <section>
      <div className="mb-4 mt-10">
        <h2 className="text-lg font-medium tracking-tight">{title}</h2>
        {hint && <p className="text-sm text-muted">{hint}</p>}
      </div>
      <div className="card overflow-x-auto">
        <table className="tbl w-full min-w-[820px]">
          <thead>
            <tr>
              <th>Data</th>
              <th>Produto</th>
              <th>Situação</th>
              <th>Forma</th>
              <th>Pedido</th>
              <th className="text-right">Valor</th>
              <th className="text-right">Taxa</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const [label, tone] = statusOf(p.substatus);
              const paid = p.status === "paid";
              return (
                <tr key={p.id}>
                  <td className="whitespace-nowrap text-muted">{when(p.paidAt ?? p.createdAt, tz)}</td>
                  <td className="max-w-[240px] truncate" title={`${p.product ?? ""} ${p.id}`}>
                    {p.product ?? p.id}
                  </td>
                  <td>
                    <span className={`pill pill-${tone} whitespace-nowrap`}>{label}</span>
                  </td>
                  <td className="whitespace-nowrap text-muted">
                    {methodOf(p.method)}
                    {p.country && <span className="text-faint"> · {p.country}</span>}
                  </td>
                  <td className={p.order ? "" : "text-faint"}>{p.order ?? "—"}</td>
                  <td className="text-right">
                    {money(p.total, p.currency, 2)}
                    {p.refunded > 0 && <div className="text-xs text-bad">−{money(p.refunded, p.currency, 2)}</div>}
                  </td>
                  <td className="text-right text-muted">{paid && p.fee !== undefined ? money(p.fee, p.currency, 2) : "—"}</td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td colSpan={7} className="py-10 text-center text-muted">
                  {empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function KeyForm({ current, failure, onSaved, onError, onCancel }: { current?: string; failure?: string; onSaved: (ok: boolean) => void; onError: (m: string) => void; onCancel?: () => void }) {
  const [key, setKey] = useState(current ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(failure ?? "");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMessage("");
        onError("");
        try {
          const j = await post("/api/integrations", { provider: "whop", credentials: { apiKey: key } });
          if (!j.result?.ok) setMessage(j.result?.message ?? "A Whop não aceitou a chave.");
          onSaved(!!j.result?.ok);
        } catch (err) {
          setMessage((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="block">
        <span className="mb-1.5 block text-xs text-zinc-300">Chave da API</span>
        <input className="input" type="password" required value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} />
        <span className="mt-1 block text-xs text-faint">Fica criptografada no servidor.</span>
      </label>
      {message && (
        <p role="alert" className="mt-3 rounded-lg border border-bad/30 bg-bad/5 px-3 py-2 text-sm text-bad">
          {message.replace(/^./, (c) => c.toUpperCase())}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn-primary" disabled={busy}>
          {busy ? "Verificando…" : "Conectar Whop"}
        </button>
        {onCancel && (
          <button type="button" className="btn-ghost" onClick={onCancel}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}
