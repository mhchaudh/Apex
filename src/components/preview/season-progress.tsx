"use client";

import { cn } from "@/lib/utils";
import { useSeason } from "./season-provider";

export function SeasonProgress() {
  const { season } = useSeason();
  const races = season.races.filter(race => race.status !== "cancelled");
  const completed = races.filter(({ status }) => status === "completed").length;
  const total = races.length;
  if (!total) return null;

  return (
    <section aria-labelledby="season-progress-title" className="border-t pt-4">
      <h2 id="season-progress-title" className="text-sm font-semibold">Season progress</h2>
      <p className="mt-1 flex items-baseline gap-2">
        <span className="font-mono text-base font-medium">{completed} / {total}</span>
        <span className="text-xs text-muted-foreground">weekends complete</span>
      </p>
      <div
        role="progressbar"
        aria-label="Race weekends complete"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={completed}
        className="mt-2 flex gap-1"
      >
        {races.map(({ id, status }) => (
          <span
            key={id}
            className={cn("h-1.5 flex-1 rounded-full bg-muted", status === "completed" && "bg-primary")}
          />
        ))}
      </div>
    </section>
  );
}
