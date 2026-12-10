"use client";

import { StatCard } from "@/components/motorsport/stat-card";
import { usePreviewSeason } from "./preview-season";

export function SeasonStats() {
  const { season } = usePreviewSeason();
  const completed = season.races.filter((race) => race.status === "completed").length;

  return (
    <dl aria-label="Season totals" className="max-w-lg">
      <StatCard label="Race weekends" value={season.races.length} />
      <StatCard label="Rounds complete" value={`${completed} / ${season.races.length}`} />
      <StatCard label="Drivers" value={season.drivers.length} />
      <StatCard label="Teams" value={season.teams.length} />
    </dl>
  );
}
