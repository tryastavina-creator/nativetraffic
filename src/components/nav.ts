import { Bell, ChartNoAxesColumn, ClipboardCheck, CreditCard, Eye, Images, Kanban, LayoutDashboard, Mail, MousePointerClick, PackagePlus, Plug, Route, Settings, ShieldCheck, Sparkles, Store, Users, type LucideIcon } from "lucide-react";

/** Every page of the CRM, by what the operation does. The menu, the breadcrumb and the search all read from here. */
export type Leaf = { href: string; label: string; icon: LucideIcon; /** Brand mark shown instead of the icon. */ logo?: string; words?: string };
export type Section = { label: string; items: Leaf[] };

export const SECTIONS: Section[] = [
  {
    label: "Visão geral",
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard, words: "lucro receita roas inicio" },
      { href: "/sentinela", label: "Sentinela", icon: Bell, words: "alertas avisos" },
    ],
  },
  {
    label: "Loja",
    items: [
      { href: "/shopify", label: "Shopify", icon: Store, logo: "shopify", words: "conectar loja sincronizar pedidos" },
      { href: "/clientes", label: "Clientes", icon: Users, words: "recompra pedidos" },
    ],
  },
  {
    label: "Aquisição",
    items: [
      { href: "/trafego", label: "Tráfego", icon: ChartNoAxesColumn, words: "campanhas native ads orçamento taboola revcontent" },
      { href: "/redtrack", label: "RedTrack", icon: Route, logo: "redtrack", words: "tracker cliques conversoes landing oferta pais" },
      { href: "/estudio", label: "Estúdio de anúncios", icon: Sparkles, logo: "higgsfield", words: "higgsfield criar gerar anuncio imagem meta native" },
      { href: "/criativos", label: "Criativos", icon: Images, words: "imagens headlines biblioteca" },
      { href: "/spy", label: "Spy de concorrentes", icon: Eye, logo: "anstrex", words: "anstrex biblioteca de anuncios meta facebook" },
    ],
  },
  {
    label: "Ofertas",
    items: [
      { href: "/esteira", label: "Esteira de produtos", icon: Kanban, words: "cro testes" },
      { href: "/clarity", label: "Clarity", icon: MousePointerClick, logo: "clarity", words: "comportamento paginas advertorial rolagem cliques" },
    ],
  },
  {
    label: "Pós-venda",
    items: [
      { href: "/klaviyo", label: "Klaviyo", icon: Mail, logo: "klaviyo", words: "email sms fluxos campanhas carrinho" },
      { href: "/aftersell", label: "AfterSell", icon: PackagePlus, logo: "aftersell", words: "upsell oferta pos compra funil" },
    ],
  },
  {
    label: "Financeiro",
    items: [
      { href: "/whop", label: "Whop", icon: CreditCard, logo: "whop", words: "pagamentos taxas reembolsos disputas chargeback" },
      { href: "/chargeflow", label: "Chargeflow", icon: ShieldCheck, logo: "chargeflow", words: "disputas chargeback contestacao alertas" },
      { href: "/conferencia", label: "Conferência", icon: ClipboardCheck, words: "redtrack shopify tracking" },
    ],
  },
  {
    label: "Sistema",
    items: [
      { href: "/integrations", label: "Integrações", icon: Plug, words: "conectar api contas" },
      { href: "/settings", label: "Configurações", icon: Settings, words: "custos taxas frete wiio" },
    ],
  },
];

export const isOn = (href: string, path: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));

export function whereAmI(path: string) {
  for (const s of SECTIONS) for (const i of s.items) if (isOn(i.href, path)) return { section: s.label, page: i.label };
  return undefined;
}
