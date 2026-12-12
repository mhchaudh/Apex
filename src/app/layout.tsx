import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { connection } from "next/server";
import { SeasonProvider } from "@/components/preview/season-provider";
import { loadSeasonCatalog } from "@/lib/seasons/catalog";
import { AppShell } from "@/components/shell/app-shell";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-sans/latin-700.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow-condensed/latin-700-italic.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "APEX · Formula 1 companion", template: "%s · APEX" },
  description: "A personal Formula 1 analytics and AI companion.",
};

export const viewport: Viewport = {
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection();
  const catalog = await loadSeasonCatalog();
  return (
    <html lang="en" className="dark antialiased">
      <body>
        <SeasonProvider initialCatalog={catalog}>
          <AppShell>{children}</AppShell>
        </SeasonProvider>
      </body>
    </html>
  );
}
