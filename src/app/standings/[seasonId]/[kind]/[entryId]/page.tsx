import { AskIntelligenceLink } from "@/components/motorsport/ask-intelligence-link";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SeasonProfileBack } from "@/components/motorsport/driver-profile-media";
import { DriverNumber } from "@/components/motorsport/driver-number";
import { RaceFinish } from "@/components/motorsport/race-finish";
import { TeamEmblem } from "@/components/motorsport/team-artwork";
import { EmptyState } from "@/components/ui/empty-state";
import { previewSeasons } from "@/data/preview-seasons";
import { driverProfileHref } from "@/data/seasons";
import { teamPrincipal } from "@/data/team-principals";
import { completedRounds } from "@/data/standings";
import { loadSeasonCatalog } from "@/lib/seasons/catalog";
import { loadConstructorProfile } from "@/lib/seasons/constructor-profile";

const points = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 8 });

export default async function ChampionshipProfile({ params, searchParams }: {
  params: Promise<{ seasonId: string; kind: string; entryId: string }>;
  searchParams: Promise<{ round?: string; from?: string; driver?: string; race?: string; session?: string }>;
}) {
  const [{ seasonId, kind, entryId }, query, catalog] = await Promise.all([params, searchParams, loadSeasonCatalog()]);
  if (kind !== "drivers" && kind !== "constructors") notFound();
  const season = (catalog?.seasons ?? previewSeasons).find(view => view.id === seasonId);
  if (!season) notFound();
  const rounds = completedRounds(season.races);
  const round = query.round === undefined ? undefined : rounds.find(race => race.round === Number(query.round))?.round;
  if (kind === "drivers") {
    const after = round ?? rounds[0]?.round;
    if (after === undefined) notFound();
    redirect(`${driverProfileHref(seasonId, entryId)}?from=standings&round=${after}`);
  }

  const profile = await loadConstructorProfile(season, entryId);
  if (!profile) notFound();
  const race = season.races.find(race => race.id === query.race);
  const driver = typeof query.driver === "string" ? query.driver : undefined;
  let back = { href: "/grid", label: "Back to grid" };
  if (query.from === "home") back = { href: "/", label: "Back to home" };
  if (query.from === "standings" || query.from === "standings-drivers" || round !== undefined) {
    const search = new URLSearchParams({ season: seasonId, kind: query.from === "standings-drivers" ? "drivers" : "constructors" });
    if (round !== undefined) search.set("round", String(round));
    back = { href: `/standings?${search}`, label: "Back to standings" };
  }
  if (query.from === "driver" && driver) back = { href: driverProfileHref(seasonId, driver), label: "Back to driver" };
  if ((query.from === "results" || query.from === "weekend") && race) {
    const search = new URLSearchParams();
    if (query.from === "results") {
      search.set("section", "results");
      if (typeof query.session === "string") search.set("session", query.session);
    }
    back = {
      href: `/calendar/${seasonId}/${race.id}${search.size ? `?${search}` : ""}`,
      label: query.from === "results" ? "Back to results" : "Back to race weekend",
    };
  }

  const { team } = profile;
  const principal = teamPrincipal(seasonId, team.id);
  const stats = [
    { label: "Championship", value: profile.position != null ? `P${profile.position}` : null },
    { label: "Points", value: profile.points != null ? points.format(profile.points) : null },
    { label: "Wins", value: profile.wins },
    { label: "Podiums", value: profile.podiums },
    { label: "Poles", value: profile.poles, title: "Grand Prix starts from first on the published grid" },
  ];

  return (
    <div className="space-y-6 sm:space-y-8">
      <SeasonProfileBack season={seasonId} {...back} />
      <div>
        <header className="border-b pb-5">
          <div className="flex items-center gap-3 sm:gap-4">
            <TeamEmblem team={team} className="size-8 sm:size-16" />
            <div className="min-w-0">
              <p className="text-sm text-muted-foreground">{[season.label, profile.nationality].filter(Boolean).join(" · ")}</p>
              <h1 className="mt-1 font-display text-[clamp(2.25rem,8vw,4.5rem)] leading-none font-bold">{team.name}</h1>
            </div>
          </div>
          {principal && (
            <p className="mt-3 text-sm text-muted-foreground">
              <span className="block font-semibold text-foreground">{principal.name}</span>
              {principal.role}
            </p>
          )}
          <AskIntelligenceLink context={{ season: seasonId, constructorId: team.id }} />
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

      {profile.lineup.length ? (
        <section aria-labelledby="constructor-lineup">
          <h2 id="constructor-lineup" className="mb-3 text-lg font-semibold">Season driver lineup</h2>
          <table className="w-full max-w-3xl border-y text-left text-sm">
            <thead className="border-b text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 font-medium">Driver</th>
                <th scope="col" className="py-2 pl-2 text-right font-medium">Starts</th>
                <th scope="col" className="py-2 pl-2 text-right font-medium">Podiums</th>
                <th scope="col" className="py-2 pl-2 text-right font-medium">GP points</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {profile.lineup.map(driver => (
                <tr key={driver.id}>
                  <th scope="row" className="py-3 font-semibold">
                    <Link href={driverProfileHref(seasonId, driver.id)} prefetch={false} className="flex items-center gap-2 hover:text-primary hover:underline">
                      <DriverNumber number={driver.number} artwork={driver.artwork} colour={team.color} />
                      {driver.name}
                    </Link>
                  </th>
                  <td className="py-3 pl-2 text-right font-mono">{driver.starts}</td>
                  <td className="py-3 pl-2 text-right font-mono">{driver.podiums}</td>
                  <td className="py-3 pl-2 text-right font-mono">{points.format(driver.points)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : <EmptyState title="Season lineup unavailable" description="Drivers will appear when the team’s race entries are available." />}

      {profile.results.length ? (
        <section aria-labelledby="constructor-results">
          <h2 id="constructor-results" className="mb-3 text-lg font-semibold">Season race results</h2>
          {!profile.complete && <p className="mb-3 text-sm text-muted-foreground">Some rounds are unavailable.</p>}
          <table className="w-full border-y text-left text-sm">
            <thead className="border-b text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 pr-2 font-medium">Grand Prix</th>
                <th scope="col" className="py-2 font-medium">Driver finishes</th>
                <th scope="col" className="py-2 pl-2 text-right font-medium">GP points</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {profile.results.map(({ race, rows, points: total }) => (
                <tr key={race.id}>
                  <th scope="row" className="py-3 pr-2 align-top font-semibold">
                    <Link href={`/calendar/${seasonId}/${race.id}?section=results`} prefetch={false} className="hover:text-primary hover:underline">
                      {race.name}
                    </Link>
                  </th>
                  <td className="py-3">
                    <ul className="space-y-1">
                      {rows.map(row => (
                        <li key={row.driverId} className="flex items-baseline gap-2">
                          <span className="w-8 shrink-0 font-mono text-xs text-muted-foreground">
                            <RaceFinish classification={row.classification} status={row.status} />
                          </span>
                          <Link href={driverProfileHref(seasonId, row.driverId)} prefetch={false} className="text-xs hover:text-primary hover:underline sm:text-sm">
                            {row.givenName} {row.familyName}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className="py-3 pl-2 text-right align-top font-mono">{points.format(total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : <EmptyState title="Race results unavailable" description="Published Grand Prix results for this team will appear here." />}
    </div>
  );
}
