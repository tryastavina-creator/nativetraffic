import type { LibAd } from "../metalibShared";
import type { Credentials, TestResult } from "../types";

/** Meta Ad Library API: https://developers.facebook.com/docs/graph-api/reference/ads_archive/ */
const API = "https://graph.facebook.com/v26.0/ads_archive";
// Not asked for: ad_snapshot_url, which carries the access token inside the address.
const FIELDS = "id,page_id,page_name,ad_creative_bodies,ad_creative_link_titles,ad_delivery_start_time,ad_delivery_stop_time,publisher_platforms,eu_total_reach";

const fail = (status: number, m: string) => Object.assign(new Error(m), { friendly: true, status });

type Raw = {
  id: string;
  page_id?: string;
  page_name?: string;
  ad_creative_bodies?: string[];
  ad_creative_link_titles?: string[];
  ad_delivery_start_time?: string;
  ad_delivery_stop_time?: string;
  publisher_platforms?: string[];
  eu_total_reach?: number;
};

export async function search(c: Credentials, p: { q: string; country: string; active: boolean; after?: string; limit?: number }): Promise<{ ads: LibAd[]; after?: string }> {
  const qs = new URLSearchParams({
    search_terms: p.q,
    ad_reached_countries: JSON.stringify([p.country]),
    ad_type: "ALL",
    ad_active_status: p.active ? "ACTIVE" : "ALL",
    fields: FIELDS,
    limit: String(p.limit ?? 100),
    ...(p.after ? { after: p.after } : {}),
  });
  let res: Response;
  try {
    res = await fetch(`${API}?${qs}`, { headers: { Authorization: `Bearer ${c.accessToken?.trim()}` }, cache: "no-store", signal: AbortSignal.timeout(40_000) });
  } catch {
    throw fail(0, "A Meta não respondeu.");
  }
  const j = (await res.json().catch(() => ({}))) as { data?: Raw[]; paging?: { next?: string; cursors?: { after?: string } }; error?: { code?: number } };
  if (!res.ok || j.error) {
    const code = j.error?.code;
    if (code === 190) throw fail(401, "O token da Meta é inválido ou expirou. Gere outro.");
    if (code === 10 || code === 200) throw fail(403, "Sua conta ainda não pode usar a Biblioteca pela API. Confirme sua identidade em facebook.com/ID.");
    if (code === 613 || code === 4 || code === 17) throw fail(429, "Muitas buscas seguidas. Espere alguns minutos.");
    if (res.status >= 500) throw fail(res.status, "A Meta está fora do ar no momento.");
    throw fail(res.status, "A Meta não aceitou a busca. Tente outras palavras.");
  }
  const now = Date.now();
  return {
    ads: (j.data ?? []).map((a) => {
      const start = a.ad_delivery_start_time ?? "";
      const end = a.ad_delivery_stop_time ? Math.min(now, Date.parse(a.ad_delivery_stop_time)) : now;
      return {
        id: a.id,
        pageId: a.page_id ?? "",
        page: a.page_name ?? "Página sem nome",
        text: a.ad_creative_bodies?.[0] ?? "",
        title: a.ad_creative_link_titles?.[0] ?? "",
        start,
        stop: a.ad_delivery_stop_time,
        days: start ? Math.max(1, Math.round((end - Date.parse(start)) / 86400_000) + 1) : 0,
        platforms: (a.publisher_platforms ?? []).map((x) => x.toLowerCase()),
        reach: a.eu_total_reach,
      };
    }),
    after: j.paging?.next ? j.paging.cursors?.after : undefined,
  };
}

export async function test(c: Credentials): Promise<TestResult> {
  await search(c, { q: "wasser", country: "DE", active: true, limit: 1 });
  return { ok: true, message: "Conectado à Biblioteca de Anúncios" };
}
