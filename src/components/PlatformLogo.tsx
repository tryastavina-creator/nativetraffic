import { PLATFORM_COLOR } from "./format";

/** Official marks in public/logos (each brand's own site, RedTrack's site for Outbrain and Google Ads, Simple Icons for Meta and Shopify). */
const FILES: Record<string, string> = {
  taboola: "taboola.svg",
  outbrain: "outbrain.svg",
  mediago: "mediago.png",
  mgid: "mgid.png",
  revcontent: "revcontent.png",
  newsbreak: "newsbreak.png",
  meta: "meta.svg",
  googleads: "googleads.svg",
  redtrack: "redtrack.png",
  cj: "cj.png",
  shopify: "shopify.svg",
  whop: "whop.png",
  higgsfield: "higgsfield.png",
  clarity: "clarity.png",
  chargeflow: "chargeflow.png",
  anstrex: "anstrex.png",
  metalib: "meta.svg",
  klaviyo: "klaviyo.png",
  aftersell: "aftersell.png",
  wio: "wiio.svg",
  fal: "fal.png",
};
/** Files that already carry their own background. */
const FULL = new Set(["mgid", "revcontent", "newsbreak", "cj", "whop", "higgsfield", "chargeflow", "fal", "klaviyo", "aftersell"]);

/** "Revcontent · Conta 2" or "MGID" → "revcontent" / "mgid"; undefined when it is not a source we have a mark for. */
export function platformIdOf(name: string) {
  const n = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  return Object.keys(FILES).find((id) => n.startsWith(id));
}

/** Mark of a traffic source or tool. Always sits beside its name, so it is hidden from screen readers. */
export function PlatformLogo({ id, size = 20, fallback, color }: { id: string; size?: number; fallback?: string; color?: string }) {
  const file = FILES[id];
  const radius = Math.round(size * 0.26);
  if (!file) {
    // "Sem UTM", "Outros", and tools without a mark: initials, or just a dot.
    const c = color ?? PLATFORM_COLOR[id] ?? "#7d7f98";
    return (
      <span
        aria-hidden
        className="flex shrink-0 items-center justify-center font-medium"
        style={{ width: size, height: size, borderRadius: radius, background: `${c}26`, color: c, fontSize: Math.max(9, size * 0.32) }}
      >
        {fallback ?? <span className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />}
      </span>
    );
  }
  return (
    <span aria-hidden className="logo-tile flex shrink-0 items-center justify-center overflow-hidden bg-white" style={{ width: size, height: size, borderRadius: radius }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/logos/${file}`} alt="" className="object-contain" style={{ width: FULL.has(id) ? "100%" : "74%", height: FULL.has(id) ? "100%" : "74%" }} />
    </span>
  );
}
