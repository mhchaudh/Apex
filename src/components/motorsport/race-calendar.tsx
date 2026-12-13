"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { ArrowRight } from "lucide-react";
import type { Race } from "@/data/seasons";
import { useSeason } from "@/components/preview/season-provider";
import { CircuitTrace } from "./race-card";
import { SessionCountdown, sessionNames } from "./session-countdown";
import { EmptyState } from "@/components/ui/empty-state";

const statuses = {
  upcoming: "Upcoming", "in-progress": "Weekend underway", completed: "Completed",
  "results-unavailable": "Results unavailable", cancelled: "Cancelled",
};
const codes: Record<string, string> = {
  Australia: "AU", China: "CN", Japan: "JP", Bahrain: "BH", "Saudi Arabia": "SA", USA: "US",
  "United States": "US", Canada: "CA", Monaco: "MC", Spain: "ES", Austria: "AT", UK: "GB",
  "United Kingdom": "GB", Belgium: "BE", Hungary: "HU", Netherlands: "NL", Italy: "IT",
  Azerbaijan: "AZ", Singapore: "SG", Mexico: "MX", Brazil: "BR", Qatar: "QA",
  UAE: "AE", "United Arab Emirates": "AE", Malaysia: "MY", Portugal: "PT", Turkey: "TR", Türkiye: "TR",
};
const subscribe = () => () => {};
const localZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

function RaceCountry({ race }: { race: Race }) {
  const country = race.country;
  const code = country && Object.hasOwn(codes, country) ? codes[country] : null;
  const flag = code && String.fromCodePoint(...Array.from(code, letter => letter.charCodeAt(0) + 127397));
  return country && <span>{flag && <span aria-hidden="true" className="mr-1.5">{flag}</span>}{country}</span>;
}

function isSprintWeekend(race: Race) {
  return race.sessions?.some(session => session.kind === "sprint" && !session.cancelled);
}

function RaceMeta({ race }: { race: Race }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {race.round !== null && <span className="font-mono">Round {race.round}</span>}
      <RaceCountry race={race} />
      <span>{race.days} {race.month}</span>
      {isSprintWeekend(race) && <span className="font-semibold text-primary">Sprint weekend</span>}
    </div>
  );
}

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

export function WeekendOverview({ seasonId, raceId }: { seasonId: string; raceId: string }) {
  const { seasons, selectSeason, evaluatedAt } = useSeason();
  const zone = useSyncExternalStore(subscribe, localZone, () => "UTC");
  const race = seasons.find(season => season.id === seasonId)?.races.find(race => race.id === raceId);
  const format = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short",
    hour: "2-digit", minute: "2-digit", timeZoneName: "short", timeZone: zone });
  const schedule = race?.sessions?.filter(session => session.kind !== "weekend").toSorted((a, b) =>
    (a.startsAt ?? a.date ?? "9999").localeCompare(b.startsAt ?? b.date ?? "9999"));
  return (
    <div className="space-y-6">
      <Link href={race ? `/calendar#race-${race.id}` : "/calendar"} onClick={() => race && selectSeason(seasonId)}
        className="inline-flex min-h-9 items-center text-sm text-primary hover:underline">Back to calendar</Link>
      {!race ? <EmptyState title="Race weekend unavailable" description="This weekend is outside the available calendar or has been removed." /> : (
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.2fr]">
          <header className="rounded-xl border bg-card p-5 sm:p-7">
            <p className="text-sm text-primary">{statuses[race.status]}</p>
            <h1 className="my-3 text-3xl font-bold tracking-tight">{race.name}</h1>
            <RaceMeta race={race} />
            {race.circuit && <p className="mt-3 text-sm text-muted-foreground">{race.circuit}</p>}
            <CircuitTrace race={race} className="mx-auto mt-5 h-32 w-full max-w-56 text-primary" />
          </header>
          <section aria-labelledby="weekend-sessions" className="space-y-4 rounded-xl border bg-card p-5 sm:p-7">
            <h2 id="weekend-sessions" className="text-xl font-bold">Session schedule</h2>
            {race.status === "cancelled" ? <p className="text-muted-foreground">This weekend was cancelled.</p> : (
              <>
                {schedule?.length ? (
                  <ul className="divide-y border-y">
                    {schedule.map(session => (
                      <li key={session.kind} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3 text-sm">
                        <span className="font-semibold">{sessionNames[session.kind] ?? session.kind}</span>
                        {session.cancelled ? <span className="text-muted-foreground">Cancelled</span> : session.startsAt ? <time dateTime={session.startsAt} className="text-muted-foreground">
                          {format.format(new Date(session.startsAt))}
                        </time> : <span className="text-muted-foreground">{session.date ? `${session.date} · ` : ""}Time unconfirmed</span>}
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-muted-foreground">Session times have yet to be published.</p>}
                {(race.status === "upcoming" || race.status === "in-progress") &&
                  <SessionCountdown races={[race]} initialNow={evaluatedAt} />}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
