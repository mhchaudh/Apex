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
      <div className={cn("w-14 shrink-0 font-mono font-medium", featured && "text-primary")}>
        <p className="text-sm leading-tight whitespace-nowrap">{race.days}</p>
        <p className="mt-0.5 text-[0.6875rem] text-muted-foreground">{race.month}</p>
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

export function CircuitArtwork({ race, eager = false }: { race: Race; eager?: boolean }) {
  return (
    <figure className="min-w-0">
      {race.circuitArtwork ? (
        <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-[#193642]">
          <Image
            src={race.circuitArtwork}
            alt={`Illustrated scale model of ${race.circuit}`}
            fill
            unoptimized
            loading={eager ? "eager" : "lazy"}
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
    <section aria-labelledby="featured-race" className="race-feature">
      <div>
        <h2
          id="featured-race"
          className="max-w-[12ch] font-display text-[clamp(2.625rem,4.8vw,4rem)] leading-[0.91] font-bold text-balance"
        >
          {race.name}
        </h2>
        <p className="mt-2 text-xs text-muted-foreground sm:text-sm">
          Round {String(race.round).padStart(2, "0")} <span aria-hidden="true">·</span> {race.location}
        </p>

        <dl className="mt-4 sm:mt-6">
          <dt className="text-xs text-muted-foreground">Next race</dt>
          <dd className="mt-1 font-mono text-sm font-medium whitespace-nowrap text-primary sm:text-lg">
            {race.days} {race.month}
          </dd>
        </dl>

        <Link
          href={`/calendar#race-${race.id}`}
          className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-sm text-xs font-semibold whitespace-nowrap hover:text-primary hover:underline sm:mt-3 sm:text-sm"
        >
          Race schedule <ArrowRight aria-hidden="true" className="size-3.5" />
        </Link>
      </div>

      <CircuitArtwork race={race} eager />
    </section>
  );
}
