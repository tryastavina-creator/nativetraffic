/**
 * The Sentinela's rules (agente/playbooks/sentinela.md): pure functions, numbers in, proposals out. Nothing here, or
 * anywhere in the Sentinela, changes a campaign.
 */
export type AlertKind = "dados" | "sem-venda" | "prejuizo" | "queda" | "tracking" | "sem-origem" | "reembolso" | "escala";
export type Severity = "alta" | "media" | "oportunidade";

export type Finding = {
  key: string;
  kind: AlertKind;
  severity: Severity;
  title: string;
  /** Source · account, for campaign findings. */
  where?: string;
  reason: string;
  proposal: string;
  undo?: string;
  href: string;
};

export type SentinelConfig = {
  /** Most the store can pay for a sale, typed by hand; empty = learned from the last 30 days. */
  maxCpa?: number;
};

export type CampaignWindow = { spend: number; sales: number; revenue: number; profit: number; ic: number | null };
export type CampaignInput = {
  key: string;
  name: string;
  where: string;
  active: boolean | null;
  needsLink: boolean;
  /** Its own daily budget; empty when the group shares one. */
  dailyBudget?: number;
  /** 7 closed days plus today, 7 closed days, 3 closed days. */
  now: CampaignWindow;
  d7: CampaignWindow;
  d3: CampaignWindow;
};

export type SentinelInput = {
  /** Problems reading the sources; `blocking` ones make sales unreliable, so nothing about campaigns is judged. */
  problems: { text: string; blocking: boolean }[];
  config: SentinelConfig;
  /** Last 30 closed days of the store. */
  month: { sales: number; revenue: number; refunds: number; costs: number; refundRate: number };
  /** Closed days, oldest first; the last one is yesterday. */
  days: { date: string; sales: number; spend: number }[];
  /** Last 7 closed days. */
  week: { orders: number; untracked: number; tracking: { label: string; shopify: number; redtrack: number; bad: boolean }[] };
  campaigns: CampaignInput[];
};

const MIN_SALES_TO_LEARN = 10;
const usd = (v: number) => `US$${v.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
const pct = (v: number) => `${Math.round(v)}%`;
const n = (v: number, one: string, many: string) => `${v} ${v === 1 ? one : many}`;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** Most an ad sale can cost before it loses money: what an average order leaves before ads. */
export function maxCpaOf(input: Pick<SentinelInput, "config" | "month">): { value?: number; source: "manual" | "aprendido" | "falta" } {
  if (input.config.maxCpa && input.config.maxCpa > 0) return { value: input.config.maxCpa, source: "manual" };
  const { sales, revenue, refunds, costs } = input.month;
  if (sales < MIN_SALES_TO_LEARN) return { source: "falta" };
  const v = (revenue - refunds - costs) / sales;
  return v > 0 ? { value: v, source: "aprendido" } : { source: "falta" };
}

export function evaluate(input: SentinelInput): Finding[] {
  const out: Finding[] = [];
  for (const p of input.problems)
    out.push({
      key: `dados:${p.text.split(":")[0].toLowerCase()}`,
      kind: "dados",
      severity: p.blocking ? "alta" : "media",
      title: p.blocking ? "Dados incompletos: campanhas não avaliadas" : "Uma fonte não atualizou",
      reason: p.text,
      proposal: "Confira a conexão em Integrações.",
      href: "/integrations",
    });
  if (input.problems.some((p) => p.blocking)) return out;

  // ---------- store ----------
  const yesterday = input.days[input.days.length - 1];
  const before = input.days.slice(-8, -1);
  const usualSales = avg(before.map((d) => d.sales));
  const usualSpend = avg(before.map((d) => d.spend));
  if (yesterday && before.length >= 7 && usualSales >= 3 && yesterday.sales <= usualSales * 0.4 && yesterday.spend >= usualSpend * 0.6 && yesterday.spend > 0)
    out.push({
      key: "queda:loja",
      kind: "queda",
      severity: "alta",
      title: "As vendas caíram, mas o gasto continuou",
      reason: `Ontem: ${n(yesterday.sales, "venda", "vendas")} e ${usd(yesterday.spend)} de gasto. Média dos 7 dias anteriores: ${usualSales.toFixed(1).replace(".", ",")} vendas e ${usd(usualSpend)}.`,
      proposal: "Faça uma compra de teste e confira checkout, página e tracking antes de mexer nas campanhas.",
      href: "/",
    });
  for (const t of input.week.tracking)
    if (t.bad && Math.max(t.shopify, t.redtrack) >= 5)
      out.push({
        key: `tracking:${t.label}`,
        kind: "tracking",
        severity: "alta",
        title: `${t.label}: Shopify e RedTrack não batem`,
        reason: `Em 7 dias, a Shopify tem ${t.shopify} (vendas + upsells) e o RedTrack registrou ${t.redtrack}.`,
        proposal: "Abra a Conferência e veja em que dia começou a diferença.",
        href: "/conferencia",
      });
  if (input.week.orders >= 10 && input.week.untracked / input.week.orders >= 0.25)
    out.push({
      key: "sem-origem:loja",
      kind: "sem-origem",
      severity: "media",
      title: "Muitas vendas sem origem identificada",
      reason: `${input.week.untracked} de ${input.week.orders} vendas em 7 dias (${pct((input.week.untracked / input.week.orders) * 100)}). Elas não entram no lucro de nenhuma campanha.`,
      proposal: "Confira se o link das campanhas leva utm_source e utm_campaign.",
      href: "/conferencia",
    });
  if (input.month.sales >= MIN_SALES_TO_LEARN && input.month.refundRate >= 10)
    out.push({
      key: "reembolso:loja",
      kind: "reembolso",
      severity: "media",
      title: "Reembolso alto",
      reason: `${pct(input.month.refundRate)} da receita dos últimos 30 dias foi devolvida (${usd(input.month.refunds)}).`,
      proposal: "Veja os pedidos devolvidos em Clientes e procure o motivo por produto.",
      href: "/clientes",
    });

  // ---------- campaigns ----------
  const max = maxCpaOf(input).value;
  if (!max) return out;
  for (const c of input.campaigns) {
    if (c.active === false) continue;
    const base = { where: c.where, href: "/trafego" };
    const name = c.name;

    if (c.now.sales === 0 && c.now.spend >= max * 1.5) {
      // All of it spent today: less than a day on air, too early to judge.
      if (c.d7.spend <= 0) continue;
      const spent = `${usd(c.now.spend)} em 7 dias + hoje, sem nenhuma venda. O máximo por venda é ${usd(max)}.`;
      if (c.needsLink)
        out.push({
          ...base,
          key: `sem-venda:${c.key}`,
          kind: "sem-venda",
          severity: "media",
          title: `${name}: gasto sem venda, mas sem ligação com o RedTrack`,
          reason: `${spent} As vendas dela podem estar em outra linha.`,
          proposal: "Ligue a campanha à do RedTrack em Tráfego antes de decidir.",
        });
      else if (c.now.ic)
        out.push({
          ...base,
          key: `sem-venda:${c.key}`,
          kind: "sem-venda",
          severity: "media",
          title: `${name}: gasto sem venda`,
          reason: `${spent} Houve ${n(c.now.ic, "checkout iniciado", "checkouts iniciados")}.`,
          proposal: "Confira a oferta e o checkout. Se estiverem certos, pause a campanha.",
          undo: "Reative a campanha em Tráfego.",
        });
      else
        out.push({
          ...base,
          key: `sem-venda:${c.key}`,
          kind: "sem-venda",
          severity: "alta",
          title: `${name}: gasto sem venda`,
          reason: spent + (input.week.untracked ? ` A loja teve ${n(input.week.untracked, "venda", "vendas")} sem origem na semana: confira se alguma é dela.` : ""),
          proposal: "Pausar a campanha.",
          undo: "Reative a campanha em Tráfego.",
        });
      continue;
    }

    // Sales show up late: a loss needs 3 closed days and must not be covered by the week.
    if (c.d3.spend >= max * 2 && c.d3.profit < 0 && c.d7.profit < 0) {
      if (c.needsLink) continue;
      out.push({
        ...base,
        key: `prejuizo:${c.key}`,
        kind: "prejuizo",
        severity: c.d3.profit <= -max * 2 ? "alta" : "media",
        title: `${name}: prejuízo em 3 e em 7 dias`,
        reason: `3 dias: ${usd(c.d3.spend)} de gasto, ${n(c.d3.sales, "venda", "vendas")}, prejuízo de ${usd(-c.d3.profit)}. 7 dias: prejuízo de ${usd(-c.d7.profit)}.`,
        proposal: c.dailyBudget ? `Baixar o orçamento diário de ${usd(c.dailyBudget)} para ${usd(c.dailyBudget * 0.7)} (−30%).` : "Baixar o orçamento em 30%.",
        undo: c.dailyBudget ? `Volte o orçamento para ${usd(c.dailyBudget)}.` : "Volte o orçamento anterior.",
      });
      continue;
    }

    const cpa = c.d7.sales ? c.d7.spend / c.d7.sales : Infinity;
    // Raising the budget only helps a campaign that already spends most of it.
    const usesBudget = !c.dailyBudget || c.d3.spend / 3 >= c.dailyBudget * 0.7;
    if (c.active && c.d7.sales >= 5 && c.d7.profit > 0 && c.d3.profit > 0 && cpa <= max * 0.7 && usesBudget)
      out.push({
        ...base,
        key: `escala:${c.key}`,
        kind: "escala",
        severity: "oportunidade",
        title: `${name}: dá lucro e pode escalar`,
        reason: `7 dias: ${c.d7.sales} vendas a ${usd(cpa)} cada (máximo ${usd(max)}), lucro de ${usd(c.d7.profit)}. 3 dias: lucro de ${usd(c.d3.profit)}.`,
        proposal: c.dailyBudget ? `Subir o orçamento diário de ${usd(c.dailyBudget)} para ${usd(c.dailyBudget * 1.2)} (+20%).` : "Subir o orçamento em 20%.",
        undo: c.dailyBudget ? `Volte o orçamento para ${usd(c.dailyBudget)}.` : "Volte o orçamento anterior.",
      });
  }
  return out;
}
