/** Shows an answer whose shape the tool doesn't document: a list becomes a table, an object a list of values. */
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const scalar = (v: unknown) => v !== null && v !== undefined && typeof v !== "object";
const LABEL: Record<string, string> = { name: "Nome", title: "Nome", status: "Situação", active: "Ativo", is_active: "Ativo", enabled: "Ativo", type: "Tipo", created_at: "Criado em", updated_at: "Alterado em", id: "Código", priority: "Prioridade", revenue: "Receita", orders: "Pedidos", impressions: "Exibições", conversions: "Aceites", conversion_rate: "Conversão" };
const VALUE: Record<string, string> = { active: "Ativo", inactive: "Inativo", draft: "Rascunho", paused: "Pausado", live: "No ar" };
const ORDER = ["name", "title", "status", "active", "is_active", "enabled", "type"];

const label = (k: string) => LABEL[k] ?? k.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
function show(v: unknown): string {
  if (typeof v === "boolean") return v ? "Sim" : "Não";
  if (typeof v === "number") return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(v);
  const s = String(v ?? "—");
  if (/^\d{4}-\d{2}-\d{2}T/.test(s) && !Number.isNaN(Date.parse(s))) return new Date(s).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  return VALUE[s.toLowerCase()] ?? s;
}
function firstList(v: unknown, depth = 0): Obj[] | undefined {
  if (Array.isArray(v)) return v.every(isObj) ? (v as Obj[]) : undefined;
  if (!isObj(v) || depth > 2) return undefined;
  for (const x of Object.values(v)) {
    const l = firstList(x, depth + 1);
    if (l) return l;
  }
  return undefined;
}

export function DataView({ data }: { data: unknown }) {
  const list = firstList(data);
  if (list) {
    if (!list.length) return <p className="card card-pad text-sm text-muted">Nada para mostrar.</p>;
    const found = [...new Set(list.slice(0, 50).flatMap((r) => Object.keys(r).filter((k) => scalar(r[k]))))];
    const cols = [...ORDER.filter((k) => found.includes(k)), ...found.filter((k) => !ORDER.includes(k))].slice(0, 8);
    return (
      <div className="card overflow-x-auto">
        <table className="tbl w-full min-w-[560px]">
          <thead>
            <tr>
              {cols.map((k) => (
                <th key={k}>{label(k)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.slice(0, 200).map((r, i) => (
              <tr key={i}>
                {cols.map((k, j) => (
                  <td key={k} className={`max-w-[320px] truncate ${j ? "text-muted" : ""}`} title={scalar(r[k]) ? String(r[k]) : undefined}>
                    {scalar(r[k]) ? show(r[k]) : "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (isObj(data)) {
    const rows = Object.entries(data).flatMap(([k, v]) => (scalar(v) ? [[label(k), show(v)]] : isObj(v) ? Object.entries(v).filter(([, x]) => scalar(x)).map(([k2, x]) => [`${label(k)}: ${label(k2)}`, show(x)]) : []));
    if (!rows.length) return <p className="card card-pad text-sm text-muted">Nada para mostrar.</p>;
    return (
      <dl className="card card-pad grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 border-b border-line pb-2">
            <dt className="text-muted">{k}</dt>
            <dd className="text-right">{v}</dd>
          </div>
        ))}
      </dl>
    );
  }
  return <pre className="card card-pad max-h-96 overflow-auto whitespace-pre-wrap text-sm text-zinc-300">{String(data ?? "Nada para mostrar.")}</pre>;
}
