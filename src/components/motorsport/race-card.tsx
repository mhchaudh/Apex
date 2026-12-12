import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowRight } from "lucide-react";
import type { Race } from "@/data/preview-seasons";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";

function CircuitTrace({ race, className }: { race: Race; className?: string }) {
  const style = {
    "--circuit-image": `url("/images/circuits/${race.id}.png")`,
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
      <div className={cn("w-16 shrink-0 font-mono font-medium", featured && "text-primary")}>
        <p className="text-base leading-tight whitespace-nowrap">{race.days}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{race.month}</p>
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-semibold">{race.name}</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Round {race.round} <span aria-hidden="true">·</span> {race.location}
        </p>
      </div>
      <CircuitTrace
        race={race}
        className={cn("h-8 w-10 shrink-0 text-muted-foreground", featured && "text-primary")}
      />
    </Card>
  );
}

export function CircuitArtwork({ race }: { race: Race }) {
  return (
    <figure className="min-w-0">
      {race.circuitArtwork ? (
        <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-[#193642]">
          <Image
            src={race.circuitArtwork}
            alt={`Illustrated scale model of ${race.circuit}`}
            fill
            unoptimized
            className="object-cover"
          />
        </div>
      ) : (
        <div className="circuit-plate">
          <CircuitTrace race={race} />
        </div>
      )}
      <figcaption className="mt-2 text-xs text-muted-foreground">{race.circuit}</figcaption>
    </figure>
  );
}

export function FeaturedRace({ race }: { race: Race }) {
  return (
    <section
      aria-labelledby="featured-race"
      className="relative isolate grid min-h-[23rem] items-end overflow-hidden rounded-2xl bg-[#17171b] text-white sm:min-h-[28rem]"
    >
      {race.coverArtwork ? (
        <Image
          src={race.coverArtwork}
          alt=""
          fill
          unoptimized
          fetchPriority="high"
          className="object-cover object-[54%_center]"
        />
      ) : (
        <CircuitTrace race={race} className="absolute inset-0 h-full w-full scale-75 text-[#6b6b76]" />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-linear-to-t from-[#101014] from-8% via-[#101014]/65 via-38% to-transparent to-78%"
      />

      <div className="relative px-5 pt-24 pb-5 sm:px-8 sm:pb-7">
        <p className="inline-flex items-center gap-2 text-xs font-semibold text-[#ffd8d2]">
          <span className="size-1.5 rotate-45 bg-[#ff674e]" aria-hidden="true" />
          Next race <span aria-hidden="true">/</span> Round {String(race.round).padStart(2, "0")}
        </p>
        <h2
          id="featured-race"
          className="mt-2 max-w-[15ch] text-[clamp(2.5rem,5.8vw,5.5rem)] leading-[0.94] font-bold tracking-[-0.065em] text-balance"
        >
          {race.name}
        </h2>
        <p className="mt-3 text-sm text-[#e4e4ec]">
          {race.circuit} <span aria-hidden="true">·</span> {race.location}
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-white/20 pt-4">
          <p className="font-mono text-sm font-medium sm:text-base">{race.days} {race.month}</p>
          <Link
            href={`/calendar#race-${race.id}`}
            className="inline-flex min-h-10 items-center gap-2 rounded-md bg-[#ff674e] px-3.5 text-sm font-bold text-[#1a100e] transition-colors hover:bg-[#ff8a76] focus-visible:outline-white"
          >
            Race schedule <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
