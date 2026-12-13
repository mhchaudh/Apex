"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { previewSeasons } from "@/data/preview-seasons";
import type { SeasonCatalog, SeasonView } from "@/data/seasons";
import { SeasonSelector } from "@/components/motorsport/season-selector";

const retryInterval = 60_000;

type SeasonSelection = {
  season: SeasonView;
  seasons: SeasonView[];
  evaluatedAt: number;
  selectSeason: (id: string) => void;
};

const SeasonContext = createContext<SeasonSelection | null>(null);

export function SeasonProvider({ children, initialCatalog }: { children: ReactNode; initialCatalog: SeasonCatalog | null }) {
  const [catalog, setCatalog] = useState(initialCatalog);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const seasons = catalog?.seasons ?? previewSeasons;
  const primary = seasons.find(season => season.id === catalog?.primaryId) ?? seasons[0];
  const season = seasons.find(season => season.id === selectedId) ?? primary;

  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    let inFlight = false;

    function schedule(refreshAt: number) {
      window.clearTimeout(timer);
      timer = window.setTimeout(refresh, Math.max(1000, refreshAt - Date.now()));
    }

    async function refresh() {
      if (controller.signal.aborted || inFlight) return;
      inFlight = true;
      let next = Date.now() + retryInterval;
      try {
        const response = await fetch("/api/seasons", { signal: controller.signal });
        if (response.ok && !controller.signal.aborted) {
          const updated: SeasonCatalog = await response.json();
          if (controller.signal.aborted) return;
          setCatalog(updated);
          setSelectedId(id => updated.seasons.some(season => season.id === id) ? id : null);
          next = updated.refreshAt > Date.now() ? updated.refreshAt : next;
        }
      } catch {
        // An unavailable refresh leaves the last catalog and the user's selection visible.
      } finally {
        inFlight = false;
        if (!controller.signal.aborted) schedule(next);
      }
    }

    function refreshWhenVisible() {
      if (document.visibilityState === "visible") void refresh();
    }

    schedule(initialCatalog?.refreshAt ?? Date.now() + retryInterval);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [initialCatalog]);

  return (
    <SeasonContext value={{ season, seasons, evaluatedAt: catalog?.evaluatedAt ?? 0, selectSeason: id => setSelectedId(id === primary.id ? null : id) }}>
      {children}
    </SeasonContext>
  );
}

export function useSeason() {
  const selection = useContext(SeasonContext);
  if (!selection) throw new Error("SeasonProvider is missing");
  return selection;
}

export function GlobalSeasonSelector() {
  const { season, seasons, selectSeason } = useSeason();
  return <SeasonSelector seasons={seasons} value={season.id} onChange={selectSeason} />;
}

export function SeasonSource() {
  const { season } = useSeason();
  return (
    <span className="justify-self-end text-xs text-muted-foreground">
      {season.source === "demo" ? "Demo data" : "F1 data"}
    </span>
  );
}
