"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { ArrowRight } from "lucide-react";
import type { Race } from "@/data/seasons";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";

export function CircuitTrace({ race, className }: { race: Race; className?: string }) {
  if (!race.traceArtwork) return null;
  const style = {
    "--circuit-image": `url("${race.traceArtwork}")`,
  } as CSSProperties;

  return <span aria-hidden="true" style={style} className={cn("circuit-trace", className)} />;
}

export function RaceCard({
  race, className, featured,
}: {
  race: Race;
  className?: string;
  featured?: boolean;
}) {
  return (
    <Card
      id={`race-${race.id}`}
      className={cn(
        "flex min-h-16 scroll-mt-20 items-center gap-3 px-4 py-2.5 target:bg-accent sm:gap-4",
        className,
      )}
    >
      <div className={cn("w-[4.5rem] shrink-0 font-mono font-medium", featured && "text-primary")}>
        <p className="text-base leading-tight whitespace-nowrap">{race.days}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{race.month}</p>
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-semibold">{race.name}</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {race.round !== null && <>Round {race.round} <span aria-hidden="true">·</span> </>}{race.location || race.circuit}
        </p>
      </div>
      {race.status === "cancelled" && <span className="text-xs text-muted-foreground">Cancelled</span>}
      <CircuitTrace
        race={race}
        className={cn("h-9 w-12 shrink-0 text-muted-foreground", featured && "text-primary")}
      />
    </Card>
  );
}

export function FeaturedRace({ race, seasonId }: { race: Race; seasonId: string }) {
  const [failedCover, setFailedCover] = useState<string>();
  const cover = race.coverArtwork;
  return (
    <section
      aria-labelledby="featured-race"
      className="relative isolate grid min-h-[23rem] items-end overflow-hidden rounded-2xl bg-[#17171b] text-white sm:min-h-[28rem]"
    >
      {cover && cover !== failedCover ? (
        <Image
          src={cover}
          alt=""
          onError={() => setFailedCover(cover)}
          fill
          unoptimized
          loading="eager"
          fetchPriority="high"
          className="object-cover object-center"
        />
      ) : (
        <div aria-hidden="true" className="absolute inset-0 grid place-items-center bg-[radial-gradient(ellipse_at_top_right,#3c2e30,#17171b_70%)]">
          <CircuitTrace race={race} className="h-4/5 w-4/5 -translate-y-8 text-[#ac7f7a]" />
        </div>
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-linear-to-t from-[#101014] from-8% via-[#101014]/65 via-38% to-transparent to-78%"
      />

      <div className="relative px-5 pt-24 pb-5 sm:px-8 sm:pb-7">
        <p className="inline-flex items-center gap-2 text-xs font-semibold text-[#ffd8d2]">
          <span className="size-1.5 rotate-45 bg-[#ff674e]" aria-hidden="true" />
          {race.status === "completed" ? "Latest race" : race.status === "in-progress" ? "Race weekend" : "Next race"} {race.round !== null && <><span aria-hidden="true">/</span> Round {String(race.round).padStart(2, "0")}</>}
        </p>
        <h2
          id="featured-race"
          className="mt-2 max-w-[15ch] text-[clamp(2.5rem,5.8vw,5.5rem)] leading-[0.94] font-bold tracking-[-0.065em] text-balance"
        >
          {race.name}
        </h2>
        <p className="mt-3 text-sm text-[#e4e4ec]">
          {[race.circuit, race.location].filter(Boolean).join(" · ")}
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-white/20 pt-4">
          <p className="font-mono text-sm font-medium sm:text-base">{race.days} {race.month}</p>
          <Link
            href={`/calendar/${seasonId}/${race.id}`}
            prefetch={false}
            className="inline-flex min-h-10 items-center gap-2 rounded-md bg-[#ff674e] px-3.5 text-sm font-bold text-[#1a100e] transition-colors hover:bg-[#ff8a76] focus-visible:outline-white"
          >
            Race weekend <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
