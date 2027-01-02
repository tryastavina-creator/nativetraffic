/** Countries of the Meta ad search. The API only has commercial ads that reached the European Union or the UK; the others open Meta's own site. */
export const COUNTRIES: { id: string; label: string; api: boolean }[] = [
  ["DE", "Alemanha"], ["AT", "Áustria"], ["BE", "Bélgica"], ["ES", "Espanha"], ["FR", "França"], ["IE", "Irlanda"], ["IT", "Itália"], ["NL", "Holanda"], ["PL", "Polônia"], ["PT", "Portugal"], ["SE", "Suécia"], ["GB", "Reino Unido"],
].map(([id, label]) => ({ id, label, api: true })).concat([["US", "Estados Unidos"], ["CA", "Canadá"], ["AU", "Austrália"], ["BR", "Brasil"]].map(([id, label]) => ({ id, label, api: false })));

export type LibAd = {
  id: string;
  pageId: string;
  page: string;
  text: string;
  title: string;
  start: string;
  stop?: string;
  days: number;
  platforms: string[];
  /** People reached in the EU over the ad's life. */
  reach?: number;
};

export const libraryUrl = (q: string, country: string, active = true) =>
  `https://www.facebook.com/ads/library/?${new URLSearchParams({ active_status: active ? "active" : "all", ad_type: "all", country, media_type: "all", q, search_type: "keyword_unordered" })}`;
export const adUrl = (id: string) => `https://www.facebook.com/ads/library/?id=${id}`;
