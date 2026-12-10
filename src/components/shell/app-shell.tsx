import type { ReactNode } from "react";
import { BrandLink } from "./brand-link";
import { Navigation } from "./navigation";
import { ThemeToggle } from "./theme-toggle";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-svh">
      <a
        href="#main-content"
        className="sr-only z-50 rounded-lg bg-card px-4 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-20 border-b bg-background">
        <div className="content-width flex h-16 items-center justify-between gap-3 md:grid md:grid-cols-[1fr_auto_1fr]">
          <BrandLink />
          <div className="hidden h-full md:block"><Navigation /></div>

          <div className="flex items-center justify-end gap-2.5 sm:gap-3">
            <span className="text-xs text-muted-foreground" title="Fictional preview data">
              Demo data
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="content-width pt-6 pb-[calc(5.75rem+env(safe-area-inset-bottom))] outline-none sm:pt-8 md:pb-12"
      >
        {children}
      </main>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] md:hidden">
        <Navigation mobile />
      </div>
    </div>
  );
}
