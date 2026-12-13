import "server-only";

import { unstable_cache } from "next/cache";
import { f1DataTag } from "./cache-tag";
import { and, desc, eq, lte } from "drizzle-orm";
import { driverNumberMedia, teamMedia } from "@/data/motorsport-media";
import type { Championship, ChampionshipRow } from "@/data/standings";
import { constructors, constructorStandings, drivers, driverStandings, seasonEntries, sessionResults, sessions, withDatabase } from "../db/index";
import { getConstructorStandings, getDriverRaceEntryAtRound, getDriverStandings, getRoundResults } from "./catalog";

const storedDrivers = unstable_cache(async (year: number, round: number) => withDatabase(async db => {
  const standings = await db.select({
    id: drivers.id, givenName: drivers.givenName, familyName: drivers.familyName,
    position: driverStandings.position, classification: driverStandings.classification,
    points: driverStandings.points, wins: driverStandings.wins,
  }).from(driverStandings).innerJoin(drivers, eq(drivers.id, driverStandings.driverId))
    .where(and(eq(driverStandings.season, year), eq(driverStandings.round, round)));
  if (!standings.length) return [];
  const entries = await db.selectDistinctOn([seasonEntries.driverId], {
    driverId: seasonEntries.driverId, number: seasonEntries.carNumber, teamId: constructors.id, teamName: constructors.name,
  }).from(sessions).innerJoin(sessionResults, eq(sessionResults.sessionId, sessions.id))
    .innerJoin(seasonEntries, eq(seasonEntries.id, sessionResults.entryId))
    .leftJoin(constructors, eq(constructors.id, seasonEntries.constructorId))
    .where(and(eq(sessions.season, year), eq(sessions.kind, "race"), lte(sessions.round, round)))
    .orderBy(seasonEntries.driverId, desc(sessions.round), sessionResults.position);
  return standings.map(row => ({ ...row, entry: entries.find(entry => entry.driverId === row.id) }));
}), ["standings-stored-drivers-v1"], { tags: [f1DataTag], revalidate: 60 });

const storedConstructors = unstable_cache(async (year: number, round: number) => withDatabase(db =>
  db.select({
    id: constructors.id, name: constructors.name, position: constructorStandings.position,
    classification: constructorStandings.classification, points: constructorStandings.points, wins: constructorStandings.wins,
  }).from(constructorStandings).innerJoin(constructors, eq(constructors.id, constructorStandings.constructorId))
    .where(and(eq(constructorStandings.season, year), eq(constructorStandings.round, round)))),
["standings-stored-constructors-v1"], { tags: [f1DataTag], revalidate: 60 });

export async function loadChampionship(season: string, round: number, kind: Championship): Promise<ChampionshipRow[]> {
  const year = Number(season);
  const team = (id: string | null | undefined, name: string | null | undefined) =>
    id && name ? { id, name, ...teamMedia(season, id) } : null;
  const sorted = (rows: ChampionshipRow[]) =>
    rows.sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity));

  if (kind === "constructors") {
    const imported = process.env.DATABASE_URL ? await storedConstructors(year, round).catch(() => []) : [];
    if (imported.length) return sorted(imported.map(row => ({ ...row, team: team(row.id, row.name) })));
    const rows = await getConstructorStandings(year, round);
    return sorted(rows.filter(row => row.season === year && row.round === round).flatMap(({ constructor, position, classification, points, wins }) => {
      const { constructorId: id, name } = constructor;
      return id ? [{ id, name, position, classification, points, wins, team: team(id, name) }] : [];
    }));
  }

  const imported = process.env.DATABASE_URL ? await storedDrivers(year, round).catch(() => []) : [];
  if (imported.length) return sorted(await Promise.all(imported.map(async ({ entry, givenName, familyName, ...row }) => {
    const previous = entry?.number ? undefined : await getDriverRaceEntryAtRound(year, row.id, round);
    const number = entry?.number || previous?.carNumber;
    const affiliation = team(entry?.teamId, entry?.teamName) ??
      team(previous?.constructor?.constructorId, previous?.constructor?.name);
    return {
      ...row, name: `${givenName} ${familyName}`, team: affiliation, number,
      numberArtwork: driverNumberMedia(season, row.id, number ?? null, affiliation?.color),
    };
  })));

  const [rows, results] = await Promise.all([
    getDriverStandings(year, round),
    getRoundResults(year, round).catch(() => []),
  ]);
  const entries = new Map(results.filter(row => row.season === year && row.round === round && row.carNumber > 0)
    .map(row => [row.driver.driverId, row]));
  return sorted(await Promise.all(rows.filter(row => row.season === year && row.round === round).map(async row => {
    const { driverId: id, givenName, familyName } = row.driver;
    const entry = entries.get(id) ?? await getDriverRaceEntryAtRound(year, id, round);
    const constructor = entry?.constructor ?? (row.constructors.length === 1 ? row.constructors[0] : null);
    const affiliation = team(constructor?.constructorId, constructor?.name);
    return {
      id, name: `${givenName} ${familyName}`, team: affiliation, number: entry?.carNumber,
      position: row.position, classification: row.classification, points: row.points, wins: row.wins,
      numberArtwork: driverNumberMedia(season, id, entry?.carNumber ?? null, affiliation?.color),
    };
  })));
}
