"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CarArtwork } from "@/components/motorsport/car-artwork";
import { DriverCard, TeamCard } from "@/components/motorsport/grid-cards";
import { CircuitArtwork, FeaturedRace, RaceCard } from "@/components/motorsport/race-card";
import { EmptyState } from "@/components/ui/empty-state";
import { usePreviewSeason } from "./preview-season";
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

export function HomeOverview() {
  const { season } = usePreviewSeason();
  const upcoming = season.races.filter((race) => race.status === "upcoming");
  const nextRace = upcoming[0];
  const leaders = season.drivers.toSorted((a, b) => b.points - a.points).slice(0, 3);
  const leadingTeam = leaders[0]?.team;

  return (
    <div className="grid items-start gap-x-8 gap-y-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="lg:col-start-1 lg:row-span-2">
        {nextRace ? (
          <FeaturedRace race={nextRace} />
        ) : (
          <EmptyState
            title="Season complete"
            description="All rounds in this demo season are complete."
          />
        )}
      </div>

      <div className="lg:col-start-2 lg:row-start-1">
        <PreviewList
          title={nextRace ? "Upcoming rounds" : "Completed rounds"}
          link={{ href: "/calendar", label: "Full calendar" }}
        >
          {(nextRace ? upcoming : season.races).slice(0, 3).map((race) => (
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

      <div className="lg:col-start-1 lg:row-start-3">
        <PreviewList
          title="Driver standings"
          link={{ href: "/standings", label: "Full standings" }}
        >
          {leaders.map((driver, index) => (
            <DriverCard key={driver.id} driver={driver} rank={index + 1} className={listRow} />
          ))}
        </PreviewList>
      </div>

      {leadingTeam && (
        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-2">
          <PreviewList title="Grid spotlight" link={{ href: "/grid", label: "Full grid" }}>
            <figure>
              <CarArtwork team={leadingTeam} />
              <figcaption className="mt-2 text-base font-semibold">{leadingTeam.name}</figcaption>
            </figure>
          </PreviewList>
        </div>
      )}
    </div>
  );
}

export function CalendarOverview() {
  const { season } = usePreviewSeason();
  const upcoming = season.races.filter((race) => race.status === "upcoming");
  const completed = season.races.filter((race) => race.status === "completed");
  const illustratedRace = season.races.find((race) => race.circuitArtwork);

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
      <div className="space-y-8">
        {upcoming.length ? (
          <PreviewList title="Upcoming rounds">
            {upcoming.map((race) => <RaceCard key={race.id} race={race} className={listRow} />)}
          </PreviewList>
        ) : (
          <EmptyState
            title="No upcoming rounds"
            description="The selected demo season is complete."
          />
        )}

        <PreviewList title="Completed rounds">
          {completed.map((race) => <RaceCard key={race.id} race={race} className={listRow} />)}
        </PreviewList>
      </div>

      {illustratedRace && (
        <aside aria-label={illustratedRace.circuit}>
          <CircuitArtwork race={illustratedRace} />
        </aside>
      )}
    </div>
  );
}

export function StandingsOverview() {
  const { season } = usePreviewSeason();
  const drivers = season.drivers.toSorted((a, b) => b.points - a.points);
  const teams = season.teams.map((team) => {
    const members = drivers.filter((driver) => driver.team.id === team.id);
    const points = members.reduce((total, driver) => total + driver.points, 0);
    return { team, members, points };
  }).sort((a, b) => b.points - a.points);

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <PreviewList title="Drivers">
        {drivers.map((driver, index) => (
          <DriverCard key={driver.id} driver={driver} rank={index + 1} className={listRow} />
        ))}
      </PreviewList>

      <PreviewList title="Teams">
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
  const { season } = usePreviewSeason();

  return (
    <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
      {season.teams.map((team) => {
        const drivers = season.drivers.filter((driver) => driver.team.id === team.id);

        return (
          <section key={team.id} aria-label={team.name}>
            <CarArtwork team={team} />
            <TeamCard
              team={team}
              detail={`${drivers.length} drivers`}
              heading="h2"
              className={`${listRow} mt-2 border-t-0`}
            />
            {drivers.map((driver) => (
              <DriverCard
                key={driver.id}
                driver={driver}
                className={listRow}
                showTeam={false}
              />
            ))}
          </section>
        );
      })}
    </div>
  );
}
