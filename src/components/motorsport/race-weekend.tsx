"use client";

import { AskIntelligenceLink } from "@/components/motorsport/ask-intelligence-link";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { ArrowLeft } from "lucide-react";
import { useSeason } from "@/components/preview/season-provider";
import { EmptyState } from "@/components/ui/empty-state";
import type { RaceStrategyData } from "@/lib/strategy/stints";
import type { RaceTimelineEvent } from "@/lib/timeline/race-events";
import { CompletedRaceRecap } from "./race-recap";
import { UpcomingRacePreview } from "./upcoming-race-preview";
import { RaceTimeline } from "./race-timeline";
import { RaceStrategy } from "./race-strategy";
import { constructorProfileHref, type PodiumPlace, type Race } from "@/data/seasons";
import type { WeekendResults, WeekendWeather } from "@/lib/seasons/weekend-data";
import { DriverNumber } from "./driver-number";
import { CircuitTrace } from "./race-card";
import { isSprintWeekend, RaceCountry, statuses } from "./race-meta";
import { sessionNames } from "./session-countdown";

const sections = [
  { id: "overview", label: "Overview" },
  { id: "results", label: "Results" },
  { id: "strategy", label: "Strategy" },
  { id: "timeline", label: "Race Timeline" },
] as const;

const subscribe = () => () => {};
const localZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const serverZone = () => null;

function WeekendSchedule({ race, weather }: { race: Race; weather: WeekendWeather }) {
  const zone = useSyncExternalStore(subscribe, localZone, serverZone);
  const format = zone ? new Intl.DateTimeFormat("en-GB", {
    weekday: "short", day: "numeric", month: "short", hour: "2-digit",
    minute: "2-digit", timeZoneName: "short", timeZone: zone,
  }) : null;
  const dateOnly = new Intl.DateTimeFormat("en-GB", {
    weekday: "short", day: "numeric", month: "short", timeZone: "UTC",
  });
  // Use stable text until the browser can apply its own timezone and locale data.
  const schedule = race.sessions?.filter(session => session.kind !== "weekend").toSorted((a, b) =>
    (a.date ?? a.startsAt?.slice(0, 10) ?? "9999").localeCompare(b.date ?? b.startsAt?.slice(0, 10) ?? "9999") ||
    (a.startsAt && b.startsAt ? a.startsAt.localeCompare(b.startsAt) : 0));

  return (
    <section aria-labelledby="weekend-sessions">
      <h2 id="weekend-sessions" className="mb-3 text-lg font-semibold">Session schedule</h2>
      {race.status === "cancelled" || !schedule?.length ? (
        <p className="border-t py-3 text-sm text-muted-foreground">
          {race.status === "cancelled" ? "This weekend was cancelled." : "Session times have yet to be published."}
        </p>
      ) : (
        <ul className="divide-y border-y">
          {schedule.map(session => {
            const conditions = weather.find(row => row.kind === session.kind);
            const readings = conditions ? [
              conditions.air !== null && `Avg. air ${conditions.air}°C`,
              conditions.track !== null && `avg. track ${conditions.track}°C`,
              conditions.rain !== null && (conditions.rain ? "Rain recorded" : "No rain recorded"),
            ].filter(Boolean) : [];
            return (
              <li key={session.kind} className="py-3 text-sm">
                <div className="flex flex-wrap justify-between gap-x-5 gap-y-1">
                  <span className="font-semibold">{sessionNames[session.kind] ?? session.kind}</span>
                  {session.cancelled ? <span className="text-muted-foreground">Cancelled</span>
                    : session.startsAt ? (
                      <time dateTime={session.startsAt} className="font-mono text-xs text-muted-foreground">
                        {format ? format.format(new Date(session.startsAt)) : `${new Date(session.startsAt).toISOString().slice(0, 16).replace("T", " ")} UTC`}
                      </time>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {session.date && <><time dateTime={session.date}>{dateOnly.formatToParts(new Date(session.date)).filter(part => part.type !== "literal").map(part => part.value).join(" ")}</time> · </>}
                        Time unconfirmed
                      </span>
                    )}
                </div>
                {!session.cancelled && readings.length > 0 && (
                  <p className="mt-1 text-xs text-muted-foreground">{readings.join(" · ")}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export type WeekendPodiumPlace = PodiumPlace & { teamId?: string | null; number?: number; artwork?: string; colour?: string };

function Podium({ places, teamHref }: { places: WeekendPodiumPlace[]; teamHref: (id: string) => string }) {
  return (
    <section aria-labelledby="weekend-podium">
      <h2 id="weekend-podium" className="mb-3 text-lg font-semibold">Race podium</h2>
      {places.length ? (
        <ol className="divide-y border-y">
          {places.map(place => (
            <li key={place.position} className="flex items-center gap-3 py-3 text-sm">
              <span className="w-7 shrink-0 font-mono text-primary">P{place.position}</span>
              <DriverNumber number={place.number ?? null} artwork={place.artwork} colour={place.colour} />
              <div>
                <p className="font-semibold">{place.driver}</p>
                {place.team && (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {place.teamId ? <Link href={teamHref(place.teamId)} prefetch={false} className="hover:text-primary hover:underline">{place.team}</Link> : place.team}
                </p>
              )}
              </div>
            </li>
          ))}
        </ol>
      ) : <p className="border-t py-3 text-sm text-muted-foreground">Podium results are unavailable.</p>}
    </section>
  );
}

function Results({ rows, path, selectedSession, sessionOptions, teamHref }: {
  rows: WeekendResults;
  path: string;
  selectedSession: string;
  sessionOptions: string[];
  teamHref: (id: string) => string;
}) {
  const raceSession = selectedSession === "race" || selectedSession === "sprint";
  const sprintQualifying = selectedSession === "sprintQualifying" || selectedSession === "sprintShootout";
  const qualifying = selectedSession === "qualifying" || sprintQualifying;
  type Result = WeekendResults[number];
  type Column = { label: string; value: (row: Result) => string | number | null | undefined };
  const hasSegments = qualifying && rows.some(row => row.segments?.some(time => time !== null));
  const timing: Column[] = hasSegments
    ? [0, 1, 2].map(index => ({
      label: `${sprintQualifying ? "SQ" : "Q"}${index + 1}`,
      value: (row: Result) => row.segments?.[index],
    }))
    : [{
      label: raceSession ? "Time / gap" : "Best lap",
      value: row => raceSession
        ? row.gap ?? row.time ?? (/^\+\d+ laps?$/i.test(row.status ?? "") ? row.status : null)
        : row.time,
    }];
  if (!qualifying && !raceSession && rows.some(row => row.gap != null)) {
    timing.push({ label: "Gap", value: row => row.gap });
  }
  const raceColumns: Column[] = raceSession ? [
    {
      label: "Fastest lap",
      value: row => row.fastestLap?.timeText
        ? `${row.fastestLap.timeText}${row.fastestLap.rank === 1 ? " ★" : ""}` : null,
    },
    { label: "Grid", value: row => row.grid && row.grid > 0 ? row.grid : null },
    {
      label: "Change",
      value: row => {
        if (row.grid == null || row.grid < 1 || row.position == null || row.position < 1 ||
          !/^\d+$/.test(row.classification.trim())) return null;
        const change = row.grid - row.position;
        return change > 0 ? `+${change}` : String(change);
      },
    },
    { label: "Pts", value: row => row.points },
  ] : [];
  const columns = [
    ...timing,
    { label: "Laps", value: (row: Result) => row.laps },
    ...raceColumns,
  ].filter(column => rows.some(row => column.value(row) != null));
  const status = (row: Result) => row.status && !/^(finished|\+\d+ laps?)$/i.test(row.status) ? row.status : null;

  return (
    <section aria-labelledby="race-classification">
      <nav aria-label="Session results" className="mb-5 flex flex-wrap gap-x-4 border-b">
        {sessionOptions.map(kind => (
          <Link key={kind} href={`${path}?section=results&session=${encodeURIComponent(kind)}`}
            prefetch={false} scroll={false} aria-current={selectedSession === kind ? "page" : undefined}
            className="inline-flex min-h-10 items-center border-b-2 border-transparent text-sm text-muted-foreground hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:text-foreground">
            {sessionNames[kind] ?? kind}
          </Link>
        ))}
      </nav>
      <h2 id="race-classification" className="mb-3 text-lg font-semibold">{sessionNames[selectedSession] ?? selectedSession} classification</h2>
      {!rows.length ? <p className="border-t py-4 text-sm text-muted-foreground">Results are unavailable for this session.</p> : (
        <table className="w-full border-y text-left text-sm">
          <thead className="border-b text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="py-2 pr-3 font-medium">Pos.</th>
              <th scope="col" className="py-2 font-medium">Driver</th>
              {columns.map(column => (
                <th key={column.label} scope="col" className="hidden py-2 pl-3 text-right font-medium lg:table-cell">{column.label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map(row => (
              <tr key={`${row.id}-${row.position}`}>
                <td className="py-3 pr-3 align-top font-mono text-primary">{row.classification}</td>
                <th scope="row" className="py-3 font-semibold">
                  <div className="flex items-center gap-2">
                    <DriverNumber number={row.number} artwork={row.artwork} colour={row.colour} />
                    <div className="min-w-0">
                      {row.driver}
                      {row.team && (
                        <div className="flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
                          {row.colour && <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: row.colour }} />}
                          {row.teamId ? <Link href={teamHref(row.teamId)} prefetch={false} className="hover:text-primary hover:underline">{row.team}</Link> : row.team}
                        </div>
                      )}
                      {status(row) && <div className="text-xs font-normal text-muted-foreground">{status(row)}</div>}
                    </div>
                  </div>
                  {columns.length > 0 && (
                    <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-normal lg:hidden">
                      {columns.map(column => {
                        const value = column.value(row);
                        return value == null ? null : (
                          <div key={column.label} className="flex items-baseline gap-1">
                            <dt className="text-muted-foreground">{column.label}</dt>
                            <dd className="font-mono">{value}</dd>
                          </div>
                        );
                      })}
                    </dl>
                  )}
                </th>
                {columns.map(column => (
                  <td key={column.label} className="hidden py-3 pl-3 text-right font-mono text-xs whitespace-nowrap lg:table-cell">
                    {column.value(row) ?? "–"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function RaceWeekend({ seasonId, race, section, places, results, weather, selectedSession, sessionOptions, strategy, timeline, previewAvailable }: {
  seasonId: string;
  race: Race | undefined;
  section: string;
  places: WeekendPodiumPlace[];
  selectedSession: string;
  sessionOptions: string[];
  results: WeekendResults;
  weather: WeekendWeather;
  strategy: RaceStrategyData | null;
  timeline: RaceTimelineEvent[];
  previewAvailable: boolean;
}) {
  const { selectSeason } = useSeason();
  const path = race ? `/calendar/${seasonId}/${race.id}` : "/calendar";
  const teamHref = (id: string) => {
    const query = new URLSearchParams({ from: section === "results" ? "results" : "weekend", race: race?.id ?? "" });
    if (section === "results") query.set("session", selectedSession);
    return `${constructorProfileHref(seasonId, id)}?${query}`;
  };
  return (
    <div className="space-y-6 sm:space-y-8">
      <Link href={race ? `/calendar#race-${race.id}` : "/calendar"} onClick={() => race && selectSeason(seasonId)}
        className="inline-flex min-h-9 items-center gap-2 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft aria-hidden="true" className="size-4" /> Back to calendar
      </Link>
      {!race ? (
        <EmptyState title="Race weekend unavailable" description="This weekend is outside the available calendar or has been removed." />
      ) : (
        <>
          <header>
            <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span className="font-mono">{race.days} {race.month}</span>
              {race.round !== null && <span>Round {race.round}</span>}
              <span>{statuses[race.status]}</span>
              {isSprintWeekend(race) && <span className="text-primary">Sprint weekend</span>}
            </p>
            <h1 className="mt-2 font-display text-5xl leading-none font-bold sm:text-7xl">{race.name}</h1>
            <AskIntelligenceLink context={{ season: seasonId, race: race.id }} />
          </header>
          <nav aria-label="Race weekend sections" className="flex flex-wrap gap-x-4 border-b sm:gap-x-8">
            {(previewAvailable ? [...sections, { id: "preview", label: "Preview" }] : sections).map(item => (
              <Link key={item.id} href={item.id === "overview" ? path : `${path}?section=${item.id}`}
                prefetch={false} scroll={false} aria-current={item.id === section ? "page" : undefined}
                className="inline-flex min-h-11 items-center border-b-2 border-transparent text-sm font-semibold text-muted-foreground hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:text-foreground">
                {item.label}
              </Link>
            ))}
          </nav>
          {section === "overview" && (
            <div className="grid items-start gap-x-10 gap-y-7 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
              <div className="space-y-7">
                {(race.status === "completed" || places.length > 0) && <Podium places={places} teamHref={teamHref} />}
                {race.status === "completed" && race.round !== null && (
                  <CompletedRaceRecap key={race.id} season={seasonId} race={race.id} />
                )}
                <WeekendSchedule race={race} weather={weather} />
              </div>
              <section aria-labelledby="weekend-circuit" className="flex min-w-0 flex-col items-center border-t py-6 text-center lg:self-stretch lg:justify-center lg:py-8">
                <h2 id="weekend-circuit" className="text-lg font-semibold">{race.circuit || "Circuit"}</h2>
                <div className="mt-1 flex flex-wrap items-baseline justify-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                  {race.country ? <RaceCountry race={race} /> : race.location}
                  {race.circuitLengthKm !== undefined && <span className="font-mono text-xs">{race.circuitLengthKm.toFixed(3)} km</span>}
                </div>
                <CircuitTrace race={race} className="mt-5 h-28 w-44 max-w-full text-primary sm:h-40 sm:w-64" />
              </section>
            </div>
          )}
          {section === "preview" && previewAvailable && <UpcomingRacePreview key={race.id} season={seasonId} race={race.id} />}
          {section === "results" && <Results rows={results} path={path} selectedSession={selectedSession} sessionOptions={sessionOptions} teamHref={teamHref} />}
          {section === "strategy" && (strategy ? <RaceStrategy key={race.id} data={strategy} /> : (
            <EmptyState title="Tyre strategy unavailable" description={race.status === "completed"
              ? "OpenF1 stint data is unavailable for this race."
              : "Tyre strategy appears after a Grand Prix is complete."} />
          ))}
          {section === "timeline" && (timeline.length ? <RaceTimeline key={race.id} events={timeline} /> : (
            <EmptyState title="Race timeline unavailable" description={race.status === "completed"
              ? "Historical events are unavailable for this race." : "The timeline appears after a Grand Prix is complete."} />
          ))}
        </>
      )}
    </div>
  );
}
