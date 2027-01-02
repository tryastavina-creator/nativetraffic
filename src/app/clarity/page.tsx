"use client";
import { ExternalLink } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { ClarityData } from "@/app/api/clarity/route";
import { ConnectKey } from "@/components/ConnectKey";
import { PlatformLogo } from "@/components/PlatformLogo";
import { Disconnect, Facts, SyncFlow, post, when } from "@/components/SyncFlow";
import { int, pct } from "@/components/format";

const secs = (v?: number) => (v === undefined ? "—" : v < 60 ? `${Math.round(v)} s` : `${Math.floor(v / 60)} min ${String(Math.round(v % 60)).padStart(2, "0")} s`);
const p1 = (v?: number) => (v === undefined ? "—" : pct(v));

export default function ClarityPage() {
  const [d, setD] = useState<ClarityData | null>(null);
  const [days, setDays] = useState(7);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reading, setReading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/clarity?days=${days}`);
      if (!r.ok) throw new Error();
      setD(await r.json());
    } catch {
      setError("Não foi possível carregar os dados. Recarregue a página.");
    }
  }, [days]);
  useEffect(() => {
    load();
  }, [load]);

  const saved = async (ok: boolean) => {
    if (ok) {
      setEditing(false);
      setError("");
      setNotice("");
      setReading(true);
      await post("/api/clarity", {}).catch((e: Error) => setError(e.message));
      setReading(false);
    }
    await load();
  };
  const disconnect = async () => {
    const r = await fetch("/api/integrations?id=clarity", { method: "DELETE" });
    if (!r.ok) return setError("Não foi possível desconectar. Tente de novo.");
    setNotice("Clarity desconectada. O histórico já lido continua salvo.");
    load();
  };

  const connected = !!d?.connection?.ok;
  const problem = error || (connected && !reading && d?.error) || "";
  const t = d?.total;
  const pages = d?.pages.filter((p) => p.page.toLowerCase().includes(q.trim().toLowerCase())) ?? [];

  return (
    <div>
      <header className="flex items-center gap-4">
        <PlatformLogo id="clarity" size={52} />
        <div>
          <h1 className="page-title">Clarity</h1>
          <p className="text-sm text-muted">O que as pessoas fazem nas suas páginas e onde desistem.</p>
        </div>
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
            logo="clarity"
            title="Clarity"
            noun="páginas"
            count={d.pages.length}
            connected={connected}
            failed={!!d.error}
            progress={null}
            facts={[
              { label: "Última leitura", value: when(d.lastAt), hint: "Uma por dia, por causa do limite da Clarity" },
              { label: "Próxima leitura", value: when(d.nextAt), hint: "Automática" },
              { label: "Dias com dados", value: `${d.days} de ${days}`, hint: "O histórico cresce a cada dia" },
              { label: "Visitas lidas", value: int(t.sessions), hint: "No período escolhido" },
            ]}
          />
          {!connected ? (
            <section className="card card-pad mt-4 grid gap-8 lg:grid-cols-2">
              <div>
                <h2 className="font-medium">Conectar em 1 minuto</h2>
                <ol className="mt-4 space-y-3 text-sm text-muted">
                  <li>
                    1. Abra seu projeto na{" "}
                    <a href="https://clarity.microsoft.com/projects" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">
                      Clarity <ExternalLink size={13} aria-hidden />
                    </a>
                    . Você precisa ser administrador dele.
                  </li>
                  <li>
                    2. Em <b className="font-medium text-zinc-200">Settings → Data Export</b>, clique em <b className="font-medium text-zinc-200">Generate new API token</b>.
                  </li>
                  <li>3. Cole o token aqui. Os últimos 3 dias entram na hora.</li>
                </ol>
                <p className="mt-4 text-sm text-muted">A Clarity só libera os últimos 3 dias. O CRM guarda cada leitura por 90 dias.</p>
              </div>
              <ConnectKey provider="clarity" name="Clarity" field="apiToken" label="Token da API" failure={d.connection && !d.connection.ok ? d.connection.message : ""} onSaved={saved} />
            </section>
          ) : (
            <>
              <div className="mb-4 mt-10 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-medium tracking-tight">Páginas</h2>
                <div className="flex gap-1.5" role="group" aria-label="Período">
                  {[7, 30, 90].map((x) => (
                    <button key={x} className={`chip ${x === days ? "chip-on" : ""}`} aria-pressed={x === days} onClick={() => setDays(x)}>
                      {x} dias
                    </button>
                  ))}
                </div>
              </div>
              <Facts
                className="card overflow-hidden"
                items={[
                  { label: "Rolagem média", value: p1(t.scroll), hint: "Quanto da página foi visto" },
                  { label: "Tempo ativo", value: secs(t.activeSeconds), hint: "Média por visita" },
                  { label: "Cliques sem efeito", value: p1(t.deadPct), hint: "Visitas que clicaram onde nada abre" },
                  { label: "No celular", value: t.sessions ? pct(t.mobile * 100, 0) : "—", hint: "Parte das visitas" },
                ]}
              />
              <input className="input mt-4 max-w-xs" placeholder="Buscar página" aria-label="Buscar página" value={q} onChange={(e) => setQ(e.target.value)} />
              <div className="card mt-3 overflow-x-auto">
                <table className="tbl w-full min-w-[900px]">
                  <thead>
                    <tr>
                      <th>Página</th>
                      <th>Leitura</th>
                      <th className="text-right">Visitas</th>
                      <th className="text-right">Rolagem</th>
                      <th className="text-right">Tempo ativo</th>
                      <th className="text-right">Sem efeito</th>
                      <th className="text-right">Repetidos</th>
                      <th className="text-right">Voltou logo</th>
                      <th className="text-right">Com erro</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pages.map((p) => (
                      <tr key={p.page}>
                        <td className="max-w-[210px] truncate" title={p.page}>
                          <a href={`https://${p.page}`} target="_blank" rel="noreferrer" className="hover:underline">
                            {p.page}
                          </a>
                        </td>
                        <td>
                          <span className={`pill pill-${p.verdict.tone} whitespace-nowrap`}>{p.verdict.text}</span>
                        </td>
                        <td className="text-right">{int(p.sessions)}</td>
                        <td className="text-right">{p1(p.scroll)}</td>
                        <td className="whitespace-nowrap text-right">{secs(p.activeSeconds)}</td>
                        <td className="text-right">{p1(p.deadPct)}</td>
                        <td className="text-right">{p1(p.ragePct)}</td>
                        <td className="text-right">{p1(p.backPct)}</td>
                        <td className="text-right">{p1(p.errorPct)}</td>
                      </tr>
                    ))}
                    {!pages.length && (
                      <tr>
                        <td colSpan={9} className="py-10 text-center text-muted">
                          {reading ? "Lendo a Clarity…" : q ? "Nenhuma página com esse nome." : "A Clarity ainda não registrou visitas no período."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs text-faint">
                Sem efeito, repetidos, voltou logo e com erro: parte das visitas em que aconteceu.
                {d.cut && " A Clarity envia no máximo 1.000 linhas por leitura, então as páginas menos visitadas podem faltar."}
              </p>
              <h2 className="h-section">Conexão</h2>
              {editing ? (
                <div className="card card-pad max-w-xl">
                  <ConnectKey provider="clarity" name="Clarity" field="apiToken" label="Novo token" onSaved={saved} onCancel={() => setEditing(false)} />
                </div>
              ) : (
                <div className="card card-pad flex flex-wrap items-center gap-3">
                  <div className="mr-auto text-sm">{d.connection?.message}</div>
                  <button className="btn-ghost" onClick={() => setEditing(true)}>
                    Trocar token
                  </button>
                  <Disconnect onConfirm={disconnect} disabled={reading} consequence="O CRM para de ler a Clarity." label="Desconectar Clarity" />
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
