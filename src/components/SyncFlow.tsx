"use client";
import { Check, X } from "lucide-react";
import { useState } from "react";
import type { SyncProgress } from "@/lib/crmOrders";
import { int } from "./format";
import { PlatformLogo } from "./PlatformLogo";
import { Mark } from "./Shell";

export const day = (d?: string) => (d ? d.split("-").reverse().join("/") : "—");
export const when = (iso?: string, timeZone?: string) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { timeZone, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "nunca";
export const post = (url: string, body: unknown) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(async (r) => {
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error ?? "Não foi possível concluir. Tente de novo.");
    return j;
  });

type Item = { label: string; value: string; hint: string };

/** Source → CRM: whether it is connected, how far the running sync is, and what is saved. */
export function SyncFlow({
  logo,
  title,
  noun,
  count,
  connected,
  failed,
  progress,
  facts,
}: {
  logo: string;
  title: string;
  /** What travels: "pedidos", "pagamentos". */
  noun: string;
  count: number;
  connected: boolean;
  failed: boolean;
  progress: SyncProgress | null;
  facts: Item[];
}) {
  const pct = progress?.total ? Math.min(100, Math.round((progress.read / progress.total) * 100)) : undefined;
  const line = failed ? "bg-bad/50" : connected ? "bg-brand/50" : "bg-line";
  return (
    <section className="card mt-6 overflow-hidden" aria-label="Sincronização">
      <div className="grid grid-cols-[auto_minmax(40px,1fr)_auto] items-start gap-3 px-5 pb-6 pt-8 sm:gap-6 sm:px-12">
        <Node title={title} sub={connected ? "Conectada" : "Não conectada"}>
          <PlatformLogo id={logo} size={64} />
        </Node>
        <div className="relative mt-8 h-px" aria-hidden>
          <div className={`h-px w-full ${line}`} />
          {progress ? (
            [0, 0.6, 1.2].map((delay) => (
              <span key={delay} className="travel absolute -top-[3.5px] h-2 w-2 rounded-full bg-brand shadow-[0_0_12px_rgb(var(--brand))]" style={{ animationDelay: `${delay}s` }} />
            ))
          ) : (
            <span
              className={`absolute left-1/2 top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border bg-panel ${failed ? "border-bad/40 text-bad" : connected ? "border-brand/40 text-brand" : "border-line text-faint"}`}
            >
              {connected && !failed ? <Check size={16} /> : <X size={16} />}
            </span>
          )}
        </div>
        <Node title="CRM" sub={`${int(count)} ${noun}`}>
          <span className="flex h-16 w-16 items-center justify-center rounded-[17px] border border-line bg-panel2">
            <Mark size={34} />
          </span>
        </Node>
      </div>

      {progress ? (
        <div className="border-t border-line px-5 py-5 sm:px-12">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <span>
              {progress.total === undefined
                ? `${int(progress.read)} ${noun} lidos`
                : progress.total === 0
                  ? "Procurando novidades"
                  : `${int(progress.read)} de ${int(Math.max(progress.total, progress.read))} ${noun}`}
              {progress.day && <span className="text-faint"> · em {day(progress.day)}</span>}
            </span>
            {pct !== undefined && <span className="text-muted">{pct}%</span>}
          </div>
          <div
            className="mt-3 h-2 overflow-hidden rounded-full bg-brand/10"
            role="progressbar"
            aria-label={`Importação de ${noun}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
          >
            <div
              className={`h-2 rounded-full bg-[var(--c-revenue)] transition-[width] duration-500 ${pct === undefined ? "animate-pulse" : ""}`}
              style={{ width: pct === undefined ? "100%" : `${Math.max(2, pct)}%` }}
            />
          </div>
          <p className="mt-3 text-xs text-faint">Pode sair desta página: a importação continua no servidor.</p>
        </div>
      ) : (
        connected && (
          <Facts items={facts} className="border-t border-line" />
        )
      )}
    </section>
  );
}

function Node({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="flex w-24 flex-col items-center text-center sm:w-36">
      {children}
      <div className="mt-3 w-full truncate text-sm font-medium" title={title}>
        {title}
      </div>
      <div className="text-xs text-faint">{sub}</div>
    </div>
  );
}

/** Row of numbers divided by hairlines. */
export function Facts({ items, className = "" }: { items: Item[]; className?: string }) {
  return (
    <dl className={`grid grid-cols-2 gap-px bg-line lg:grid-cols-4 ${className}`}>
      {items.map((f) => (
        <div key={f.label} className="bg-panel p-5">
          <dt className="label">{f.label}</dt>
          <dd className="mt-1.5 text-lg font-medium tracking-tight">{f.value}</dd>
          <dd className="mt-1 text-xs text-faint">{f.hint}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Disconnect({ onConfirm, disabled, consequence, label }: { onConfirm: () => void; disabled: boolean; consequence: string; label: string }) {
  const [ask, setAsk] = useState(false);
  if (!ask)
    return (
      <button className="btn text-bad hover:bg-bad/10" disabled={disabled} onClick={() => setAsk(true)}>
        Desconectar
      </button>
    );
  return (
    <span className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted">{consequence}</span>
      <button className="btn bg-bad/15 text-bad hover:bg-bad/25" onClick={onConfirm}>
        {label}
      </button>
      <button className="btn-ghost" onClick={() => setAsk(false)}>
        Cancelar
      </button>
    </span>
  );
}
