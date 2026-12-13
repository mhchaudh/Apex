import Link from "next/link";
import { notFound } from "next/navigation";
import { DriverProfileBack, DriverPortrait } from "@/components/motorsport/driver-profile-media";
import { DriverNumber } from "@/components/motorsport/driver-number";
import { TeamEmblem } from "@/components/motorsport/team-artwork";
import { EmptyState } from "@/components/ui/empty-state";
import { previewSeasons } from "@/data/preview-seasons";
import { loadSeasonCatalog } from "@/lib/seasons/catalog";
import { completedRounds } from "@/data/standings";
import { loadChampionship } from "@/lib/seasons/championship";
import { loadDriverProfile } from "@/lib/seasons/driver-profile";

const finishLabels: Readonly<Record<string, { label: string; description: string }>> = {
  R: { label: "DNF", description: "Did not finish" },
  W: { label: "WD", description: "Withdrawn" },
  D: { label: "DSQ", description: "Disqualified" },
  E: { label: "EX", description: "Excluded" },
  F: { label: "DNQ", description: "Did not qualify" },
  N: { label: "NC", description: "Not classified" },
  DNS: { label: "DNS", description: "Did not start" },
};

function RaceFinish({ classification, status }: { classification: string; status: string | null }) {
  if (/^[0-9]+$/.test(classification)) return `P${classification}`;
  const code = /^(?:did not start|dns)$/i.test(status?.trim() ?? "") ? "DNS" : classification;
  const finish = Object.hasOwn(finishLabels, code) ? finishLabels[code] : undefined;
  return finish ? <abbr title={finish.description} className="no-underline">{finish.label}</abbr> : classification || "–";
}

export default async function DriverProfilePage({ params, searchParams }: {
  params: Promise<{ seasonId: string; driverId: string }>;
  searchParams: Promise<{ from?: string; round?: string }>;
}) {
  const [{ seasonId, driverId }, query, catalog] = await Promise.all([params, searchParams, loadSeasonCatalog()]);
  const season = (catalog?.seasons ?? previewSeasons).find(view => view.id === seasonId);
  if (!season) notFound();
  const round = query.from === "standings"
    ? completedRounds(season.races).find(race => race.round === Number(query.round))?.round : undefined;
  const entry = season.drivers.find(driver => driver.id === driverId);
  const historical = !entry && round !== undefined
    ? await loadChampionship(seasonId, round, "drivers").then(rows => rows.find(row => row.id === driverId)).catch(() => undefined)
    : undefined;
  const driver = entry ?? (historical && { ...historical, number: historical.number ?? null, position: null, points: null });
  if (!driver) notFound();

  const back = query.from === "home" ? { href: "/", label: "Back to home" }
    : query.from === "standings" ? {
      href: round === undefined ? "/standings" : `/standings?season=${encodeURIComponent(seasonId)}&round=${round}&kind=drivers`,
      label: "Back to standings",
    } : { href: "/grid", label: "Back to grid" };

  const profile = await loadDriverProfile(season, driver);
  const stats = [
    { label: "Championship", value: profile.position ? `P${profile.position}` : null },
    { label: "Points", value: profile.points },
    { label: "Wins", value: profile.wins },
    { label: "Podiums", value: profile.podiums },
    { label: "Poles", value: profile.poles, title: "Grand Prix starts from first on the published grid" },
  ];

  return (
    <div className="space-y-6 sm:space-y-8">
      <DriverProfileBack season={seasonId} {...back} />
      <div>
        <header className="flex min-w-0 items-center justify-between gap-3 border-b pb-4">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">
              {[season.label, profile.nationality].filter(Boolean).join(" · ")}
            </p>
            <h1 className="mt-1 font-display text-[clamp(2.25rem,8vw,4.5rem)] leading-none font-bold">{profile.name}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <DriverNumber number={profile.number} artwork={profile.artwork} colour={profile.team?.color} />
              {profile.team && <><TeamEmblem team={profile.team} className="size-5" />{profile.team.name}</>}
            </div>
          </div>
          {profile.portraits.length > 0 && <DriverPortrait sources={profile.portraits} name={profile.name} />}
        </header>
        <dl className="flex flex-wrap gap-x-6 gap-y-4 border-b py-4 sm:gap-x-10">
          {stats.map(stat => (
            <div key={stat.label}>
              <dt className="text-xs text-muted-foreground" title={stat.title}>{stat.label}</dt>
              <dd className="mt-1 font-mono text-lg font-medium">{stat.value ?? "–"}</dd>
            </div>
          ))}
        </dl>
      </div>

      {profile.results.length > 0 && (
        <section aria-labelledby="recent-results">
          <h2 id="recent-results" className="mb-3 text-lg font-semibold">Recent results</h2>
          <ul className="grid grid-cols-3 gap-3 border-y py-3 sm:max-w-xl sm:gap-6">
            {profile.results.slice(0, 3).map(result => (
              <li key={result.round} className="min-w-0">
                <Link href={`/calendar/${seasonId}/${result.race.id}?section=results`} prefetch={false}
                  className="block text-xs text-muted-foreground hover:text-primary">
                  <span className="mb-0.5 block font-mono text-base font-medium text-foreground"><RaceFinish classification={result.classification} status={result.status} /></span>
                  {result.race.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {profile.results.length ? (
        <section aria-labelledby="season-results">
          <h2 id="season-results" className="mb-3 text-lg font-semibold">Season race results</h2>
          <table className="w-full border-y text-left text-sm">
            <thead className="border-b text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 pr-2 font-medium">Rnd.</th>
                <th scope="col" className="py-2 font-medium">Grand Prix</th>
                <th scope="col" className="hidden py-2 pl-3 text-right font-medium sm:table-cell">Grid</th>
                <th scope="col" className="py-2 pl-2 text-right font-medium">Finish</th>
                <th scope="col" className="py-2 pl-2 text-right font-medium">Pts</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {profile.results.map(result => (
                <tr key={result.round}>
                  <td className="py-3 pr-2 align-top font-mono text-muted-foreground">{result.round}</td>
                  <th scope="row" className="py-3 font-semibold">
                    <Link href={`/calendar/${seasonId}/${result.race.id}?section=results`} prefetch={false} className="hover:text-primary hover:underline">
                      {result.race.name}
                    </Link>
                    <div className="mt-0.5 text-xs font-normal text-muted-foreground">
                      {[result.teamName, result.status && !/^(finished|\+\d+ laps?)$/i.test(result.status) ? result.status : null]
                        .filter(Boolean).join(" · ")}
                    </div>
                  </th>
                  <td className="hidden py-3 pl-3 text-right font-mono sm:table-cell">{result.grid || "–"}</td>
                  <td className="py-3 pl-2 text-right font-mono"><RaceFinish classification={result.classification} status={result.status} /></td>
                  <td className="py-3 pl-2 text-right font-mono">{result.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : <EmptyState title="Race results unavailable" description="Published Grand Prix results for this driver will appear here." />}
    </div>
  );
}
