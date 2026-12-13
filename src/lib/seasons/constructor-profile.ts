import "server-only";

import { unstable_cache } from "next/cache";
import { f1DataTag } from "./cache-tag";
import { and, eq } from "drizzle-orm";
import { driverNumberMedia, teamMedia } from "@/data/motorsport-media";
import type { SeasonView } from "@/data/seasons";
import { completedRounds } from "@/data/standings";
import { constructors, drivers, seasonEntries, sessionResults, sessions, withDatabase } from "../db/index";
import { jolpica } from "../f1/index";
import { loadChampionship } from "./championship";

const publishedResults = unstable_cache(jolpica.getConstructorRaceResults, ["profile-constructor-races-v1"], { tags: [f1DataTag], revalidate: 900 });
const seasonConstructors = unstable_cache(jolpica.getConstructors, ["profile-season-constructors-v1"], { tags: [f1DataTag], revalidate: 900 });

const storedResults = unstable_cache(async (year: number, constructorId: string) => withDatabase(async db => {
  const [results, rounds, identity] = await Promise.all([
    db.select({
      round: sessions.round, driverId: drivers.id, givenName: drivers.givenName, familyName: drivers.familyName,
      number: seasonEntries.carNumber, position: sessionResults.position, classification: sessionResults.classification,
      points: sessionResults.points, grid: sessionResults.gridPosition, status: sessionResults.status,
    }).from(sessions).innerJoin(sessionResults, eq(sessions.id, sessionResults.sessionId))
      .innerJoin(seasonEntries, eq(sessionResults.entryId, seasonEntries.id))
      .innerJoin(drivers, eq(seasonEntries.driverId, drivers.id))
      .where(and(eq(sessions.season, year), eq(sessions.kind, "race"), eq(seasonEntries.constructorId, constructorId))),
    db.selectDistinct({ round: sessions.round }).from(sessions)
      .innerJoin(sessionResults, eq(sessionResults.sessionId, sessions.id))
      .where(and(eq(sessions.season, year), eq(sessions.kind, "race"))),
    db.select({ nationality: constructors.nationality }).from(constructors).where(eq(constructors.id, constructorId)),
  ]);
  return { results, rounds, nationality: identity[0]?.nationality };
}), ["profile-constructor-stored-v1"], { tags: [f1DataTag], revalidate: 60 });

export async function loadConstructorProfile(season: SeasonView, constructorId: string) {
  const rosterTeam = season.teams.find(team => team.id === constructorId);
  if (season.source === "demo" && !rosterTeam) return null;

  const year = Number(season.id);
  const rounds = completedRounds(season.races);
  const enabled = season.source === "f1";
  const imported = enabled && process.env.DATABASE_URL
    ? await storedResults(year, constructorId).catch(() => null) : null;
  const importedRounds = new Set(imported?.rounds.map(race => race.round));
  const completeImport = rounds.length > 0 && rounds.every(race => importedRounds.has(race.round));
  const [provider, metadata, standings] = await Promise.all([
    enabled && !completeImport ? publishedResults(year, constructorId).catch(() => null) : null,
    enabled ? seasonConstructors(year).catch(() => []) : [],
    enabled && rounds[0] ? loadChampionship(season.id, rounds[0].round, "constructors").catch(() => []) : [],
  ]);

  const standing = standings.find(row => row.id === constructorId);
  const identity = metadata.find(row => row.constructorId === constructorId);
  const published = provider?.filter(row => row.season === year && row.constructor?.constructorId === constructorId) ?? [];
  const name = identity?.name ?? standing?.name ?? published[0]?.constructor?.name ?? rosterTeam?.name;
  if (!name) return null;

  const team = { id: constructorId, name, ...teamMedia(season.id, constructorId) };
  const entries = new Map(published.map(row => [`${row.round}:${row.driver.driverId}`, {
    round: row.round, driverId: row.driver.driverId, givenName: row.driver.givenName, familyName: row.driver.familyName,
    number: row.carNumber, position: row.position, classification: row.classification,
    points: row.points, grid: row.gridPosition, status: row.status,
  }]));
  for (const row of imported?.results ?? []) entries.set(`${row.round}:${row.driverId}`, row);
  const raceEntries = Array.from(entries.values());
  const results = rounds.flatMap(race => {
    const rows = raceEntries.filter(entry => entry.round === race.round).sort((a, b) => a.position - b.position);
    return rows.length ? [{ race, rows, points: rows.reduce((total, row) => total + row.points, 0) }] : [];
  });
  const allResults = results.flatMap(result => result.rows);
  const complete = rounds.length > 0 && (completeImport || provider !== null);
  const isPodium = (row: (typeof allResults)[number]) => /^[1-3]$/.test(row.classification);
  const lineup = Array.from(new Set(allResults.map(row => row.driverId)), id => {
    const rows = allResults.filter(row => row.driverId === id);
    const latest = rows[0];
    const number = rows.find(row => row.number > 0)?.number ?? null;
    return {
      id, name: `${latest.givenName} ${latest.familyName}`, number,
      artwork: driverNumberMedia(season.id, id, number, team.color),
      starts: rows.filter(row => !/^(?:did not start|dns|did not qualify|withdrew|withdrawn)$/i.test(row.status ?? "") &&
        !/^(?:W|F|DNS|DNQ)$/.test(row.classification)).length,
      points: rows.reduce((total, row) => total + row.points, 0),
      podiums: rows.filter(isPodium).length,
    };
  }).sort((a, b) => b.starts - a.starts || b.points - a.points);

  return {
    team, nationality: identity?.nationality ?? published[0]?.constructor?.nationality ?? imported?.nationality,
    position: standing?.position ?? rosterTeam?.position,
    points: standing?.points ?? rosterTeam?.points,
    wins: standing?.wins ?? (complete ? allResults.filter(row => row.classification === "1").length : null),
    podiums: complete ? allResults.filter(isPodium).length : null,
    poles: complete && allResults.every(row => row.grid !== null) ? allResults.filter(row => row.grid === 1).length : null,
    lineup, results, complete,
  };
}
