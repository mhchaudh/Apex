"use client";

import { useState } from "react";
import Image from "next/image";
import type { Driver, Team } from "@/data/seasons";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { TeamEmblem } from "./team-artwork";

type DriverCardProps = {
  driver: Driver;
  rank?: number | null;
  className?: string;
  showTeam?: boolean;
};

function DriverNumber({ driver }: { driver: Driver }) {
  const [failedSrc, setFailedSrc] = useState<string>();
  if (driver.number === null) return null;
  const src = driver.numberArtwork;

  return (
    <span
      role="img"
      aria-label={`Car number ${driver.number}`}
      className="relative inline-grid h-5 w-7 shrink-0 place-items-center"
      style={{ color: driver.team?.color }}
    >
      {src && failedSrc !== src ? (
        <Image src={src} alt="" fill unoptimized onError={() => setFailedSrc(src)} className="object-contain" />
      ) : (
        <span aria-hidden="true" className="font-display text-xl leading-none font-bold italic tabular-nums">
          {driver.number}
        </span>
      )}
    </span>
  );
}

function Points({ value }: { value: number }) {
  return (
    <span className="shrink-0 font-mono text-sm font-medium">
      {value} <span className="font-sans text-xs font-normal text-muted-foreground">pts</span>
    </span>
  );
}

export function DriverCard({ driver, rank, className, showTeam = true }: DriverCardProps) {
  return (
    <Card className={cn("flex min-h-14 items-center gap-3 px-4 py-2.5 sm:gap-4", className)}>
      {rank != null && (
        <span className="w-6 shrink-0 font-mono text-xs font-medium text-muted-foreground">
          {String(rank).padStart(2, "0")}
        </span>
      )}

      <div className="min-w-0 flex-1">
        <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold">
          <span className="min-w-0">{driver.name}</span>
          <DriverNumber driver={driver} />
        </h3>
        {showTeam && driver.team && (
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            <TeamEmblem team={driver.team} className="size-4" />
            {driver.team.name}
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
};

export function TeamCard({ team, detail, points, className, heading: Heading = "h3" }: TeamCardProps) {
  return (
    <Card className={cn("flex min-h-14 items-center gap-3 px-4 py-2.5", className)}>
      <TeamEmblem team={team} />
      <div className="min-w-0 flex-1">
        <Heading className={Heading === "h2" ? "text-xl font-bold tracking-tight" : "text-sm font-semibold"}>
          {team.name}
        </Heading>
        <p className="mt-0.5 text-xs text-muted-foreground">{detail}</p>
      </div>
      {points !== undefined && <Points value={points} />}
    </Card>
  );
}
