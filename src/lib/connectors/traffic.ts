/**
 * Ad-spend connectors for each traffic source. Every one returns the same
 * normalized SpendRow[] so the dashboard does not care where data came from.
 */
import { createHash } from "node:crypto";
import { cached, hashKey } from "../cache";
import { getToken, putToken } from "../store";
import type { Credentials, DateRange, SpendRow, TestResult } from "../types";
import { http, num } from "./http";

/** Spend of one campaign, as reported by the traffic source itself. */
export type SourceCampaign = {
  id: string;
  name: string;
  spend: number;
  clicks: number;
  conversions: number;
  status?: string;
  /** Landing URLs of the campaign's ads (RedTrack tracking links) — used to link it to the RedTrack campaign. */
  urls?: string[];
};

/** Group ad landing URLs by campaign id. */
const groupUrls = (rows: { campaign: string; url: string }[]) => {
  const m = new Map<string, Set<string>>();
  for (const r of rows) if (r.url) m.set(r.campaign, (m.get(r.campaign) ?? new Set()).add(r.url));
  return m;
};

type Connector = {
  test: (c: Credentials) => Promise<TestResult>;
  fetchSpend: (c: Credentials, r: DateRange) => Promise<SpendRow[]>;
  /** Per-campaign spend for the period (sources that support it). */
  campaigns?: (c: Credentials, r: DateRange) => Promise<SourceCampaign[]>;
  /** Spend per campaign per day (used to take ignored campaigns out of the dashboard). */
  campaignDaily?: (c: Credentials, r: DateRange) => Promise<CampaignDay[]>;
};

export type CampaignDay = { id: string; date: string; spend: number; clicks: number };

const today = () => new Date().toISOString().slice(0, 10);

/* ---------------------------------- Taboola --------------------------------- */
const tbTokens = new Map<string, { token: string; expires: number }>();

export async function taboolaToken(c: Credentials) {
  const cached = tbTokens.get(c.clientId);
  if (cached && cached.expires > Date.now()) return cached.token;
  const r = await http<{ access_token: string; expires_in?: number }>("https://backstage.taboola.com/backstage/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: c.clientId,
      client_secret: c.clientSecret,
      grant_type: "client_credentials",
    }),
  });
  tbTokens.set(c.clientId, { token: r.access_token, expires: Date.now() + ((r.expires_in ?? 3600) - 120) * 1000 });
  return r.access_token;
}

const taboola: Connector = {
  async campaigns(c, range) {
    const token = await taboolaToken(c);
    const qs = new URLSearchParams({ start_date: range.from, end_date: range.to });
    const base = `https://backstage.taboola.com/backstage/api/1.0/${c.accountId}/reports`;
    const [r, items, camps] = await Promise.all([
      http<{ results: Record<string, unknown>[] }>(`${base}/campaign-summary/dimensions/campaign_breakdown?${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
      http<{ results: Record<string, unknown>[] }>(`${base}/top-campaign-content/dimensions/item_breakdown?${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => ({ results: [] as Record<string, unknown>[] })),
      // Campaign objects carry tracking_code (appended to every ad URL; usually holds the RedTrack campaign id).
      http<{ results: { id: string | number; tracking_code?: string }[] }>(
        `https://backstage.taboola.com/backstage/api/1.0/${c.accountId}/campaigns/`,
        { headers: { Authorization: `Bearer ${token}` } },
      ).catch(() => ({ results: [] as { id: string | number; tracking_code?: string }[] })),
    ]);
    const urls = groupUrls([
      ...(items.results ?? []).map((x) => ({ campaign: String(x.campaign ?? ""), url: String(x.url ?? "") })),
      ...(camps.results ?? []).map((x) => ({ campaign: String(x.id), url: String(x.tracking_code ?? "") })),
    ]);
    return (r.results ?? []).map((x) => ({
      urls: [...(urls.get(String(x.campaign ?? "")) ?? [])],
      id: String(x.campaign ?? ""),
      name: String(x.campaign_name ?? x.campaign ?? ""),
      spend: num(x.spent),
      clicks: num(x.clicks),
      conversions: num(x.cpa_actions_num),
    }));
  },
  async test(c) {
    const token = await taboolaToken(c);
    const r = await http<{ name?: string }>(
      `https://backstage.taboola.com/backstage/api/1.0/${c.accountId}/advertisers/${c.accountId}`,
      { headers: { Authorization: `Bearer ${token}` } },
    ).catch(() => ({ name: c.accountId }));
    return { ok: true, message: `Conectado (${r.name ?? c.accountId})` };
  },
  async campaignDaily(c, range) {
    const token = await taboolaToken(c);
    const qs = new URLSearchParams({ start_date: range.from, end_date: range.to });
    const r = await http<{ results: Record<string, unknown>[] }>(
      `https://backstage.taboola.com/backstage/api/1.0/${c.accountId}/reports/campaign-summary/dimensions/campaign_day_breakdown?${qs}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    return (r.results ?? []).map((x) => ({
      id: String(x.campaign ?? ""),
      date: String(x.date ?? range.from).slice(0, 10),
      spend: num(x.spent),
      clicks: num(x.clicks),
    }));
  },
  async fetchSpend(c, range) {
    const token = await taboolaToken(c);
    const qs = new URLSearchParams({ start_date: range.from, end_date: range.to });
    const r = await http<{ results: { date: string; spent: number; clicks: number; impressions: number }[] }>(
      `https://backstage.taboola.com/backstage/api/1.0/${c.accountId}/reports/campaign-summary/dimensions/day?${qs}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    return r.results.map((x) => ({
      date: x.date.slice(0, 10),
      platform: "taboola",
      spend: num(x.spent),
      clicks: num(x.clicks),
      impressions: num(x.impressions),
    }));
  },
};

/* --------------------------------- Outbrain --------------------------------- */
// Amplify API. The login call is heavily rate-limited by Outbrain, so the 30-day token is kept
// (memory + encrypted store) and reused; a fresh login only happens when it expires or is rejected.
const OB = process.env.OUTBRAIN_API_BASE || "https://api.outbrain.com/amplify/v0.1";
const obMemory = new Map<string, { token: string; expires: number }>();
const obKey = (c: Credentials) => `outbrain:${createHash("sha1").update(`${c.username}:${c.password}`).digest("hex").slice(0, 16)}`;
const obFail = (msg: string) => Object.assign(new Error(msg), { friendly: true });

async function outbrainLogin(c: Credentials) {
  if (!c.username || !c.password) throw obFail("preencha usuário e senha (os mesmos do painel Amplify) ou cole o token");
  const res = await fetch(`${OB}/login`, {
    headers: { Authorization: `Basic ${Buffer.from(`${c.username}:${c.password}`).toString("base64")}` },
    cache: "no-store",
  });
  if (res.status === 401 || res.status === 403)
    throw obFail("usuário ou senha recusados no login da API (use o login do Amplify; se a conta usa login Google/SSO ou 2FA, peça ao gerente da Outbrain a liberação da API e cole o token)");
  if (res.status === 429) throw obFail("a Outbrain limita logins por hora; tentando de novo em alguns minutos");
  if (!res.ok) throw new Error(`${res.status} login Outbrain`);
  const body = (await res.json().catch(() => ({}))) as Record<string, string>;
  const token = body["OB-TOKEN-V1"] ?? res.headers.get("OB-TOKEN-V1") ?? "";
  if (!token) throw obFail("login aceito, mas a Outbrain não devolveu o token");
  return token;
}

async function outbrainToken(c: Credentials, fresh = false): Promise<string> {
  if (c.token && !fresh) return c.token;
  const key = obKey(c);
  if (!fresh) {
    const hit = obMemory.get(key) ?? (await getToken(key).catch(() => undefined));
    if (hit && hit.expires > Date.now()) {
      obMemory.set(key, hit);
      return hit.token;
    }
  }
  const token = await outbrainLogin(c);
  const entry = { token, expires: Date.now() + 29 * 24 * 3600_000 };
  obMemory.set(key, entry);
  await putToken(key, entry).catch(() => {});
  return token;
}

/** GET on the Amplify API; a rejected token is renewed once. */
async function obGet<T>(c: Credentials, path: string): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const token = await outbrainToken(c, attempt > 0);
    try {
      return await http<T>(`${OB}${path}`, { headers: { "OB-TOKEN-V1": token } });
    } catch (e) {
      const auth = /^401\b/.test(String((e as Error).message));
      if (!auth || attempt > 0 || (c.token && !c.username)) {
        if (auth) throw obFail("o token foi recusado (expirou?). Gere outro ou preencha usuário e senha");
        throw e;
      }
      await putToken(obKey(c), null).catch(() => {});
      obMemory.delete(obKey(c));
    }
  }
}

/** Marketer to report on: the one typed in, or the only/first one this login can see. */
async function outbrainMarketer(c: Credentials): Promise<{ id: string; name: string }> {
  const r = await obGet<{ marketers?: { id: string; name: string }[] }>(c, "/marketers");
  const list = r.marketers ?? [];
  const want = String(c.marketerId ?? "").trim();
  if (want) {
    const m = list.find((x) => x.id === want || x.name.toLowerCase() === want.toLowerCase());
    if (m) return m;
    if (!list.length) return { id: want, name: want };
    throw obFail(`Marketer ID "${want}" não existe nesse login. Disponíveis: ${list.map((x) => `${x.name} (${x.id})`).join(", ")}`);
  }
  if (!list.length) throw obFail("esse login não tem nenhuma conta (marketer) liberada");
  return list[0];
}

const obMarketerCache = new Map<string, { id: string; name: string }>();
async function marketerId(c: Credentials) {
  const k = `${obKey(c)}:${c.marketerId ?? ""}:${c.token ? "t" : ""}`;
  let m = obMarketerCache.get(k);
  if (!m) {
    m = await outbrainMarketer(c);
    obMarketerCache.set(k, m);
  }
  return m.id;
}

const outbrain: Connector = {
  async campaigns(c, range) {
    const id = await marketerId(c);
    const qs = new URLSearchParams({ from: range.from, to: range.to, limit: "500" });
    const r = await obGet<{ results?: { metadata?: { id?: string; name?: string }; metrics?: Record<string, unknown> }[] }>(
      c,
      `/reports/marketers/${id}/campaigns?${qs}`,
    );
    return (r.results ?? []).map((x) => ({
      id: String(x.metadata?.id ?? ""),
      name: String(x.metadata?.name ?? x.metadata?.id ?? ""),
      spend: num(x.metrics?.spend),
      clicks: num(x.metrics?.clicks),
      conversions: num(x.metrics?.conversions),
    }));
  },
  async test(c) {
    const m = await outbrainMarketer(c);
    return { ok: true, message: `Conectado (${m.name} · ${m.id})` };
  },
  async fetchSpend(c, range) {
    const id = await marketerId(c);
    const qs = new URLSearchParams({ from: range.from, to: range.to, breakdown: "daily", limit: "500" });
    const r = await obGet<{
      results?: { metadata: { id: string }; metrics: { spend: number; clicks: number; impressions: number } }[];
    }>(c, `/reports/marketers/${id}/periodic?${qs}`);
    return (r.results ?? []).map((x) => ({
      date: x.metadata.id.slice(0, 10),
      platform: "outbrain",
      spend: num(x.metrics.spend),
      clicks: num(x.metrics.clicks),
      impressions: num(x.metrics.impressions),
    }));
  },
};

/* ---------------------------------- MediaGo --------------------------------- */
// https://apidoc.mediago.io — the account manager issues the API token, for one account or for a client with several.
// It is exchanged for a 1-hour access token, and each exchange kills the previous one: the access token is kept, shared
// by every call and only renewed when it ends or is rejected.
const MG = process.env.MEDIAGO_API_BASE || "https://api.mediago.io";
type MgAccess = { token: string; expires: number };
type MgAccount = { id: string; name: string };
type MgDay = { id: string; name: string; date: string; spend: number; click: number; impression: number; conversion: number; status?: number };
const mgMemory = new Map<string, MgAccess>();
const mgLogin = new Map<string, Promise<MgAccess>>();
const mgFail = (m: string) => Object.assign(new Error(m), { friendly: true });
const mgApiToken = (c: Credentials) => (c.apiToken ?? "").trim().replace(/^Basic\s+/i, "");
const mgKey = (c: Credentials) => `mediago:${createHash("sha1").update(mgApiToken(c)).digest("hex").slice(0, 16)}`;
/** Client-level tokens are kept with this mark: they need the account id in every call. */
const CLIENT = "client ";

/** The API only cuts days in three time zones: the one of the store, or the closest offered. */
const mgZone = () => {
  const z = process.env.STORE_TIMEZONE || "America/New_York";
  return z.startsWith("America/") ? "est" : /^Asia\/(Shanghai|Hong_Kong|Singapore|Taipei|Macau)$/.test(z) ? "utc8" : "utc0";
};

async function mgAuthenticate(c: Credentials): Promise<MgAccess> {
  if (!mgApiToken(c)) throw mgFail("Cole o API token do MediaGo.");
  for (const [path, mark] of [
    ["/data/v1/authentication", ""],
    ["/data/v1/client/authentication", CLIENT],
  ]) {
    let res: Response;
    try {
      res = await fetch(`${MG}${path}`, {
        method: "POST",
        headers: { Authorization: `Basic ${mgApiToken(c)}`, "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
        body: "grant_type=client_credentials",
        cache: "no-store",
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      throw mgFail("O MediaGo não respondeu. Tente de novo em alguns minutos.");
    }
    const j = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
    if (res.ok && j.access_token) return { token: mark + j.access_token, expires: Date.now() + ((j.expires_in ?? 3600) - 120) * 1000 };
    if (res.status === 429) throw mgFail("Muitas consultas seguidas ao MediaGo. Espere um minuto e tente de novo.");
  }
  // An invalid token is answered with 502, so it can't be told apart from an outage.
  throw mgFail("O MediaGo recusou o token. Confira com o seu gerente de conta se o API token está certo e ativo.");
}

async function mgAccess(c: Credentials, rejected?: string): Promise<string> {
  const key = mgKey(c);
  const hit = mgMemory.get(key) ?? (await getToken(key).catch(() => undefined));
  if (hit && hit.expires > Date.now() && hit.token !== rejected) {
    mgMemory.set(key, hit);
    return hit.token;
  }
  let run = mgLogin.get(key);
  if (!run) {
    run = mgAuthenticate(c)
      .then(async (entry) => {
        mgMemory.set(key, entry);
        await putToken(key, entry).catch(() => {});
        return entry;
      })
      .finally(() => mgLogin.delete(key));
    mgLogin.set(key, run);
  }
  return (await run).token;
}

/** GET on the API. A rejected access token (another tool may have renewed it) is replaced once. */
async function mgGet<T>(c: Credentials, path: string, account?: string): Promise<T> {
  let rejected: string | undefined;
  for (;;) {
    const access = await mgAccess(c, rejected);
    let res: Response;
    try {
      res = await fetch(`${MG}${path}`, {
        headers: {
          Authorization: `Bearer ${access.replace(CLIENT, "")}`,
          "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
          ...(account ? { "Account-Id": account } : {}),
        },
        cache: "no-store",
        signal: AbortSignal.timeout(60_000),
      });
    } catch {
      throw mgFail("O MediaGo não respondeu. Tente de novo em alguns minutos.");
    }
    if ((res.status === 401 || res.status === 403) && !rejected) {
      rejected = access;
      continue;
    }
    if (res.status === 401 || res.status === 403) throw mgFail("O MediaGo recusou o acesso. Se outra ferramenta usa o mesmo token, uma derruba a outra: peça um token só para o CRM.");
    if (res.status === 429) throw new Error("429 MediaGo"); // retried by the cache
    if (res.status >= 500) throw mgFail("O MediaGo está fora do ar no momento.");
    if (!res.ok) throw mgFail(`O MediaGo não aceitou a consulta (erro ${res.status}).`);
    return (await res.json()) as T;
  }
}

/** Accounts to read: the one typed in, or every account the token reaches. */
async function mgAccounts(c: Credentials): Promise<{ accounts: MgAccount[]; client: boolean }> {
  const client = (await mgAccess(c)).startsWith(CLIENT);
  type Raw = { account_id: string | number; account_name?: string };
  const raw = client
    ? ((await mgGet<{ data?: { accounts?: Raw[] } }>(c, "/data/v1/client/accounts")).data?.accounts ?? [])
    : await mgGet<Raw[]>(c, "/manage/v1/account");
  const all = (Array.isArray(raw) ? raw : []).map((a) => ({ id: String(a.account_id), name: a.account_name || String(a.account_id) }));
  const want = (c.accountId ?? "").trim();
  if (!want) {
    if (client && !all.length) throw mgFail("Esse token não tem nenhuma conta liberada.");
    return { accounts: all, client };
  }
  const one = all.find((a) => a.id === want);
  if (!one) throw mgFail(`A conta ${want} não aparece nesse token.${all.length ? ` Disponíveis: ${all.map((a) => `${a.name} (${a.id})`).join(", ")}` : ""}`);
  return { accounts: [one], client };
}

async function mgDaysLive(c: Credentials, range: DateRange): Promise<MgDay[]> {
  const { accounts, client } = await mgAccounts(c);
  const out: MgDay[] = [];
  // An account token already means one account: only client tokens (or a chosen account) name it.
  for (const account of client || c.accountId ? accounts.map((a) => a.id) : [undefined]) {
    let got = 0;
    for (let page = 1; page <= 200; page++) {
      const qs = new URLSearchParams({ start_date: range.from, end_date: range.to, timezone: mgZone(), sort_field: "id", sort_val: "asc", page_size: "500", current_page: String(page) });
      const r = await mgGet<{ total?: number; results?: Record<string, unknown>[] }>(c, `/data/v1/report/day/list?${qs}`, account);
      if (!Array.isArray(r.results)) throw mgFail("O MediaGo respondeu num formato inesperado.");
      for (const x of r.results)
        out.push({ id: String(x.id ?? ""), name: String(x.name ?? x.id ?? ""), date: String(x.date ?? "").slice(0, 10), spend: num(x.spend), click: num(x.click), impression: num(x.impression), conversion: num(x.conversion), status: x.status === undefined ? undefined : num(x.status) });
      got += r.results.length;
      if (!r.results.length || got >= num(r.total)) break;
    }
  }
  return out;
}
/** The dashboard asks for totals, campaigns and days of the same period: one report serves all three. */
const mgDays = async (c: Credentials, range: DateRange) => (await cached(hashKey("mediago", mgKey(c), c.accountId ?? "", mgZone(), range), () => mgDaysLive(c, range))).value;

/** Landing pages of the campaigns, used only to link them to RedTrack. */
async function mgUrls(c: Credentials, ids: string[]) {
  const { accounts, client } = await mgAccounts(c);
  const rows: { campaign: string; url: string }[] = [];
  const walk = (v: unknown, campaign: string): void => {
    if (Array.isArray(v)) return v.forEach((x) => walk(x, campaign));
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    const id = o.campaign_id !== undefined ? String(o.campaign_id) : campaign;
    if (id) for (const k of ["landing_page", "utm_tracking"]) if (typeof o[k] === "string") rows.push({ campaign: id, url: o[k] as string });
    Object.values(o).forEach((x) => walk(x, id));
  };
  for (const account of client || c.accountId ? accounts.map((a) => a.id) : [undefined])
    for (let i = 0; i < ids.length; i += 50) walk(await mgGet<unknown>(c, `/manage/v1/campaign/detail?${new URLSearchParams({ campaign_ids: ids.slice(i, i + 50).join(",") })}`, account).catch(() => []), "");
  return groupUrls(rows);
}

const mediago: Connector = {
  async test(c) {
    const { accounts } = await mgAccounts(c);
    await mgDaysLive(c, { from: today(), to: today() });
    return { ok: true, message: accounts.length > 1 ? `Conectado a ${accounts.length} contas: ${accounts.map((a) => a.name).join(", ")}` : `Conectado (${accounts.map((a) => `${a.name} · ${a.id}`).join() || "MediaGo"})` };
  },
  async fetchSpend(c, range) {
    const by = new Map<string, SpendRow>();
    for (const d of await mgDays(c, range)) {
      const r = by.get(d.date) ?? { date: d.date, platform: "mediago", spend: 0, clicks: 0, impressions: 0 };
      by.set(d.date, { ...r, spend: r.spend + d.spend, clicks: (r.clicks ?? 0) + d.click, impressions: (r.impressions ?? 0) + d.impression });
    }
    return [...by.values()].sort((a, b) => a.date.localeCompare(b.date));
  },
  async campaigns(c, range) {
    const by = new Map<string, SourceCampaign>();
    for (const d of await mgDays(c, range)) {
      const r = by.get(d.id) ?? { id: d.id, name: d.name, spend: 0, clicks: 0, conversions: 0, status: d.status === undefined ? undefined : d.status === 1 ? "RUNNING" : "PAUSED" };
      by.set(d.id, { ...r, spend: r.spend + d.spend, clicks: r.clicks + d.click, conversions: r.conversions + d.conversion });
    }
    const ids = [...by.keys()].sort();
    const urls = ids.length ? (await cached(hashKey("mediago-urls", mgKey(c), c.accountId ?? "", ids), () => mgUrls(c, ids), { ttl: 60 * 60_000 }).catch(() => ({ value: new Map<string, Set<string>>() }))).value : new Map<string, Set<string>>();
    return [...by.values()].map((r) => ({ ...r, urls: [...(urls.get(r.id) ?? [])] }));
  },
  async campaignDaily(c, range) {
    return (await mgDays(c, range)).map((d) => ({ id: d.id, date: d.date, spend: d.spend, clicks: d.click }));
  },
};

/* ----------------------------------- MGID ----------------------------------- */
async function mgidAuth(c: Credentials) {
  return http<{ token: string; idAuth: number }>("https://api.mgid.com/v1/auth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ email: c.email, password: c.password }),
  });
}

const mgid: Connector = {
  async test(c) {
    const a = await mgidAuth(c);
    return { ok: true, message: `Conectado (client ${a.idAuth})` };
  },
  async fetchSpend(c, range) {
    const a = await mgidAuth(c);
    const qs = new URLSearchParams({
      token: a.token,
      dateInterval: "interval",
      startDate: range.from,
      endDate: range.to,
      timeGroup: "day",
    });
    const r = await http<Record<string, Record<string, { spent?: number; clicks?: number }>>>(
      `https://api.mgid.com/v1/goodhits/clients/${a.idAuth}/campaigns-stat?${qs}`,
    );
    const rows: SpendRow[] = [];
    // Shape: { campaignsStat: { [date]: { [campaignId]: { spent, clicks } } } } — sum per date.
    const stat = (r as unknown as { campaignsStat?: Record<string, Record<string, { spent?: number; clicks?: number }>> })
      .campaignsStat ?? {};
    for (const [date, byCampaign] of Object.entries(stat)) {
      let spend = 0;
      let clicks = 0;
      for (const v of Object.values(byCampaign)) {
        spend += num(v.spent);
        clicks += num(v.clicks);
      }
      rows.push({ date: date.slice(0, 10), platform: "mgid", spend, clicks });
    }
    return rows;
  },
};

/* --------------------------------- Meta Ads --------------------------------- */
/* -------------------------------- Revcontent -------------------------------- */
// Official spec: https://api.revcontent.io/docs/stats/api_data.json
export const RC = "https://api.revcontent.io";
const rcTokens = new Map<string, { token: string; expires: number }>();

export async function revcontentToken(c: Credentials) {
  const cached = rcTokens.get(c.clientId);
  if (cached && cached.expires > Date.now()) return cached.token;
  const r = await http<{ access_token: string; expires_in?: number }>(`${RC}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: c.clientId, client_secret: c.clientSecret }),
  }).catch((e: Error) => {
    if (/invalid_client/.test(e.message)) {
      throw new Error(
        "Client ID ou Client secret inválidos. Use os dados de Account Settings → Stats API Credentials na Revcontent.",
      );
    }
    throw e;
  });
  rcTokens.set(c.clientId, { token: r.access_token, expires: Date.now() + ((r.expires_in ?? 86_400) - 600) * 1000 });
  return r.access_token;
}

export async function rcGet<T>(c: Credentials, path: string, params: Record<string, string> = {}) {
  const qs = new URLSearchParams(params);
  return http<{ success: boolean; data: T }>(`${RC}${path}${qs.size ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${await revcontentToken(c)}`, "Content-Type": "application/json" },
  });
}

type RcPerf = { id?: string; date?: string; cost: string; clicks: string; impressions: string; conversions: string };

const revcontent: Connector & {
  campaigns: (c: Credentials, r: DateRange) => Promise<{ id: string; name: string; status: string; spend: number; clicks: number; conversions: number }[]>;
} = {
  async test(c) {
    const r = await rcGet<{ id: string }[]>(c, "/stats/api/v1.0/boosts", { limit: "1000" });
    return { ok: true, message: `Conectado (${r.data.length} campanhas)` };
  },
  async fetchSpend(c, range) {
    const r = await rcGet<RcPerf[]>(c, "/stats/api/v1.0/boosts/performance", {
      date_from: range.from,
      date_to: range.to,
      limit: "1000",
    });
    return r.data.map((x) => ({
      date: (x.date ?? range.from).slice(0, 10),
      platform: "revcontent",
      spend: num(x.cost),
      clicks: num(x.clicks),
      impressions: num(x.impressions),
      conversions: num(x.conversions),
    }));
  },
  async campaignDaily(c, range) {
    const r = await rcGet<RcPerf[]>(c, "/stats/api/v1.0/boosts/performance", {
      date_from: range.from,
      date_to: range.to,
      all_boosts: "yes",
      limit: "1000",
    });
    return r.data
      .filter((x) => x.id)
      .map((x) => ({ id: String(x.id), date: (x.date ?? range.from).slice(0, 10), spend: num(x.cost), clicks: num(x.clicks) }));
  },
  async campaigns(c, range) {
    const [perf, list, content] = await Promise.all([
      rcGet<RcPerf[]>(c, "/stats/api/v1.0/boosts/performance", {
        date_from: range.from,
        date_to: range.to,
        all_boosts: "yes",
        limit: "1000",
      }),
      rcGet<{ id: string; name: string; enabled: string; status: string }[]>(c, "/stats/api/v1.0/boosts", { limit: "1000" }),
      rcGet<{ boost_id: string; target_url: string; utm_codes?: string }[]>(c, "/stats/api/v1.0/boosts/content", {
        date_from: range.from,
        date_to: range.to,
      }).catch(() => ({ success: false, data: [] as { boost_id: string; target_url: string; utm_codes?: string }[] })),
    ]);
    const byId = new Map(list.data.map((b) => [String(b.id), b]));
    const urls = groupUrls(
      content.data.flatMap((x) => [
        { campaign: String(x.boost_id), url: String(x.target_url ?? "") },
        { campaign: String(x.boost_id), url: String(x.utm_codes ?? "") },
      ]),
    );
    // all_boosts=yes returns one row per campaign *per day*: add the days up.
    const agg = new Map<string, { spend: number; clicks: number; conversions: number }>();
    for (const x of perf.data) {
      if (!x.id) continue;
      const a = agg.get(String(x.id)) ?? { spend: 0, clicks: 0, conversions: 0 };
      a.spend += num(x.cost);
      a.clicks += num(x.clicks);
      a.conversions += num(x.conversions);
      agg.set(String(x.id), a);
    }
    return [...agg.entries()].map(([id, a]) => ({
      id,
      urls: [...(urls.get(id) ?? [])],
      name: byId.get(id)?.name ?? `Campanha ${id}`,
      status: byId.get(id)?.enabled ?? "",
      ...a,
    }));
  },
};

const meta: Connector = {
  async test(c) {
    const r = await http<{ name: string; currency: string }>(
      `https://graph.facebook.com/v23.0/${c.adAccountId}?fields=name,currency&access_token=${encodeURIComponent(c.accessToken)}`,
    );
    return { ok: true, message: `Conectado (${r.name}, ${r.currency})` };
  },
  async fetchSpend(c, range) {
    const qs = new URLSearchParams({
      fields: "spend,clicks,impressions",
      time_increment: "1",
      time_range: JSON.stringify({ since: range.from, until: range.to }),
      access_token: c.accessToken,
      limit: "500",
    });
    const r = await http<{ data: { date_start: string; spend: string; clicks: string; impressions: string }[] }>(
      `https://graph.facebook.com/v23.0/${c.adAccountId}/insights?${qs}`,
    );
    return r.data.map((x) => ({
      date: x.date_start,
      platform: "meta",
      spend: num(x.spend),
      clicks: num(x.clicks),
      impressions: num(x.impressions),
    }));
  },
};

/* -------------------------------- Google Ads -------------------------------- */
async function googleToken(c: Credentials) {
  const r = await http<{ access_token: string }>("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: c.clientId,
      client_secret: c.clientSecret,
      refresh_token: c.refreshToken,
      grant_type: "refresh_token",
    }),
  });
  return r.access_token;
}

async function gaql<T>(c: Credentials, query: string): Promise<T> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${await googleToken(c)}`,
    "developer-token": c.developerToken,
    "Content-Type": "application/json",
  };
  if (c.loginCustomerId) headers["login-customer-id"] = c.loginCustomerId.replace(/-/g, "");
  return http<T>(
    `https://googleads.googleapis.com/v21/customers/${c.customerId.replace(/-/g, "")}/googleAds:search`,
    { method: "POST", headers, body: JSON.stringify({ query }) },
  );
}

const googleads: Connector = {
  async test(c) {
    const r = await gaql<{ results?: { customer: { descriptiveName: string } }[] }>(
      c,
      "SELECT customer.descriptive_name FROM customer LIMIT 1",
    );
    return { ok: true, message: `Conectado (${r.results?.[0]?.customer.descriptiveName ?? c.customerId})` };
  },
  async fetchSpend(c, range) {
    const r = await gaql<{
      results?: { segments: { date: string }; metrics: { costMicros: string; clicks: string; impressions: string } }[];
    }>(
      c,
      `SELECT segments.date, metrics.cost_micros, metrics.clicks, metrics.impressions FROM customer WHERE segments.date BETWEEN '${range.from}' AND '${range.to}'`,
    );
    return (r.results ?? []).map((x) => ({
      date: x.segments.date,
      platform: "googleads",
      spend: num(x.metrics.costMicros) / 1_000_000,
      clicks: num(x.metrics.clicks),
      impressions: num(x.metrics.impressions),
    }));
  },
};

export { revcontent };

export const TRAFFIC_CONNECTORS: Record<string, Connector> = {
  taboola,
  outbrain,
  mediago,
  mgid,
  revcontent,
  meta,
  googleads,
};
