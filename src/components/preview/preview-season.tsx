"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { previewSeasons } from "@/data/preview-seasons";
import { SeasonSelector } from "@/components/motorsport/season-selector";

const defaultSeason = previewSeasons[0];
type SeasonSelection = {
  season: (typeof previewSeasons)[number];
  selectSeason: (id: string) => void;
};

const SeasonContext = createContext<SeasonSelection | null>(null);

export function PreviewSeasonProvider({ children }: { children: ReactNode }) {
  const [season, setSeason] = useState(defaultSeason);

  function selectSeason(id: string) {
    const selected = previewSeasons.find((item) => item.id === id);
    if (selected) setSeason(selected);
  }

  return (
    <SeasonContext value={{ season, selectSeason }}>
      {children}
    </SeasonContext>
  );
}

export function usePreviewSeason() {
  const selection = useContext(SeasonContext);
  if (!selection) throw new Error("PreviewSeasonProvider is missing");
  return selection;
}

export function PreviewSeasonSelector() {
  const { season, selectSeason } = usePreviewSeason();

  return (
    <SeasonSelector
      seasons={previewSeasons}
      value={season.id}
      onChange={selectSeason}
    />
  );
}
