"use client";

import Link from "next/link";
import type { Driver, Team } from "@/data/seasons";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { DriverNumber } from "./driver-number";
import { TeamEmblem } from "./team-artwork";

type DriverCardProps = {
  driver: Driver;
  rank?: number | null;
  className?: string;
  showTeam?: boolean;
  teamHref?: string;
  href?: string;
};

function Points({ value }: { value: number }) {
  return (
    <span className="shrink-0 font-mono text-sm font-medium">
      {value} <span className="font-sans text-xs font-normal text-muted-foreground">pts</span>
    </span>
  );
}

export function DriverCard({ driver, rank, className, showTeam = true, href, teamHref }: DriverCardProps) {
  return (
    <Card className={cn("flex min-h-14 items-center gap-3 px-4 py-2.5 sm:gap-4", className)}>
      {rank != null && (
        <span className="w-6 shrink-0 font-mono text-xs font-medium text-muted-foreground">
          {String(rank).padStart(2, "0")}
        </span>
      )}

      <div className="min-w-0 flex-1">
        <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold">
          {href ? (
            <Link href={href} prefetch={false} className="min-w-0 hover:text-primary hover:underline">{driver.name}</Link>
          ) : <span className="min-w-0">{driver.name}</span>}
          <DriverNumber number={driver.number} artwork={driver.numberArtwork} colour={driver.team?.color} />
        </h3>
        {showTeam && driver.team && (
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            <TeamEmblem team={driver.team} className="size-4" />
            {teamHref ? <Link href={teamHref} prefetch={false} className="hover:text-primary hover:underline">{driver.team.name}</Link> : driver.team.name}
          </p>
        )}
      </div>

      {driver.points !== null && rank !== undefined && <Points value={driver.points} />}
    </Card>
  );
}

type TeamCardProps = {
  team: Team;
  detail: string;
  points?: number;
  className?: string;
  heading?: "h2" | "h3";
  href?: string;
};

export function TeamCard({ team, detail, points, className, heading: Heading = "h3", href }: TeamCardProps) {
  return (
    <Card className={cn("flex min-h-14 items-center gap-3 px-4 py-2.5", className)}>
      <TeamEmblem team={team} />
      <div className="min-w-0 flex-1">
        <Heading className={Heading === "h2" ? "text-xl font-bold tracking-tight" : "text-sm font-semibold"}>
          {href ? <Link href={href} prefetch={false} className="hover:text-primary hover:underline">{team.name}</Link> : team.name}
        </Heading>
        <p className="mt-0.5 text-xs text-muted-foreground">{detail}</p>
      </div>
      {points !== undefined && <Points value={points} />}
    </Card>
  );
}
