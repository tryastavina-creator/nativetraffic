"use client";
import { PlatformLogo, platformIdOf } from "@/components/PlatformLogo";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { money } from "@/components/format";
import type { Alert, SentinelState } from "@/lib/sentinel";

type Data = Omit<SentinelState, "alerts"> & { alerts: Alert[] };

const SEV: Record<Alert["severity"], { label: string; cls: string }> = {
  alta: { label: "Urgente", cls: "bg-bad/10 text-bad" },
  media: { label: "Atenção", cls: "bg-warn/10 text-warn" },
  oportunidade: { label: "Oportunidade", cls: "bg-accent/10 text-accent" },
};
const TABS = [
  ["aberto", "Abertos"],
  ["adiado", "Adiados"],
  ["resolvido", "Resolvidos"],
] as const;
const LINK: Record<string, string> = {
  "/trafego": "Abrir Tráfego",
  "/conferencia": "Abrir Conferência",
  "/integrations": "Abrir Integrações",
  "/clientes": "Abrir Clientes",
  "/": "Abrir Dashboard",
};
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—");

export default function Sentinela() {
  const [d, setD] = useState<Data | null>(null);
  const [tab, setTab] = useState<Alert["status"]>("aberto");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [cpa, setCpa] = useState("");

  const apply = useCallback((x: Data) => {
    setD(x);
    setCpa(x.config.maxCpa ? String(x.config.maxCpa) : "");
    window.dispatchEvent(new Event("sentinela"));
  }, []);
  const call = useCallback(
    async (id: string, body?: object) => {
      setBusy(id);
      setError("");
      try {
        const r = await fetch("/api/sentinela", body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        apply(j);
      } catch (e) {
        setError((e as Error).message || "Não foi possível falar com o servidor.");
      } finally {
        setBusy("");
      }
    },
    [apply],
  );
  useEffect(() => {
    call("load");
  }, [call]);

  const list = (d?.alerts ?? []).filter((a) => a.status === tab);
  const count = (s: Alert["status"]) => (d?.alerts ?? []).filter((a) => a.status === s).length;
  const typed = Number(cpa.replace(",", "."));

  return (
    <div className="max-w-[1000px]">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Sentinela</h1>
          <p className="mt-1 max-w-xl text-sm text-muted">
            Avisa sobre gasto sem retorno e queda de vendas. Ela só propõe: nenhuma campanha muda sem você.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-faint">Última verificação: {when(d?.lastRunAt)}</span>
          <button className="btn-primary" disabled={!!busy} onClick={() => call("run", { action: "run" })}>
            {busy === "run" ? "Verificando…" : "Verificar agora"}
          </button>
        </div>
      </header>

      {(error || d?.lastError) && <div className="mt-5 rounded-lg border border-bad/30 bg-bad/5 px-4 py-3 text-sm text-bad">{error || d?.lastError}</div>}

      <form
        className="card card-pad mt-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
        onSubmit={(e) => {
          e.preventDefault();
          call("config", { action: "config", maxCpa: cpa.trim() ? typed : null });
        }}
      >
        <div>
          <div className="label">Máximo por venda</div>
          <div className="mt-1 text-2xl font-medium">{d?.maxCpa?.value ? money(d.maxCpa.value, "USD", 2) : "—"}</div>
          <p className="mt-1 max-w-md text-xs text-muted">
            {d?.maxCpa?.source === "manual"
              ? "Valor definido por você. Apague e salve para voltar ao calculado."
              : d?.maxCpa?.source === "aprendido"
                ? "O que sobra de um pedido médio dos últimos 30 dias para pagar anúncio, já sem produto, frete, taxas e reembolsos."
                : "Faltam dados: são 10 vendas em 30 dias, com margem positiva. Digite um valor para já avaliar as campanhas."}
          </p>
        </div>
        <div className="flex items-end gap-2">
          <label className="block">
            <span className="mb-1.5 block text-xs text-zinc-300">Definir valor (US$)</span>
            <input className="input w-32" inputMode="decimal" placeholder="Calculado" value={cpa} onChange={(e) => setCpa(e.target.value)} />
          </label>
          <button className="btn-ghost" disabled={!!busy}>
            {busy === "config" ? "Salvando…" : "Salvar"}
          </button>
        </div>
      </form>

      <div className="mt-6 flex w-fit gap-1 rounded-xl border border-line bg-panel p-1">
        {TABS.map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} aria-pressed={tab === id} className={`chip ${tab === id ? "chip-on" : ""}`}>
            {label} {d ? count(id) : ""}
          </button>
        ))}
      </div>

      <div className={`mt-4 space-y-3 transition-opacity ${busy ? "opacity-60" : ""}`}>
        {d && list.length === 0 && (
          <div className="card card-pad text-sm text-muted">
            {tab !== "aberto"
              ? "Nada aqui."
              : d.lastRunAt
                ? `Nenhum alerta aberto. ${d.checked ?? 0} campanhas verificadas.`
                : "Nenhuma verificação ainda. Conecte a loja na aba Shopify e clique em Verificar agora."}
          </div>
        )}
        {list.map((a) => (
          <article key={a.key} className="card card-pad">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded px-1.5 py-0.5 text-[11px] ${SEV[a.severity].cls}`}>{SEV[a.severity].label}</span>
              {a.where && (
                <span className="flex items-center gap-1.5 text-xs text-muted">
                  {platformIdOf(a.where) && <PlatformLogo id={platformIdOf(a.where)!} size={18} />}
                  {a.where}
                </span>
              )}
              <span className="text-xs text-faint sm:ml-auto">
                {a.status === "adiado" ? `Volta em ${when(a.until)}` : a.status === "resolvido" ? `Visto por último em ${when(a.lastSeen)}` : `Desde ${when(a.firstSeen)}`}
              </span>
            </div>
            <h2 className="mt-2 break-words font-medium">{a.title}</h2>
            <p className="mt-1 text-sm text-muted">{a.reason}</p>
            <p className="mt-3 text-sm">
              <span className="text-faint">Proposta: </span>
              {a.proposal}
            </p>
            {a.undo && (
              <p className="mt-1 text-sm">
                <span className="text-faint">Para desfazer: </span>
                {a.undo}
              </p>
            )}
            {a.status !== "resolvido" && (
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href={a.href} className="btn-ghost">
                  {LINK[a.href] ?? "Abrir"}
                </Link>
                {a.status === "aberto" ? (
                  <button className="btn-ghost" disabled={!!busy} onClick={() => call(a.key, { action: "snooze", key: a.key })}>
                    Adiar 3 dias
                  </button>
                ) : (
                  <button className="btn-ghost" disabled={!!busy} onClick={() => call(a.key, { action: "reopen", key: a.key })}>
                    Reabrir
                  </button>
                )}
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
