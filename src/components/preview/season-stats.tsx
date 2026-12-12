"use client";

import { StatCard } from "@/components/motorsport/stat-card";
import { useSeason } from "./season-provider";

export function SeasonStats() {
  const { season } = useSeason();
  const completed = season.races.filter((race) => race.status === "completed").length;

  return (
    <dl aria-label="Season totals" className="max-w-lg">
      <StatCard label="Race weekends" value={season.races.length} />
      <StatCard label="Rounds complete" value={`${completed} / ${season.races.length}`} />
      {season.drivers.length > 0 && <StatCard label="Drivers" value={season.drivers.length} />}
      {season.teams.length > 0 && <StatCard label="Teams" value={season.teams.length} />}
    </dl>
  );
}
