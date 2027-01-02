"use client";
import { ExternalLink } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { KlaviyoData } from "@/app/api/klaviyo/route";
import { ConnectKey } from "@/components/ConnectKey";
import { Chips, DayBars, MirrorHeader, Notice } from "@/components/Mirror";
import { Disconnect, SyncFlow, post, when } from "@/components/SyncFlow";
import { int, money, pct } from "@/components/format";
import type { KlaviyoSender } from "@/lib/klaviyo";

const PERIODS = [
  [7, "7 dias"],
  [30, "30 dias"],
  [90, "90 dias"],
] as const;
const CHANNEL: Record<string, string> = { email: "E-mail", sms: "SMS", "push-notification": "Push", push: "Push", whatsapp: "WhatsApp" };
const total = (l: KlaviyoSender[], k: "revenue" | "orders" | "recipients") => l.reduce((a, x) => a + x[k], 0);
const rate = (a: number, b: number, digits = 1) => (b ? pct((a / b) * 100, digits) : "—");

export default function KlaviyoPage() {
  const [d, setD] = useState<KlaviyoData | null>(null);
  const [days, setDays] = useState(30);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/klaviyo");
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
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [busy, load]);

  const sync = async () => {
    setError("");
    setNotice("");
    await post("/api/klaviyo", {}).catch((e: Error) => setError(e.message));
    await load();
  };
  const saved = async (ok: boolean) => {
    if (!ok) return load();
    setEditing(false);
    await sync();
  };
  const disconnect = async () => {
    const r = await fetch("/api/integrations?id=klaviyo", { method: "DELETE" });
    if (!r.ok) return setError("Não foi possível desconectar. Tente de novo.");
    setNotice("Klaviyo desconectada. O que já foi lido continua salvo.");
    load();
  };

  const connected = !!d?.connection?.ok;
  const cur = d?.account?.currency ?? "USD";
  const p = d?.periods[days];
  const flows = [...(p?.flows ?? [])].sort((a, b) => b.revenue - a.revenue);
  const campaigns = [...(p?.campaigns ?? [])].sort((a, b) => b.revenue - a.revenue);
  const sales = d?.sales.slice(-days) ?? [];
  const store = sales.reduce((a, x) => a + x.total, 0);
  const attributed = sales.reduce((a, x) => a + x.attributed, 0);
  const label = `Últimos ${days} dias`;

  return (
    <div>
      <MirrorHeader logo="klaviyo" title="Klaviyo" sub="Quanto os fluxos e as campanhas de e-mail e SMS vendem." busy={busy} onSync={connected ? sync : undefined} />
      <Notice problem={error || (connected && !busy && d?.error) || ""} notice={notice} />
      {!d ? (
        !error && <div className="card mt-6 h-52 animate-pulse" />
      ) : (
        <>
          {connected && (
            <div className="mt-6">
              <Chips label="Período" options={PERIODS} value={days as 7 | 30 | 90} onChange={setDays} />
            </div>
          )}
          <SyncFlow
            logo="klaviyo"
            title={d.account?.name ?? "Klaviyo"}
            noun="fluxos e campanhas"
            count={new Set([...flows, ...campaigns].map((x) => x.id)).size}
            connected={connected}
            failed={!!d.error && !busy}
            progress={null}
            facts={[
              { label: "Vendas pela Klaviyo", value: d.sales.length ? money(attributed, cur) : "—", hint: label },
              { label: "Parte da loja", value: rate(attributed, store), hint: store ? `De ${money(store, cur)} em vendas` : "Sem vendas no período" },
              { label: "Fluxos / campanhas", value: p ? `${money(total(flows, "revenue"), cur)} / ${money(total(campaigns, "revenue"), cur)}` : "—", hint: "Automáticos / disparos" },
              { label: "Última atualização", value: when(d.syncedAt), hint: "Automática a cada 2 horas" },
            ]}
          />
          {!connected ? (
            <section className="card card-pad mt-4 grid gap-8 lg:grid-cols-2">
              <div>
                <h2 className="font-medium">Conectar em 2 minutos</h2>
                <ol className="mt-4 space-y-3 text-sm text-muted">
                  <li>
                    1. Abra{" "}
                    <a href="https://www.klaviyo.com/settings/account/api-keys" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">
                      API keys na Klaviyo <ExternalLink size={13} aria-hidden />
                    </a>{" "}
                    e crie uma <b className="font-medium text-zinc-200">Private API Key</b>.
                  </li>
                  <li>
                    2. Escolha <b className="font-medium text-zinc-200">Custom Key</b> e marque só leitura (Read) em <b className="font-medium text-zinc-200">Accounts, Campaigns, Flows e Metrics</b>.
                  </li>
                  <li>3. Copie a chave, que começa com pk_, e cole aqui.</li>
                </ol>
                <p className="mt-4 text-sm text-muted">O CRM só lê resultados. Nenhum contato da sua lista é copiado e nada é enviado.</p>
              </div>
              <ConnectKey provider="klaviyo" name="Klaviyo" field="apiKey" label="Private API Key" failure={d.connection && !d.connection.ok ? d.connection.message : ""} onSaved={saved} />
            </section>
          ) : (
            <>
              {sales.length > 0 && (
                <DayBars title="Vendas pela Klaviyo por dia" sub="Pela regra de atribuição da sua conta na Klaviyo" rows={sales} field="attributed" name="Pela Klaviyo" color="var(--c-revenue)" tip={(r) => `${money(r.attributed, cur)} de ${money(r.total, cur)} da loja`} />
              )}
              {busy && !p ? (
                <p className="card card-pad mt-4 text-sm text-muted">Lendo os resultados. A Klaviyo aceita 2 consultas por minuto, então a primeira leitura leva alguns minutos. Pode sair desta página.</p>
              ) : (
                <>
                  <Senders title="Fluxos" sub="Mensagens automáticas: boas-vindas, carrinho, pós-compra." rows={flows} cur={cur} empty="Nenhum fluxo enviou mensagens no período." />
                  <Senders title="Campanhas" sub="Disparos feitos para a lista." rows={campaigns} cur={cur} empty="Nenhuma campanha enviada no período." sent />
                </>
              )}
              <h2 className="h-section">Conexão</h2>
              {editing ? (
                <div className="card card-pad max-w-xl">
                  <ConnectKey provider="klaviyo" name="Klaviyo" field="apiKey" label="Nova Private API Key" onSaved={saved} onCancel={() => setEditing(false)} />
                </div>
              ) : (
                <div className="card card-pad flex flex-wrap items-center gap-3">
                  <div className="mr-auto text-sm">{d.connection?.message}</div>
                  <button className="btn-ghost" onClick={() => setEditing(true)}>
                    Trocar chave
                  </button>
                  <Disconnect onConfirm={disconnect} disabled={busy} consequence="O CRM para de receber os resultados." label="Desconectar Klaviyo" />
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
function Senders({ title, sub, rows, cur, empty, sent }: { title: string; sub: string; rows: KlaviyoSender[]; cur: string; empty: string; sent?: boolean }) {
  const [shown, setShown] = useState(PAGE);
  const cols = sent ? 9 : 8;
  return (
    <section>
      <div className="mb-4 mt-10">
        <h2 className="text-lg font-medium tracking-tight">{title}</h2>
        <p className="text-sm text-muted">{sub}</p>
      </div>
      <div className="card overflow-x-auto">
        <table className="tbl w-full min-w-[900px]">
          <thead>
            <tr>
              <th>Nome</th>
              <th>Canal</th>
              {sent && <th>Enviada em</th>}
              <th className="text-right">Destinatários</th>
              <th className="text-right">Abertura</th>
              <th className="text-right">Clique</th>
              <th className="text-right">Pedidos</th>
              <th className="text-right">Receita</th>
              <th className="text-right">Receita por destinatário</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((x) => (
              <tr key={`${x.id}${x.channel}`}>
                <td className="max-w-[320px] truncate" title={x.name}>
                  {x.name}
                </td>
                <td className="text-muted">{CHANNEL[x.channel] ?? x.channel}</td>
                {sent && <td className="whitespace-nowrap text-muted">{x.sentAt ? when(x.sentAt) : "—"}</td>}
                <td className="text-right">{int(x.recipients)}</td>
                <td className="text-right text-muted">{x.channel === "email" ? rate(x.opens, x.delivered) : "—"}</td>
                <td className="text-right text-muted">{rate(x.clicks, x.delivered)}</td>
                <td className="text-right">{int(x.orders)}</td>
                <td className="text-right">{money(x.revenue, cur)}</td>
                <td className="text-right">{x.recipients ? money(x.revenue / x.recipients, cur, 2) : "—"}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={cols} className="py-10 text-center text-muted">
                  {empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {rows.length > shown && (
        <button className="btn-ghost mt-3" onClick={() => setShown(shown + PAGE)}>
          Mostrar mais ({int(rows.length - shown)})
        </button>
      )}
    </section>
  );
}
