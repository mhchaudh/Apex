import "server-only";

import { unstable_cache } from "next/cache";
import type { SeasonCatalog, SeasonView } from "../../data/seasons.ts";
import { jolpica, openF1 } from "../f1/index.ts";
import { addChampionship, presentCalendar } from "./presentation.ts";
import { enrichHomepage } from "./homepage-data.ts";
import { resolveSeasons } from "./resolve.ts";

const cacheOptions = { revalidate: 900 };
const getCalendar = unstable_cache(jolpica.getCalendar, ["season-calendar-v1"], cacheOptions);
const getPublishedSessions = unstable_cache(openF1.getPublishedSessions, ["published-sessions-v1"], cacheOptions);
const getMeetings = unstable_cache(openF1.getMeetingSchedules, ["season-meetings-v1"], cacheOptions);
const getWinners = unstable_cache(jolpica.getRaceWinners, ["season-winners-v1"], cacheOptions);
const getDrivers = unstable_cache(jolpica.getDriverStandings, ["season-driver-standings-v1"], cacheOptions);
const getConstructors = unstable_cache(jolpica.getConstructorStandings, ["season-constructor-standings-v1"], cacheOptions);
const getDriverResults = unstable_cache(jolpica.getDriverRaceResults, ["season-driver-classifications-v1"], cacheOptions);
const getRoundResults = unstable_cache(jolpica.getRaceResults, ["season-round-classifications-v1"], cacheOptions);

export async function loadSeasonCatalog(now = new Date()): Promise<SeasonCatalog | null> {
  const year = now.getUTCFullYear();
  const today = now.toISOString().slice(0, 10);
  // January may still display the two previous championships, even if this year's calendar is unpublished.
  const years = [year - 2, year - 1, year, year + 1];
  const schedules = await Promise.all(years.map(async year => {
    const races = await getCalendar(year).catch(() => []);
    const canHaveResults = races.some(race => race.date <= today);
    const [meetings, winners] = await Promise.all([
      getMeetings(year).catch(() => []),
      canHaveResults ? getWinners(year).catch(() => []) : [],
    ]);
    return { year, races, meetings, completedRounds: new Set(winners.map(row => row.round)) };
  }));

  const selection = resolveSeasons(schedules, now.valueOf());
  if (!selection) return null;

  async function championship(
    calendar: NonNullable<ReturnType<typeof resolveSeasons>>["primary"], phase: SeasonView["phase"],
  ) {
    const view = presentCalendar(calendar, phase);
    const latest = calendar.races.findLast(race => race.status === "completed");
    const [drivers, constructors, results] = await Promise.all([
      getDrivers(calendar.year).catch(() => []),
      getConstructors(calendar.year).catch(() => []),
      latest?.race.round != null ? getRoundResults(calendar.year, latest.race.round).catch(() => []) : [],
    ]);
    // Use the most recent classification in this season for drivers absent from the latest race.
    const classifiedIds = new Set(results.map(row => row.driver.driverId));
    const missing = results.length ? drivers.filter(row => !classifiedIds.has(row.driver.driverId)).slice(0, 6) : [];
    const recentEntries = await Promise.all(missing.map(async ({ driver }) => {
      const rows = await getDriverResults(calendar.year, driver.driverId).catch(() => []);
      return rows.toSorted((left, right) => right.round - left.round)
        .find(row => row.season === calendar.year && row.driver.driverId === driver.driverId);
    }));
    const places = results.filter(row => row.position >= 1 && row.position <= 3 && /^\d+$/.test(row.classification))
      .sort((a, b) => a.position - b.position).map(row => ({
        position: row.position, driver: `${row.driver.givenName} ${row.driver.familyName}`, team: row.constructor?.name ?? null,
      }));
    const podium = latest && places.length ? {
      raceId: `${calendar.year}-${latest.race.round}`, places,
    } : undefined;
    return { ...addChampionship(view, drivers, constructors, [...results, ...recentEntries.flatMap(row => row ? [row] : [])]), podium };
  }

  const [primary, previous] = await Promise.all([
    championship(selection.primary, selection.offseason ? "offseason" : "active"),
    selection.previous ? championship(selection.previous, "offseason") : undefined,
  ]);
  const seasons: SeasonView[] = [primary];
  if (previous) seasons.push(previous);
  if (selection.upcoming) seasons.push(presentCalendar(selection.upcoming, "upcoming"));
  const sessionKinds: Record<string, string> = {
    "Practice 1": "practice1", "Practice 2": "practice2", "Practice 3": "practice3",
    Qualifying: "qualifying", Race: "race", Sprint: "sprint",
    "Sprint Qualifying": "sprintQualifying", "Sprint Shootout": "sprintShootout",
  };
  const enriched = await Promise.all(seasons.map(async view => {
    if (!view.races.some(race => race.meetingKey && race.status !== "cancelled" &&
      !race.sessions?.some(session => session.kind !== "weekend" && session.startsAt))) return view;
    const published = await getPublishedSessions(Number(view.id)).catch(() => []);
    return { ...view, races: view.races.map(race => {
      const schedule = new Map(race.sessions?.map(row => [row.kind, row]));
      for (const row of published) {
        if (row.meetingKey !== race.meetingKey || !Object.hasOwn(sessionKinds, row.name)) continue;
        const kind = sessionKinds[row.name];
        if (row.cancelled) schedule.set(kind, { kind, startsAt: null, cancelled: true });
        else if (!schedule.get(kind)?.startsAt) schedule.set(kind, { kind, startsAt: row.startsAt, date: row.startsAt?.slice(0, 10) });
      }
      return { ...race, sessions: [...schedule.values()] };
    }) };
  }));
  return { primaryId: primary.id, seasons: await enrichHomepage(enriched), refreshAt: selection.refreshAt, evaluatedAt: now.valueOf() };
}
