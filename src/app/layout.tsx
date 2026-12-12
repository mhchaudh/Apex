import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { PreviewSeasonProvider } from "@/components/preview/preview-season";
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

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark antialiased">
      <body>
        <PreviewSeasonProvider>
          <AppShell>{children}</AppShell>
        </PreviewSeasonProvider>
      </body>
    </html>
  );
}
