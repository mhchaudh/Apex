"use client";

import { cn } from "@/lib/utils";
import { usePreviewSeason } from "./preview-season";

export function SeasonProgress() {
  const { season } = usePreviewSeason();
  const completed = season.races.filter(({ status }) => status === "completed").length;
  const total = season.races.length;

  return (
    <section aria-labelledby="season-progress-title" className="border-t pt-4">
      <h2 id="season-progress-title" className="text-base font-semibold">Season progress</h2>
      <p className="mt-3 flex items-baseline gap-2">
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
        {season.races.map(({ id, status }) => (
          <span
            key={id}
            className={cn("h-1 flex-1 bg-muted", status === "completed" && "bg-primary")}
          />
        ))}
      </div>
    </section>
  );
}
