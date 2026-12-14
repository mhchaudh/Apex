import { RaceWeekend } from "@/components/motorsport/race-weekend";
import { previewSeasons } from "@/data/preview-seasons";
import { loadSeasonCatalog } from "@/lib/seasons/catalog";
import { loadRaceTimeline } from "@/lib/seasons/race-timeline";
import { loadRaceStrategy } from "@/lib/seasons/race-strategy";
import { loadWeekendData } from "@/lib/seasons/weekend-data";

export default async function RaceWeekendPage({ params, searchParams }: {
  params: Promise<{ seasonId: string; raceId: string }>;
  searchParams: Promise<{ section?: string | string[]; session?: string | string[] }>;
}) {
  const [{ seasonId, raceId }, query, catalog] = await Promise.all([params, searchParams, loadSeasonCatalog()]);
  const season = (catalog?.seasons ?? previewSeasons).find(season => season.id === seasonId);
  const race = season?.races.find(race => race.id === raceId);
  const previewAvailable = season?.source === "f1" && race?.status === "upcoming";
  const section = query.section === "results" || query.section === "strategy" || query.section === "timeline" ||
    (query.section === "preview" && previewAvailable) ? query.section : "overview";
  const sessionOptions = [...new Set([
    ...(race?.sessions ?? []).filter(session => session.kind !== "weekend" && !session.cancelled)
      .toSorted((a, b) => (a.startsAt ?? a.date ?? "9999").localeCompare(b.startsAt ?? b.date ?? "9999"))
      .map(session => session.kind),
    "race",
  ])];
  const selectedSession = typeof query.session === "string" && sessionOptions.includes(query.session) ? query.session : "race";
  const [data, strategy, timeline] = await Promise.all([
    race && season ? loadWeekendData(season, race, section, selectedSession) : { results: [], weather: [] },
    section === "strategy" && race && season ? loadRaceStrategy(season, race) : null,
    section === "timeline" && race && season ? loadRaceTimeline(season, race) : [],
  ]);
  const podium = section === "overview" ? data.results.flatMap(row =>
    row.position !== null && row.position >= 1 && row.position <= 3 && /^\d+$/.test(row.classification)
      ? [{ position: row.position, driver: row.driver, team: row.team, teamId: row.teamId, number: row.number, artwork: row.artwork, colour: row.colour }]
      : []) : [];
  const existingPodium = season?.podium?.raceId === raceId ? season.podium.places : [];
  const places = podium.length >= existingPodium.length ? podium : existingPodium.map(place => ({
    ...podium.find(row => row.position === place.position && row.driver === place.driver),
    ...place,
    teamId: season?.teams.find(team => team.name === place.team)?.id,
  }));
  return (
    <RaceWeekend seasonId={seasonId} race={race} section={section}
      places={places} selectedSession={selectedSession} sessionOptions={sessionOptions}
      results={data.results} weather={data.weather} strategy={strategy} timeline={timeline} previewAvailable={previewAvailable} />
  );
}
