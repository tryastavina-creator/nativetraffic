"use client";
import { ExternalLink, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { ChargeflowData } from "@/app/api/chargeflow/route";
import { ConnectKey } from "@/components/ConnectKey";
import { PlatformLogo } from "@/components/PlatformLogo";
import { Disconnect, Facts, SyncFlow, post, when } from "@/components/SyncFlow";
import { int, money, pct } from "@/components/format";
import type { CfAlert, Dispute } from "@/lib/connectors/chargeflow";

type Tone = "good" | "bad" | "flat";
const OPEN = new Set(["needs_response", "awaiting_response", "appealable"]);
const STATUS: Record<string, [string, Tone]> = {
  needs_response: ["Responder", "bad"],
  awaiting_response: ["Responder", "bad"],
  appealable: ["Cabe recurso", "bad"],
  under_review: ["Em análise", "flat"],
  won: ["Ganha", "good"],
  lost: ["Perdida", "bad"],
  refunded: ["Reembolsada", "flat"],
  prevented: ["Evitada", "good"],
};
const ALERT: Record<string, [string, Tone]> = {
  alerted: ["Novo", "bad"],
  pending: ["Pendente", "bad"],
  refund_initiated: ["Reembolso em curso", "flat"],
  prevented: ["Chargeback evitado", "good"],
};
const STAGE: Record<string, string> = { inquiry: "Consulta do banco", chargeback: "Chargeback", pre_arbitration: "Segunda contestação", arbitration: "Arbitragem" };
const REASON: Record<string, string> = {
  fraud: "Compra não reconhecida",
  fraudulent: "Compra não reconhecida",
  unrecognized: "Compra não reconhecida",
  not_received: "Produto não chegou",
  product_not_received: "Produto não chegou",
  not_as_described: "Diferente do anunciado",
  product_unacceptable: "Diferente do anunciado",
  canceled_recurring_billing: "Assinatura cancelada",
  subscription_canceled: "Assinatura cancelada",
  duplicate_charge: "Cobrança duplicada",
  duplicate: "Cobrança duplicada",
  credit_not_processed: "Reembolso não recebido",
  general: "Outro motivo",
  other: "Outro motivo",
};
const plain = (s: string) => (s ? s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : "—");
const reason = (r: string) => REASON[r] ?? plain(r);

/** Sum by currency: "$120.00" or "$120.00 + €30.00". */
function sum(rows: { amount: number; currency: string }[]) {
  const by = new Map<string, number>();
  for (const r of rows) by.set(r.currency, (by.get(r.currency) ?? 0) + r.amount);
  return [...by].map(([c, v]) => money(v, c, 2)).join(" + ") || money(0, "USD", 2);
}
function deadline(iso?: string): [string, boolean] {
  if (!iso) return ["Sem prazo", false];
  const h = (Date.parse(iso) - Date.now()) / 3600_000;
  if (h < 0) return ["Prazo vencido", true];
  return [h < 24 ? "Vence em menos de 1 dia" : `${Math.floor(h / 24)} ${h < 48 ? "dia" : "dias"}`, h < 72];
}

export default function ChargeflowPage() {
  const [d, setD] = useState<ChargeflowData | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/chargeflow");
      if (!r.ok) throw new Error();
      setD(await r.json());
    } catch {
      setError("Não foi possível carregar os dados. Recarregue a página.");
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  const busy = !!d?.syncing;
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(load, 1500);
    return () => clearInterval(t);
  }, [busy, load]);

  const sync = async () => {
    setError("");
    setNotice("");
    await post("/api/chargeflow", {}).catch((e: Error) => setError(e.message));
    await load();
  };
  const saved = async (ok: boolean) => {
    if (!ok) return load();
    setEditing(false);
    await sync();
  };
  const disconnect = async () => {
    const r = await fetch("/api/integrations?id=chargeflow", { method: "DELETE" });
    if (!r.ok) return setError("Não foi possível desconectar. Tente de novo.");
    setNotice("Chargeflow desconectada. O que já foi lido continua salvo.");
    load();
  };

  const connected = !!d?.connection?.ok;
  const problem = error || (connected && !busy && d?.error) || "";
  const all = d?.disputes ?? [];
  const open = all.filter((x) => OPEN.has(x.status)).sort((a, b) => (a.dueBy ?? "9").localeCompare(b.dueBy ?? "9"));
  const rest = all.filter((x) => !OPEN.has(x.status)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const won = all.filter((x) => x.status === "won");
  const lost = all.filter((x) => x.status === "lost");
  const prevented = d?.alerts.filter((a) => a.status === "prevented") ?? [];
  const urgent = open.filter((x) => deadline(x.dueBy)[1]).length;

  return (
    <div>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <PlatformLogo id="chargeflow" size={52} />
          <div>
            <h1 className="page-title">Chargeflow</h1>
            <p className="text-sm text-muted">Disputas com prazo e alertas antes de virarem chargeback.</p>
          </div>
        </div>
        {connected && (
          <button className="btn-primary" disabled={busy} onClick={sync}>
            <RefreshCw size={16} className={busy ? "animate-spin" : ""} aria-hidden />
            {busy ? "Atualizando…" : "Atualizar agora"}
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
            logo="chargeflow"
            title="Chargeflow"
            noun="disputas"
            count={all.length}
            connected={connected}
            failed={!!d.error && !busy}
            progress={null}
            facts={[
              { label: "Para responder", value: int(open.length), hint: urgent ? `${int(urgent)} com menos de 3 dias` : "Nenhuma urgente" },
              { label: "Valor em risco", value: sum(open), hint: "Disputas para responder" },
              { label: "Vitórias", value: won.length + lost.length ? pct((won.length / (won.length + lost.length)) * 100, 0) : "—", hint: `${int(won.length)} ganhas, ${int(lost.length)} perdidas` },
              { label: "Última atualização", value: when(d.syncedAt), hint: "Automática a cada 20 minutos" },
            ]}
          />
          {!connected ? (
            <section className="card card-pad mt-4 grid gap-8 lg:grid-cols-2">
              <div>
                <h2 className="font-medium">Conectar em 1 minuto</h2>
                <ol className="mt-4 space-y-3 text-sm text-muted">
                  <li>
                    1. Na{" "}
                    <a href="https://app.chargeflow.io" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">
                      Chargeflow <ExternalLink size={13} aria-hidden />
                    </a>
                    , abra <b className="font-medium text-zinc-200">Settings → Developers → Generate Keys</b>.
                  </li>
                  <li>
                    2. Copie a <b className="font-medium text-zinc-200">Access Key</b>. A Secret Key não é usada aqui.
                  </li>
                  <li>
                    3. Deixe <b className="font-medium text-zinc-200">HMAC Signature Validation</b> desligado e cole a chave aqui.
                  </li>
                </ol>
                <p className="mt-4 text-sm text-muted">O CRM só lê. Quem responde às disputas continua sendo a Chargeflow. Dados dos compradores não são copiados.</p>
              </div>
              <ConnectKey provider="chargeflow" name="Chargeflow" field="accessKey" label="Access Key" failure={d.connection && !d.connection.ok ? d.connection.message : ""} onSaved={saved} />
            </section>
          ) : (
            <>
              <Disputes title="Para responder" rows={open} empty={busy ? "Lendo as disputas…" : "Nenhuma disputa esperando resposta."} />
              <section>
                <div className="mb-4 mt-10">
                  <h2 className="text-lg font-medium tracking-tight">Alertas</h2>
                  <p className="text-sm text-muted">
                    Avisos do banco antes do chargeback. O prazo para reembolsar costuma ser de 24 a 72 horas.
                    {prevented.length > 0 && ` Já evitados: ${int(prevented.length)}, somando ${sum(prevented)}.`}
                  </p>
                </div>
                {d.alertsError ? <p className="card card-pad text-sm text-warn">{d.alertsError}</p> : <Alerts rows={d.alerts} />}
              </section>
              <Disputes title="Outras disputas" rows={rest} empty="Nenhuma disputa nos últimos 180 dias." />
              <h2 className="h-section">Conexão</h2>
              {editing ? (
                <div className="card card-pad max-w-xl">
                  <ConnectKey provider="chargeflow" name="Chargeflow" field="accessKey" label="Nova Access Key" onSaved={saved} onCancel={() => setEditing(false)} />
                </div>
              ) : (
                <div className="card card-pad flex flex-wrap items-center gap-3">
                  <div className="mr-auto text-sm">{d.connection?.message}</div>
                  <button className="btn-ghost" onClick={() => setEditing(true)}>
                    Trocar chave
                  </button>
                  <Disconnect onConfirm={disconnect} disabled={busy} consequence="O CRM para de receber as disputas." label="Desconectar Chargeflow" />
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
function More({ total, shown, onMore }: { total: number; shown: number; onMore: () => void }) {
  if (total <= shown) return null;
  return (
    <button className="btn-ghost mt-3" onClick={onMore}>
      Mostrar mais ({int(total - shown)})
    </button>
  );
}

function Disputes({ title, rows, empty }: { title: string; rows: Dispute[]; empty: string }) {
  const [shown, setShown] = useState(PAGE);
  return (
    <section>
      <h2 className="mb-4 mt-10 text-lg font-medium tracking-tight">{title}</h2>
      <div className="card overflow-x-auto">
        <table className="tbl w-full min-w-[820px]">
          <thead>
            <tr>
              <th>Aberta em</th>
              <th>Motivo</th>
              <th>Situação</th>
              <th>Etapa</th>
              <th>Processador</th>
              <th>Prazo</th>
              <th className="text-right">Valor</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((x) => {
              const [label, tone] = STATUS[x.status] ?? [plain(x.status), "flat"];
              const [left, soon] = deadline(x.dueBy);
              return (
                <tr key={x.id}>
                  <td className="whitespace-nowrap text-muted">{when(x.createdAt)}</td>
                  <td title={x.sourceId}>{reason(x.reason)}</td>
                  <td>
                    <span className={`pill pill-${tone} whitespace-nowrap`}>{label}</span>
                  </td>
                  <td className="text-muted">{STAGE[x.stage] ?? plain(x.stage)}</td>
                  <td className="text-muted">{plain(x.source)}</td>
                  <td className={`whitespace-nowrap ${OPEN.has(x.status) && soon ? "text-bad" : "text-muted"}`}>{OPEN.has(x.status) ? left : "—"}</td>
                  <td className="text-right">{money(x.amount, x.currency, 2)}</td>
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
      <More total={rows.length} shown={shown} onMore={() => setShown(shown + PAGE)} />
    </section>
  );
}

function Alerts({ rows }: { rows: CfAlert[] }) {
  const [shown, setShown] = useState(PAGE);
  return (
    <>
      <div className="card overflow-x-auto">
        <table className="tbl w-full min-w-[640px]">
          <thead>
            <tr>
              <th>Recebido em</th>
              <th>Motivo</th>
              <th>Situação</th>
              <th>Rede</th>
              <th className="text-right">Valor</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((a) => {
              const [label, tone] = ALERT[a.status] ?? [plain(a.status), "flat"];
              return (
                <tr key={a.id}>
                  <td className="whitespace-nowrap text-muted">{when(a.createdAt)}</td>
                  <td>{reason(a.reason)}</td>
                  <td>
                    <span className={`pill pill-${tone} whitespace-nowrap`}>{label}</span>
                  </td>
                  <td className="text-muted">
                    {plain(a.network ?? "")} <span className="text-faint">· {a.provider.length <= 4 ? a.provider.toUpperCase() : plain(a.provider)}</span>
                  </td>
                  <td className="text-right">{money(a.amount, a.currency, 2)}</td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td colSpan={5} className="py-10 text-center text-muted">
                  Nenhum alerta nos últimos 180 dias.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <More total={rows.length} shown={shown} onMore={() => setShown(shown + PAGE)} />
    </>
  );
}
