import type { Driver, Team } from "@/data/preview-seasons";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";

type DriverCardProps = {
  driver: Driver;
  rank?: number;
  className?: string;
  showTeam?: boolean;
};

function TeamDot({ team }: { team: Team }) {
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: team.color }}
      className="size-1.5 shrink-0 rounded-full"
    />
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
      {rank !== undefined && (
        <span className="w-6 shrink-0 font-mono text-xs font-medium text-muted-foreground">
          {String(rank).padStart(2, "0")}
        </span>
      )}

      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-semibold">{driver.name}</h3>
        {showTeam && (
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            <TeamDot team={driver.team} />
            {driver.team.name}
          </p>
        )}
      </div>

      {rank === undefined ? (
        <span className="shrink-0 font-mono text-xs font-medium text-muted-foreground">
          #{driver.number}
        </span>
      ) : (
        <Points value={driver.points} />
      )}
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
      <TeamDot team={team} />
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
