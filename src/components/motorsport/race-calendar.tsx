"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { isSprintWeekend, RaceCountry, statuses } from "./race-meta";
import { useSeason } from "@/components/preview/season-provider";
import { CircuitTrace } from "./race-card";
import { SessionCountdown } from "./session-countdown";
import { EmptyState } from "@/components/ui/empty-state";

export function RaceCalendar() {
  const { season, evaluatedAt } = useSeason();
  const next = season.races.find(race => race.status === "upcoming");
  if (!season.races.length) return <EmptyState title="Calendar unavailable" description="No rounds have been published." />;
  return (
    <ol className="divide-y border-y">
      {season.races.map(race => {
        const featured = race.id === next?.id;
        const highlighted = featured || race.status === "in-progress";
        return (
          <li key={race.id} id={`race-${race.id}`} className="scroll-mt-20 target:bg-muted/40">
            <Link href={`/calendar/${season.id}/${race.id}`} prefetch={false}
              className="group grid grid-cols-[3.5rem_minmax(0,1fr)_3rem_0.875rem] items-center gap-x-2.5 px-1 py-4 transition-colors hover:bg-muted/30 focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-primary sm:grid-cols-[6rem_minmax(0,1fr)_5.5rem_9rem_1rem] sm:gap-x-5 sm:px-3 sm:py-5">
              <div className="col-start-1 row-span-2 row-start-1 font-mono sm:row-span-1">
                {race.round !== null && (
                  <div className={`text-lg font-medium sm:text-xl ${highlighted ? "text-primary" : "text-foreground"}`}>
                    <span className="sr-only">Round </span>{String(race.round).padStart(2, "0")}
                  </div>
                )}
                <div className="text-[0.6875rem] leading-snug text-muted-foreground sm:text-xs">{race.days} {race.month}</div>
              </div>
              <div className="col-start-2 row-start-1 min-w-0">
                <div className="text-xs text-muted-foreground"><RaceCountry race={race} /></div>
                <h2 className="font-display text-2xl leading-none font-semibold tracking-wide group-hover:text-primary sm:text-3xl">
                  {race.name}
                </h2>
              </div>
              <div className="col-start-3 row-span-2 row-start-1 sm:row-span-1">
                <CircuitTrace race={race} className={`h-9 w-full sm:h-12 ${highlighted ? "text-primary" : "text-muted-foreground"}`} />
              </div>
              <div className="col-start-2 row-start-2 mt-1 flex flex-wrap gap-x-2 text-xs sm:col-start-4 sm:row-start-1 sm:mt-0 sm:flex-col sm:gap-y-1">
                <span className={highlighted ? "font-semibold text-primary" : "text-muted-foreground"}>
                  {featured ? "Next Grand Prix" : statuses[race.status]}
                </span>
                {isSprintWeekend(race) && <span className="text-muted-foreground">Sprint weekend</span>}
              </div>
              <ArrowRight aria-hidden="true" className="col-start-4 row-span-2 row-start-1 size-3.5 text-muted-foreground transition-colors group-hover:text-primary sm:col-start-5 sm:row-span-1 sm:size-4" />
            </Link>
            {featured && (
              <div className="px-1 pb-4 pl-[4.375rem] sm:px-3 sm:pl-[8rem]">
                <SessionCountdown races={[race]} initialNow={evaluatedAt} compact />
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
