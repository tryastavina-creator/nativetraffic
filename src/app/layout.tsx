import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { Metadata, Viewport } from "next";
import { Shell } from "@/components/Shell";
import { THEME_BG, THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "Preven Hub",
  description: "Shopify, fontes de tráfego e RedTrack em um só painel",
  appleWebApp: { capable: true, title: "Preven Hub", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: THEME_BG.dark };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${GeistSans.variable} ${GeistMono.variable}`} data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
