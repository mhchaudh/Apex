"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSeason } from "@/components/preview/season-provider";
import { EmptyState } from "@/components/ui/empty-state";
import { constructorProfileHref, driverProfileHref } from "@/data/seasons";
import { completedRounds, type Championship, type ChampionshipRow } from "@/data/standings";
import { DriverNumber } from "./driver-number";
import { TeamEmblem } from "./team-artwork";

const championships = [
  { id: "drivers", label: "Drivers" },
  { id: "constructors", label: "Constructors" },
] as const;

const points = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 8 });

export function ChampionshipStandings({ initialKind, initialSeason, initialRound }: {
  initialKind: Championship;
  initialSeason?: string;
  initialRound?: number;
}) {
  const { season, seasons, selectSeason } = useSeason();
  const appliedSeason = useRef(false);
  const [kind, setKind] = useState(initialKind);
  const [selection, setSelection] = useState({ season: initialSeason, round: initialRound });
  const rounds = completedRounds(season.races);
  const selected = selection.season === season.id ? rounds.find(race => race.round === selection.round) : undefined;
  const activeRound = selected ?? rounds[0];
  const url = season.source === "f1" && activeRound
    ? `/api/standings?season=${season.id}&round=${activeRound.round}&kind=${kind}` : null;
  const [response, setResponse] = useState<{ url: string; rows: ChampionshipRow[] | null }>();

  useEffect(() => {
    if (appliedSeason.current || !initialSeason || !seasons.some(option => option.id === initialSeason)) return;
    appliedSeason.current = true;
    if (season.id !== initialSeason) selectSeason(initialSeason);
  }, [initialSeason, season.id, seasons, selectSeason]);

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    async function load(snapshotUrl: string) {
      try {
        const response = await fetch(snapshotUrl, { signal: controller.signal });
        const rows: ChampionshipRow[] | null = response.ok ? await response.json() : null;
        if (!controller.signal.aborted) setResponse({ url: snapshotUrl, rows });
      } catch {
        if (!controller.signal.aborted) setResponse({ url: snapshotUrl, rows: null });
      }
    }
    void load(url);
    return () => controller.abort();
  }, [url]);

  const current = response?.url === url ? response : undefined;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div role="group" aria-label="Championship" className="inline-flex rounded-md border p-0.5">
          {championships.map(option => (
            <button key={option.id} type="button" aria-pressed={kind === option.id} onClick={() => setKind(option.id)}
              className="min-h-9 rounded-sm px-3 text-sm font-semibold text-muted-foreground hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground">
              {option.label}
            </button>
          ))}
        </div>
        {activeRound && season.source === "f1" && (
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <label htmlFor="standings-round" className="text-sm text-muted-foreground">After round</label>
            <select id="standings-round" value={selected?.round ?? ""} className="min-h-9 max-w-full rounded-sm border bg-background px-2 text-sm"
              onChange={event => setSelection({ season: season.id, round: Number(event.target.value) || undefined })}>
              <option value="">Latest · R{rounds[0].round}</option>
              {rounds.map(race => <option key={race.round} value={race.round}>{race.round} · {race.name}</option>)}
            </select>
          </div>
        )}
      </div>
      {season.source === "demo" ? (
        <EmptyState title="Championship data unavailable" description="Published standings will appear when Formula 1 data is available." />
      ) : !activeRound ? (
        <EmptyState title="Championship standings pending" description="Standings will appear once a completed round is available." />
      ) : !current ? (
        <p role="status" className="border-t py-5 text-sm text-muted-foreground">Loading standings…</p>
      ) : !current.rows?.length ? (
        <EmptyState title="Standings unavailable" description={current.rows
          ? "No standings have been published for this round." : "The standings could not be loaded for this round."} />
      ) : (
        <table className="w-full border-y text-left text-sm">
          <caption className="sr-only">{season.id} {kind} standings after round {activeRound.round}</caption>
          <thead className="border-b text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-2 py-2 font-medium sm:px-4">Pos.</th>
              <th scope="col" className="py-2 font-medium">{kind === "drivers" ? "Driver" : "Constructor"}</th>
              <th scope="col" className="px-2 py-2 text-right font-medium sm:px-4">Wins</th>
              <th scope="col" className="px-2 py-2 text-right font-medium sm:px-4">Points</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {current.rows.map(row => {
              const leader = row.position !== null && row.position >= 1 && row.position <= 3;
              const href = kind === "drivers"
                ? `${driverProfileHref(season.id, row.id)}?from=standings&round=${activeRound.round}`
                : `${constructorProfileHref(season.id, row.id)}?from=standings&round=${activeRound.round}`;
              return (
                <tr key={row.id} className={leader ? "bg-muted/25" : undefined}>
                  <td className={`w-12 px-2 py-3 font-mono sm:w-16 sm:px-4 ${leader ? "font-semibold text-primary" : "text-muted-foreground"}`}>
                    {row.position ?? (row.classification || "–")}
                  </td>
                  <th scope="row" className="py-1 font-semibold">
                    <div className="flex min-h-11 items-center gap-2 py-1 sm:gap-3">
                      {kind === "constructors" && row.team && (
                        <span className="flex shrink-0 items-center gap-2">
                          {row.team.color && <span aria-hidden="true" className="h-5 w-0.5 rounded-full" style={{ backgroundColor: row.team.color }} />}
                          <TeamEmblem team={row.team} className="size-6 shrink-0" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <Link href={href} prefetch={false} className="hover:text-primary hover:underline">{row.name}</Link>
                        {kind === "drivers" && row.team && (
                          <Link href={`${constructorProfileHref(season.id, row.team.id)}?from=standings-drivers&round=${activeRound.round}`}
                            prefetch={false} className="mt-0.5 flex items-center gap-1.5 text-xs font-normal text-muted-foreground hover:text-primary hover:underline">
                            {row.team.color && <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: row.team.color }} />}
                            {row.team.name}
                          </Link>
                        )}
                      </div>
                      {kind === "drivers" && <DriverNumber number={row.number ?? null} artwork={row.numberArtwork} colour={row.team?.color} />}
                    </div>
                  </th>
                  <td className="w-12 px-2 py-3 text-right font-mono sm:w-20 sm:px-4">{row.wins}</td>
                  <td className="w-14 px-2 py-3 text-right font-mono font-semibold sm:w-24 sm:px-4">{points.format(row.points)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
