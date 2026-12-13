import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { f1DataTag } from "./cache-tag";
import type { SeasonCatalog, SeasonView } from "../../data/seasons.ts";
import { jolpica, openF1 } from "../f1/index.ts";
import { openF1SessionKinds } from "../f1/openf1.ts";
import { addChampionship, presentCalendar } from "./presentation.ts";
import { enrichHomepage } from "./homepage-data.ts";
import { resolveSeasons } from "./resolve.ts";

const cacheOptions = { tags: [f1DataTag], revalidate: 900 };
const getCalendar = unstable_cache(jolpica.getCalendar, ["season-calendar-v1"], cacheOptions);
const getPublishedSessions = unstable_cache(openF1.getPublishedSessions, ["published-sessions-v1"], cacheOptions);
const getMeetings = unstable_cache(openF1.getMeetingSchedules, ["season-meetings-v1"], cacheOptions);
const getWinners = unstable_cache(jolpica.getRaceWinners, ["season-winners-v1"], cacheOptions);
export const getDriverStandings = unstable_cache(jolpica.getDriverStandings, ["season-driver-standings-v1"], cacheOptions);
export const getConstructorStandings = unstable_cache(jolpica.getConstructorStandings, ["season-constructor-standings-v1"], cacheOptions);
export const getDriverResults = unstable_cache(jolpica.getDriverRaceResults, ["season-driver-classifications-v1"], cacheOptions);
export const getRoundResults = unstable_cache(jolpica.getRaceResults, ["season-round-classifications-v1"], cacheOptions);

export async function getDriverRaceEntryAtRound(year: number, driverId: string, round: number) {
  const results = await getDriverResults(year, driverId).catch(() => []);
  return results.filter(row => row.season === year && row.driver.driverId === driverId && row.round <= round && row.carNumber > 0)
    .reduce<(typeof results)[number] | undefined>((latest, row) =>
      !latest || row.round > latest.round ? row : latest, undefined);
}

export const loadSeasonCatalog = cache(async (now = new Date()): Promise<SeasonCatalog | null> => {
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
      getDriverStandings(calendar.year).catch(() => []),
      getConstructorStandings(calendar.year).catch(() => []),
      latest?.race.round != null ? getRoundResults(calendar.year, latest.race.round).catch(() => []) : [],
    ]);
    // Use the most recent classification in this season for drivers absent from the latest race.
    const classifiedIds = new Set(results.map(row => row.driver.driverId));
    const missing = results.length ? drivers.filter(row => !classifiedIds.has(row.driver.driverId)).slice(0, 6) : [];
    const round = latest?.race.round;
    const recentEntries = round == null ? [] : await Promise.all(missing.map(({ driver }) =>
      getDriverRaceEntryAtRound(calendar.year, driver.driverId, round)));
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
  const enriched = await Promise.all(seasons.map(async view => {
    if (!view.races.some(race => race.meetingKey && race.status !== "cancelled" &&
      !race.sessions?.some(session => session.kind !== "weekend" && session.startsAt))) return view;
    const published = await getPublishedSessions(Number(view.id)).catch(() => []);
    return { ...view, races: view.races.map(race => {
      const schedule = new Map(race.sessions?.map(row => [row.kind, row]));
      for (const row of published) {
        if (row.meetingKey !== race.meetingKey || !Object.hasOwn(openF1SessionKinds, row.name)) continue;
        const kind = openF1SessionKinds[row.name];
        if (row.cancelled) schedule.set(kind, { kind, startsAt: null, cancelled: true });
        else if (!schedule.get(kind)?.startsAt) schedule.set(kind, { kind, startsAt: row.startsAt, date: row.startsAt?.slice(0, 10) });
      }
      return { ...race, sessions: [...schedule.values()] };
    }) };
  }));
  return { primaryId: primary.id, seasons: await enrichHomepage(enriched), refreshAt: selection.refreshAt, evaluatedAt: now.valueOf() };
});
