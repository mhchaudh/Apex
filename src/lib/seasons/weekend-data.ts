import "server-only";

import { unstable_cache } from "next/cache";
import { f1DataTag } from "./cache-tag";
import { and, asc, eq, sql } from "drizzle-orm";
import { driverNumberMedia, teamMedia } from "@/data/motorsport-media";
import type { Race, SeasonView } from "@/data/seasons";
import { constructors, drivers, seasonEntries, sessionResults, sessions, weather, withDatabase } from "../db/index.ts";
import { jolpica } from "../f1/index";
import { openF1, openF1SessionKinds } from "../f1/openf1";
import { getRoundResults } from "./catalog";

export const loadImportedResults = unstable_cache(async (season: number, round: number, kind: string) =>
  withDatabase(db => db.select({
    id: drivers.id,
    driver: sql<string>`concat(${drivers.givenName}, ' ', ${drivers.familyName})`,
    number: seasonEntries.carNumber,
    constructorId: constructors.id,
    team: constructors.name,
    position: sessionResults.position,
    classification: sessionResults.classification,
    status: sessionResults.status,
    time: sessionResults.timeText,
    points: sessionResults.points,
    grid: sessionResults.gridPosition,
    laps: sessionResults.lapsCompleted,
    fastestLap: sessionResults.fastestLap,
  }).from(sessions)
    .innerJoin(sessionResults, eq(sessionResults.sessionId, sessions.id))
    .innerJoin(seasonEntries, eq(seasonEntries.id, sessionResults.entryId))
    .innerJoin(drivers, eq(drivers.id, seasonEntries.driverId))
    .leftJoin(constructors, eq(constructors.id, seasonEntries.constructorId))
    .where(and(eq(sessions.season, season), eq(sessions.round, round), eq(sessions.kind, kind)))
    .orderBy(asc(sessionResults.position))), ["weekend-results-v3"], { tags: [f1DataTag], revalidate: 60 });

export const loadRaceWeather = unstable_cache(async (season: number, round: number) =>
  withDatabase(db => db.select({
    kind: sessions.kind,
    air: sql<number | null>`round(avg(${weather.airTemperatureCelsius})::numeric)::integer`,
    track: sql<number | null>`round(avg(${weather.trackTemperatureCelsius})::numeric)::integer`,
    rain: sql<boolean | null>`bool_or(${weather.rainfall})`,
  }).from(sessions)
    .innerJoin(weather, eq(weather.sessionId, sessions.id))
    .where(and(eq(sessions.season, season), eq(sessions.round, round)))
    .groupBy(sessions.kind)), ["weekend-weather-v1"], { tags: [f1DataTag], revalidate: 60 });

export type WeekendWeather = Awaited<ReturnType<typeof loadRaceWeather>>;
type Result = {
  id: string;
  driver: string;
  number: number;
  artwork?: string;
  colour?: string;
  team: string | null;
  teamId?: string | null;
  position: number | null;
  classification: string;
  status: string | null;
  time: string | null;
  points: number | null;
  grid?: number | null;
  laps?: number | null;
  fastestLap?: { rank: number | null; timeText: string | null } | null;
  segments?: (string | null)[];
  gap?: string | null;
};

export type WeekendResults = Result[];

const loadQualifying = unstable_cache(jolpica.getQualifyingResults, ["weekend-qualifying-v1"], { tags: [f1DataTag], revalidate: 900 });
const loadSprint = unstable_cache(jolpica.getSprintResults, ["weekend-sprint-v1"], { tags: [f1DataTag], revalidate: 900 });
export const loadMeetingSessions = unstable_cache(openF1.getSessions, ["weekend-historical-sessions-v1"], { tags: [f1DataTag], revalidate: 300 });
const loadHistoricalClassification = unstable_cache(openF1.getHistoricalClassification, ["weekend-openf1-classification-v2"], { tags: [f1DataTag], revalidate: 300 });

function resultTime(seconds: number) {
  const milliseconds = Math.round(seconds * 1000);
  return `${Math.floor(milliseconds / 60000)}:${(milliseconds % 60000 / 1000).toFixed(3).padStart(6, "0")}`;
}

export async function resultsForSession(season: SeasonView, race: Race, kind: string): Promise<WeekendResults> {
  const year = Number(season.id);
  const round = race.round;
  function withArtwork(row: Omit<Result, "artwork" | "colour">, constructorId: string | null) {
    const colour = constructorId ? teamMedia(season.id, constructorId).color : undefined;
    return { ...row, teamId: constructorId, colour, artwork: driverNumberMedia(season.id, row.id, row.number, colour) };
  }
  const imported = process.env.DATABASE_URL && round !== null
    ? await loadImportedResults(year, round, kind).catch(() => []) : [];
  if (imported.length) return imported.map(({ constructorId, ...row }) => withArtwork(row, constructorId));

  if (round !== null && (kind === "race" || kind === "sprint")) {
    const load = kind === "race" ? getRoundResults : loadSprint;
    const rows = (await load(year, round).catch(() => [])).filter(row => row.season === year && row.round === round);
    if (rows.length) return rows.map(row => withArtwork({
      id: row.driver.driverId,
      driver: `${row.driver.givenName} ${row.driver.familyName}`,
      number: row.carNumber,
      team: row.constructor?.name ?? null,
      position: row.position,
      classification: row.classification,
      status: row.status,
      time: row.timeText,
      points: row.points,
      grid: row.gridPosition,
      laps: row.lapsCompleted,
      fastestLap: row.fastestLap,
    }, row.constructor?.constructorId ?? null)).sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity));
  }

  const jolpicaQualifying = async () => {
    if (kind !== "qualifying" || round === null) return [];
    const rows = await loadQualifying(year, round).catch(() => []);
    return rows.filter(row => row.season === year && row.round === round).map(row => withArtwork({
      id: row.driver.driverId, driver: `${row.driver.givenName} ${row.driver.familyName}`,
      number: row.carNumber, team: row.constructor?.name ?? null,
      position: row.position, classification: String(row.position), status: null, time: null,
      points: null, segments: row.segments,
    }, row.constructor?.constructorId ?? null)).sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity));
  };
  if (!race.meetingKey) return jolpicaQualifying();
  const historical = await loadMeetingSessions(year, race.meetingKey).catch(() => []);
  const session = historical.find(row => openF1SessionKinds[row.name] === kind);
  if (!session) return jolpicaQualifying();
  const data = await loadHistoricalClassification(session.sessionKey).catch(() => null);
  if (!data?.results.length) return jolpicaQualifying();
  return data.results.map(row => {
    const profile = data.profiles.find(driver => driver.driverNumber === row.driverNumber);
    // Match the published name as well as the number before reusing season artwork.
    const known = profile?.name && season.drivers.find(driver =>
      driver.number === row.driverNumber && driver.name.toLowerCase() === profile.name?.toLowerCase());
    const teamName = profile?.team?.trim().toLowerCase();
    const matchingTeams = teamName ? season.teams.filter(team => {
      const name = team.name.trim().toLowerCase();
      return teamName === name || teamName.startsWith(`${name} `) || (team.id === "rb" && teamName === "racing bulls");
    }) : [];
    const teamId = matchingTeams.length === 1 ? matchingTeams[0].id : undefined;
    const colour = profile?.colour && /^[a-f\d]{6}$/i.test(profile.colour) ? `#${profile.colour}` : undefined;
    const segments = Array.isArray(row.duration)
      ? row.duration.map(value => value === null ? null : resultTime(value)) : undefined;
    const duration = Array.isArray(row.duration) ? null : row.duration;
    const gap = typeof row.gap === "number" ? (row.position === 1 ? null : `+${row.gap.toFixed(3)}`) : row.gap;
    return {
      id: String(row.driverNumber), number: row.driverNumber,
      driver: known ? known.name : profile?.name ?? `Driver ${row.driverNumber}`,
      artwork: known ? driverNumberMedia(season.id, known.id, row.driverNumber, colour) : undefined,
      colour, team: profile?.team ?? null, teamId, position: row.position,
      classification: row.position === null || row.status === "Disqualified" || row.status === "Did not start" ? "–" : String(row.position),
      status: row.status, time: duration != null ? resultTime(duration) : null, points: null,
      laps: row.laps, gap, segments, grid: data.grid.find(entry => entry.driverNumber === row.driverNumber)?.position,
    };
  }).sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity));
}

export async function loadWeekendData(season: SeasonView, race: Race, section: string, selectedSession: string) {
  const round = race.round;
  const isHistorical = race.status === "completed" || race.status === "results-unavailable";
  const scheduled = race.sessions?.find(session => session.kind === selectedSession);
  const hasStarted = scheduled?.startsAt && Date.parse(scheduled.startsAt) <= Date.now();
  const canShowResults = !scheduled?.cancelled && (isHistorical || (race.status === "in-progress" && hasStarted));
  const [results, conditions] = await Promise.all([
    season.source === "f1" && ((section === "overview" && isHistorical) || (section === "results" && canShowResults))
      ? resultsForSession(season, race, section === "overview" ? "race" : selectedSession) : [],
    process.env.DATABASE_URL && round !== null && season.source === "f1" && section === "overview" &&
      (isHistorical || race.status === "in-progress") ? loadRaceWeather(Number(season.id), round).catch(() => []) : [],
  ]);
  return { results, weather: conditions };
}
