"use client";
import { RefreshCw } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PlatformLogo } from "./PlatformLogo";
import { day } from "./SyncFlow";
import { compact } from "./format";

/** Shared parts of the pages that mirror another tool: Klaviyo, AfterSell, RedTrack. */
export function MirrorHeader({ logo, title, sub, busy, onSync }: { logo: string; title: string; sub: string; busy: boolean; onSync?: () => void }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-4">
        <PlatformLogo id={logo} size={52} />
        <div>
          <h1 className="page-title">{title}</h1>
          <p className="text-sm text-muted">{sub}</p>
        </div>
      </div>
      {onSync && (
        <button className="btn-primary" disabled={busy} onClick={onSync}>
          <RefreshCw size={16} className={busy ? "animate-spin" : ""} aria-hidden />
          {busy ? "Atualizando…" : "Atualizar agora"}
        </button>
      )}
    </header>
  );
}

export function Notice({ problem, notice }: { problem?: string; notice?: string }) {
  if (problem)
    return (
      <div role="alert" className="mt-6 rounded-xl border border-bad/30 bg-bad/5 px-4 py-3 text-sm text-bad">
        {problem}
      </div>
    );
  return notice ? (
    <div role="status" className="mt-6 rounded-xl border border-accent/30 bg-accent/5 px-4 py-3 text-sm text-accent">
      {notice}
    </div>
  ) : null;
}

export function Chips<T extends string | number>({ label, options, value, onChange }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} className={`chip ${v === value ? "chip-on" : ""}`} aria-pressed={v === value} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

/** One measure a day. `tip` writes the hover text of a day. */
export function DayBars<R extends { date: string }>({ title, sub, rows, field, name, color, tip }: { title: string; sub: string; rows: R[]; field: keyof R & string; name: string; color: string; tip: (r: R) => string }) {
  return (
    <section className="card card-pad mt-4">
      <h2 className="text-base font-medium">{title}</h2>
      <p className="text-xs text-faint">{sub}</p>
      <div className="mt-4 h-52">
        <ResponsiveContainer>
          <BarChart data={rows} margin={{ left: 0, right: 0, top: 6 }}>
            <CartesianGrid stroke="rgb(var(--line))" vertical={false} />
            <XAxis dataKey="date" tickFormatter={(x: string) => `${x.slice(8, 10)}/${x.slice(5, 7)}`} minTickGap={28} stroke="rgb(var(--faint))" fontSize={11} tickLine={false} axisLine={false} />
            <YAxis width={40} tickFormatter={compact} stroke="rgb(var(--faint))" fontSize={11} tickLine={false} axisLine={false} />
            <Tooltip
              cursor={{ fill: "rgb(var(--lift) / 0.06)" }}
              contentStyle={{ background: "var(--tip)", border: "1px solid rgb(var(--line2))", borderRadius: 12, fontSize: 12 }}
              itemStyle={{ color: "rgb(var(--z200))" }}
              labelStyle={{ color: "rgb(var(--muted))" }}
              labelFormatter={(x: string) => day(x)}
              formatter={(_v, _n, item) => [tip(item.payload as R), name]}
            />
            <Bar dataKey={field} fill={color} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
