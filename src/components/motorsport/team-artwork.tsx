"use client";

import { useState } from "react";
import Image from "next/image";
import type { Team } from "@/data/seasons";
import { cn } from "@/lib/utils";

export function TeamEmblem({ team, className }: { team: Team; className?: string }) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const src = team.logoArtwork;

  if (!src || failedSrc === src) {
    return team.color ? (
      <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: team.color }} />
    ) : null;
  }

  return (
    <span className={cn("relative size-7 shrink-0", className)}>
      <Image
        src={src}
        alt=""
        fill
        unoptimized
        onError={() => setFailedSrc(src)}
        className="object-contain"
      />
    </span>
  );
}

export function TeamCar({ team }: { team: Team }) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const src = team.carArtwork;

  return (
    <div className="team-car-plate relative grid aspect-[2.15/1] w-full place-items-center overflow-hidden">
      {src && failedSrc !== src ? (
        <Image
          src={src}
          alt={`${team.name} car, side view`}
          fill
          unoptimized
          onError={() => setFailedSrc(src)}
          className="object-contain px-4 sm:px-6"
        />
      ) : (
        <p className="text-sm text-muted-foreground">Car image unavailable</p>
      )}
    </div>
  );
}
