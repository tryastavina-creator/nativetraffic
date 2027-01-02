/** Options and prompts of the ad studio, shared by server and page. No server-only imports here. */

export type Pipeline = "native" | "meta";

type Angle = { id: string; label: string; hint: string; prompt: string };

/** Looks that make a native image read as content instead of an ad. */
const NATIVE: Angle[] = [
  { id: "phone", label: "Foto de celular", hint: "Parece tirada em casa", prompt: "A candid smartphone photo taken at home by a family member, slightly imperfect framing, natural light, unposed and unedited." },
  { id: "use", label: "Produto em uso", hint: "Close de quem está usando", prompt: "A close-up of the product being used exactly as intended by an ordinary person, the product sharp and filling a good part of the frame." },
  { id: "hand", label: "Na mão", hint: "Mostra o tamanho real", prompt: "The product held in an ordinary person's hand so its real size is obvious, simple home background slightly out of focus." },
  { id: "news", label: "Reportagem", hint: "Cara de notícia", prompt: "A documentary news-feature photograph in a real home, neutral colors, credible and serious, like a picture in a newspaper article." },
  { id: "emotion", label: "Emoção", hint: "Rosto que prende o olhar", prompt: "A tight portrait of an ordinary person with a strong, genuine emotion, the product clearly visible with them." },
  { id: "curious", label: "Curiosidade", hint: "Faz querer entender", prompt: "An unusual but truthful arrangement or viewpoint of the product on an everyday surface that makes the viewer wonder what it is, the product fully recognizable." },
];

/** Selling ideas for an ad with words on the image. */
const META: Angle[] = [
  { id: "benefit", label: "Benefício", hint: "O que muda no dia a dia", prompt: "Lead with the single most useful everyday benefit, shown in a real situation." },
  { id: "how", label: "Como funciona", hint: "Explica em poucos passos", prompt: "Explain visually how the product works or is used, in up to three short labelled steps." },
  { id: "detail", label: "Detalhes do produto", hint: "Aponta os recursos", prompt: "Hero shot of the product with two to four short callouts pointing at its real, visible features." },
  { id: "offer", label: "Oferta", hint: "Preço e chamada claros", prompt: "A clean offer layout with the product large and one clear call to action. Show a price or discount only when it is given in the brief." },
  { id: "story", label: "Estilo criador", hint: "Parece post de pessoa real", prompt: "Looks like an organic creator post: casual phone photo of the product in use with a short handwritten-style caption. No name, no quote and no star rating." },
  { id: "bold", label: "Impacto", hint: "Uma frase grande", prompt: "One bold short statement in large type with the product, high contrast, readable in one second on a phone." },
];

export const PIPELINES = {
  native: {
    label: "Native",
    where: "Taboola, Revcontent, Outbrain",
    about: "Imagem sem texto, com cara de foto real. A headline vai no anúncio.",
    angles: NATIVE,
    formats: [
      { id: "16:9", label: "Paisagem", hint: "Taboola e Outbrain" },
      { id: "4:3", label: "Clássico", hint: "Revcontent e MGID" },
      { id: "1:1", label: "Quadrado", hint: "Widgets menores" },
    ],
  },
  meta: {
    label: "Meta",
    where: "Facebook e Instagram",
    about: "Anúncio pronto, com título e texto dentro da imagem.",
    angles: META,
    formats: [
      { id: "4:5", label: "Feed", hint: "Ocupa mais tela" },
      { id: "1:1", label: "Quadrado", hint: "Feed e carrossel" },
      { id: "9:16", label: "Stories e Reels", hint: "Tela cheia" },
    ],
  },
} as const satisfies Record<Pipeline, { label: string; where: string; about: string; angles: Angle[]; formats: { id: string; label: string; hint: string }[] }>;

export const LANGUAGES = [
  ["en", "Inglês", "English"],
  ["de", "Alemão", "German"],
  ["es", "Espanhol", "Spanish"],
  ["fr", "Francês", "French"],
  ["it", "Italiano", "Italian"],
  ["pt", "Português", "Brazilian Portuguese"],
] as const;

export const MAX_ADS = 8;

const PRICE_IN: Record<string, [locale: string, from: string]> = { en: ["en-US", "From"], de: ["de-DE", "Ab"], es: ["es-ES", "Desde"], fr: ["fr-FR", "Dès"], it: ["it-IT", "Da"], pt: ["pt-BR", "A partir de"] };

/** Store price written the way the ad's language does: "€49.99", "49,99 €", "From €99" when the options differ. */
export function priceText(p: { price: number; maxPrice: number; currency: string }, language: string): string {
  if (!(p.price > 0)) return "";
  const [locale, from] = PRICE_IN[language] ?? PRICE_IN.en;
  const digits = Number.isInteger(p.price) ? 0 : 2;
  const text = new Intl.NumberFormat(locale, { style: "currency", currency: p.currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(p.price).replace(/\s/g, " ");
  return p.maxPrice > p.price ? `${from} ${text}` : text;
}

export type Brief = {
  pipeline: Pipeline;
  /** Product name, as in the store. */
  product: string;
  /** What the store says about it. */
  about?: string;
  /** Photos: Shopify addresses or ids of images saved here. */
  images: string[];
  /** Ad made here to use as the starting point. */
  like?: string;
  angles: string[];
  format: string;
  language: string;
  headline?: string;
  notes?: string;
  /** As it should read on the ad. Used only by the offer idea of Meta. */
  price?: string;
  count: number;
};

export type StudioStatus = "review" | "approved" | "live" | "discarded";
export type StudioAd = {
  id: string;
  jobId: string;
  pipeline: Pipeline;
  assetId: string;
  product: string;
  angle: string;
  format: string;
  headline?: string;
  createdAt: string;
  status: StudioStatus;
  /** Copy in the creative library (native, once approved). */
  variantId?: string;
};
export type StudioJob = {
  id: string;
  pipeline: Pipeline;
  product: string;
  angle: string;
  format: string;
  headline?: string;
  count: number;
  createdAt: string;
  status: "sending" | "waiting" | "done" | "failed";
  requestId?: string;
  usd?: number;
  /** Images asked for that didn't come. */
  missing?: number;
  error?: string;
  endpoint: string;
  body: Record<string, unknown>;
};

const HONEST =
  "Show the product exactly as in the reference photos: same shape, color, parts and branding. " +
  "Never invent reviews, customer names, star ratings, press logos, certifications, statistics, medical claims, cures, guarantees, prices or discounts that are not given above. " +
  "No before/after comparison, no wounds, no doctors or lab coats. Natural human anatomy.";

const clip = (s: string | undefined, n: number) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

/** One entry per request to Higgsfield. Native makes one image per request; Meta asks for several concepts at once. */
export function requestsFor(b: Brief, imageUrls: string[]): { angle: string; count: number; endpoint: string; body: Record<string, unknown> }[] {
  const all: Angle[] = [...PIPELINES[b.pipeline].angles];
  const angles = b.angles.map((id) => all.find((a) => a.id === id)).filter((a) => !!a);
  const language = LANGUAGES.find(([id]) => id === b.language)?.[2] ?? "English";
  const facts = [
    `Product: ${clip(b.product, 150)}.`,
    clip(b.about, 400) && `What the store says about it: ${clip(b.about, 400)}`,
    b.headline?.trim() &&
      (b.pipeline === "native"
        ? `The scene should match this headline, which is printed outside the image and must not be written in it: "${clip(b.headline, 150)}".`
        : `Headline to print on the ad: "${clip(b.headline, 150)}".`),
    b.notes?.trim() && `Direction from the advertiser: ${clip(b.notes, 600)}`,
    b.like && "The last reference image is an earlier ad that worked: keep its core idea and make a clearly new version of it.",
  ]
    .filter(Boolean)
    .join("\n");

  if (b.pipeline === "native") {
    return Array.from({ length: b.count }, (_, i) => {
      const a = angles[i % angles.length];
      const again = Math.floor(i / angles.length);
      return {
        angle: a.id,
        count: 1,
        endpoint: "marketing-studio/image/flare",
        body: {
          prompt: [
            "Create a photorealistic image for a native ad shown between news articles. It must look like editorial content, not like an ad, and the product must be recognizable within one second.",
            a.prompt,
            facts,
            again ? `This is version ${again + 1}: use a different person, place and framing.` : "",
            "Absolutely no text, captions, logos added by you, watermarks, arrows or graphic overlays.",
            HONEST,
          ]
            .filter(Boolean)
            .join("\n"),
          image_urls: imageUrls,
          aspect_ratio: b.format,
          resolution: "1k",
          quality: "high",
        },
      };
    });
  }
  return angles
    .map((a, i) => ({ a, n: Math.floor(b.count / angles.length) + (i < b.count % angles.length ? 1 : 0) }))
    .filter((x) => x.n > 0)
    .map(({ a, n }) => ({
      angle: a.id,
      count: n,
      endpoint: "higgsfield/ads-studio/v1.0",
      body: {
        prompt: [
          `Create ${n === 1 ? "one ad" : `${n} clearly different ads`} for Facebook and Instagram.`,
          a.prompt,
          facts,
          a.id === "offer" && b.price?.trim() ? `Show this price exactly as written: "${clip(b.price, 40)}". Do not add any other price, an old price or a discount.` : "",
          `All text in ${language}, short, correctly spelled and large enough to read on a phone. Keep text away from the edges.`,
          "Do not address the viewer's health, age, body or other personal traits (for example, never \"Do you have hearing loss?\"). Talk about the product.",
          HONEST,
        ]
          .filter(Boolean)
          .join("\n"),
        image_urls: imageUrls,
        language,
        aspect_ratio: b.format,
        batch_size: n,
      },
    }));
}

/** Problem with a brief in words for the user, or "" when it can be sent. */
export function briefProblem(b: Brief): string {
  const p = PIPELINES[b?.pipeline];
  if (!p) return "Escolha Native ou Meta.";
  if (!b.product?.trim()) return "Escolha o produto.";
  if (!Array.isArray(b.images) || !b.images.length) return "Adicione uma foto do produto.";
  if (!b.images.every((u) => typeof u === "string" && (/^[a-f0-9]{32}$/.test(u) || /^https:\/\/cdn\.shopify\.com\//.test(u)))) return "Foto inválida.";
  if (b.like && !/^[a-f0-9]{32}$/.test(b.like)) return "Anúncio de referência inválido.";
  if (!Array.isArray(b.angles) || !b.angles.length || !b.angles.every((a) => p.angles.some((x) => x.id === a))) return "Escolha pelo menos uma ideia.";
  if (!p.formats.some((f) => f.id === b.format)) return "Escolha o formato.";
  if (b.price && (typeof b.price !== "string" || b.price.length > 40)) return "Escreva um preço mais curto.";
  if (!Number.isInteger(b.count) || b.count < 1 || b.count > MAX_ADS) return `Crie de 1 a ${MAX_ADS} anúncios por vez.`;
  return "";
}
