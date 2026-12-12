"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { TeamCar } from "@/components/motorsport/team-artwork";
import { DriverCard, TeamCard } from "@/components/motorsport/grid-cards";
import { FeaturedRace, RaceCard } from "@/components/motorsport/race-card";
import { EmptyState } from "@/components/ui/empty-state";
import type { Driver, SeasonView } from "@/data/seasons";
import { useSeason } from "./season-provider";
import { SeasonProgress } from "./season-progress";

const listRow = "rounded-none border-x-0 border-b-0 bg-transparent px-0";

function PreviewList({
  title,
  link,
  children,
}: {
  title: string;
  link?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <section aria-label={title}>
      <div className="flex min-h-9 items-center justify-between gap-3 pb-2">
        <h2 className="text-lg leading-tight font-bold tracking-tight">{title}</h2>
        {link && (
          <Link
            href={link.href}
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-sm text-xs font-medium text-muted-foreground transition-colors hover:text-primary focus-visible:outline-offset-0"
          >
            {link.label}
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </Link>
        )}
      </div>
      <div>{children}</div>
    </section>
  );
}

function rankedDrivers(season: SeasonView) {
  return season.drivers.filter((driver): driver is Driver & { points: number } => driver.points !== null)
    .sort((left, right) => season.source === "demo" ? right.points - left.points :
      (left.position ?? Infinity) - (right.position ?? Infinity));
}

function CalendarOnly() {
  return (
    <section className="space-y-2">
      <EmptyState title="Calendar available" description="Championship data will appear as it is published." />
      <Link href="/calendar" className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">
        View calendar <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </section>
  );
}

export function HomeOverview() {
  const { season } = useSeason();
  const upcoming = season.races.filter(race => race.status === "in-progress" || race.status === "upcoming");
  const nextRace = upcoming[0];
  const latestRace = season.races.findLast(race => race.status === "completed");
  const feature = nextRace ?? latestRace;
  const leaders = rankedDrivers(season).slice(0, 3);

  return (
    <div className="grid items-start gap-x-8 gap-y-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-stretch">
      {feature ? (
        <FeaturedRace race={feature} />
      ) : (
        <EmptyState
          title="No race to feature"
          description="Check the calendar for published rounds."
        />
      )}

      <div className="space-y-6">
        <div>
          <PreviewList
            title={nextRace ? "Upcoming rounds" : "Recent rounds"}
            link={{ href: "/calendar", label: "Full calendar" }}
          >
            {(nextRace ? upcoming : season.races.toReversed()).slice(0, 3).map((race) => (
              <RaceCard
                key={race.id}
                race={race}
                className={listRow}
                featured={race.id === nextRace?.id}
              />
            ))}
          </PreviewList>
          <SeasonProgress />
        </div>

        {leaders.length > 0 && (
          <PreviewList title="Driver standings" link={{ href: "/standings", label: "Full standings" }}>
            {leaders.map((driver, index) => (
              <DriverCard
                key={driver.id}
                driver={driver}
                rank={driver.position === undefined ? index + 1 : driver.position}
                className={listRow}
              />
            ))}
          </PreviewList>
        )}
      </div>
    </div>
  );
}

export function CalendarOverview() {
  const { season } = useSeason();
  const groups = [
    { title: "Race weekends underway", status: "in-progress" },
    { title: "Upcoming rounds", status: "upcoming" },
    { title: "Completed rounds", status: "completed" },
    { title: "Rounds without published results", status: "results-unavailable" },
    { title: "Cancelled rounds", status: "cancelled" },
  ];

  if (!season.races.length) {
    return <EmptyState title="Calendar unavailable" description="No rounds have been published for this season." />;
  }

  return (
    <div className="space-y-8">
      {groups.map(({ title, status }) => {
        const races = season.races.filter(race => race.status === status);
        return races.length ? (
          <PreviewList key={status} title={title}>
            <div className="grid gap-x-10 md:grid-cols-2">
              {races.map(race => <RaceCard key={race.id} race={race} className={listRow} />)}
            </div>
          </PreviewList>
        ) : null;
      })}
    </div>
  );
}

export function StandingsOverview() {
  const { season } = useSeason();
  if (season.phase === "upcoming") return <CalendarOnly />;
  const drivers = rankedDrivers(season);
  const teams = season.teams.map(team => {
    const members = drivers.filter(driver => driver.team?.id === team.id);
    const points = season.source === "demo" ? members.reduce((total, driver) => total + driver.points, 0) : team.points;
    return { team, members, points };
  }).filter(row => row.points !== undefined).sort((left, right) => season.source === "demo"
    ? (right.points ?? 0) - (left.points ?? 0)
    : (left.team.position ?? Infinity) - (right.team.position ?? Infinity));
  if (!drivers.length && !teams.length) {
    return <EmptyState title="Standings unavailable" description="Championship standings have yet to be published." />;
  }

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <PreviewList title="Drivers">
        {!drivers.length && <p className="border-t py-3 text-sm text-muted-foreground">Driver standings unavailable.</p>}
        {drivers.map((driver, index) => (
          <DriverCard key={driver.id} driver={driver} rank={driver.position === undefined ? index + 1 : driver.position} className={listRow} />
        ))}
      </PreviewList>

      <PreviewList title="Teams">
        {!teams.length && <p className="border-t py-3 text-sm text-muted-foreground">Constructor standings unavailable.</p>}
        {teams.map(({ team, members, points }) => (
          <TeamCard
            key={team.id}
            team={team}
            detail={members.map((driver) => driver.name).join(" · ")}
            points={points}
            className={listRow}
          />
        ))}
      </PreviewList>
    </div>
  );
}

export function GridOverview() {
  const { season } = useSeason();

  if (season.phase === "upcoming") return <CalendarOnly />;
  if (!season.teams.length && !season.drivers.length) {
    return <EmptyState title="Grid unavailable" description="Driver and team data have yet to be published." />;
  }
  const unassigned = season.drivers.filter(driver => !driver.team);
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap justify-center gap-6 sm:gap-y-8">
        {season.teams.map((team) => {
          const drivers = season.drivers.filter((driver) => driver.team?.id === team.id);

          return (
            <section key={team.id} aria-label={team.name} className="team-grid-item min-w-0">
              <TeamCar team={team} />
              <TeamCard
                team={team}
                detail={`${drivers.length} drivers`}
                heading="h2"
                className={`${listRow} mt-2 border-t-0`}
              />
              {drivers.map((driver) => (
                <DriverCard key={driver.id} driver={driver} className={listRow} showTeam={false} />
              ))}
            </section>
          );
        })}
      </div>
      {!!unassigned.length && (
        <PreviewList title="Drivers without a confirmed team">
          {unassigned.map(driver => <DriverCard key={driver.id} driver={driver} className={listRow} showTeam={false} />)}
        </PreviewList>
      )}
    </div>
  );
}
