import { notFound } from "next/navigation";
import { BackToStandings } from "@/components/motorsport/championship-standings";
import { DriverNumber } from "@/components/motorsport/driver-number";
import { TeamEmblem } from "@/components/motorsport/team-artwork";
import { EmptyState } from "@/components/ui/empty-state";
import { completedRounds } from "@/data/standings";
import { loadSeasonCatalog } from "@/lib/seasons/catalog";
import { loadChampionship } from "@/lib/seasons/championship";

export default async function ChampionshipProfile({ params, searchParams }: {
  params: Promise<{ seasonId: string; kind: string; entryId: string }>;
  searchParams: Promise<{ round?: string }>;
}) {
  const [{ seasonId, kind, entryId }, query, catalog] = await Promise.all([params, searchParams, loadSeasonCatalog()]);
  if (kind !== "drivers" && kind !== "constructors") notFound();
  const season = catalog?.seasons.find(view => view.id === seasonId);
  const rounds = completedRounds(season?.races ?? []);
  const race = query.round === undefined ? rounds[0] : rounds.find(race => race.round === Number(query.round));
  if (!season || !race) notFound();

  const rows = await loadChampionship(seasonId, race.round, kind).catch(() => null);
  const entry = rows?.find(row => row.id === entryId);
  if (rows && !entry) notFound();

  return (
    <div className="space-y-6">
      <BackToStandings season={seasonId} round={race.round} kind={kind} />
      {entry ? (
        <>
          <header>
            <p className="mb-2 text-sm text-muted-foreground">{seasonId} · After round {race.round} · {race.name}</p>
            <div className="flex items-center gap-3">
              {entry.team && <TeamEmblem team={entry.team} className="size-8 shrink-0" />}
              <h1 className="font-display text-5xl font-bold sm:text-6xl">{entry.name}</h1>
              {kind === "drivers" && <DriverNumber number={entry.number ?? null} artwork={entry.numberArtwork} colour={entry.team?.color} />}
            </div>
            {kind === "drivers" && entry.team && <p className="mt-2 text-sm text-muted-foreground">{entry.team.name}</p>}
          </header>
          <dl className="grid max-w-xl grid-cols-3 gap-3 border-y py-4">
            <div><dt className="text-xs text-muted-foreground">Position</dt><dd className="mt-1 font-mono text-lg">{entry.position ?? (entry.classification || "–")}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Points</dt><dd className="mt-1 font-mono text-lg">{entry.points}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Wins</dt><dd className="mt-1 font-mono text-lg">{entry.wins}</dd></div>
          </dl>
        </>
      ) : <EmptyState title="Profile unavailable" description="The championship snapshot could not be loaded." />}
    </div>
  );
}
