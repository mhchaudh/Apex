import "server-only";

import { unstable_cache } from "next/cache";
import { f1DataTag } from "./cache-tag";
import { and, eq } from "drizzle-orm";
import { driverNumberMedia, driverPortraitMedia, teamMedia } from "@/data/motorsport-media";
import type { Driver, SeasonView } from "@/data/seasons";
import { completedRounds } from "@/data/standings";
import { constructors, drivers, seasonEntries, sessionResults, sessions, withDatabase } from "../db/index";
import { openF1 } from "../f1/openf1";
import { getDriverResults } from "./catalog";
import { loadChampionship } from "./championship";

const storedRaceResults = unstable_cache(async (year: number, driverId: string) => withDatabase(async db => {
  const [results, rounds] = await Promise.all([
    db.select({
      round: sessions.round, number: seasonEntries.carNumber,
      constructorId: constructors.id, teamName: constructors.name, nationality: drivers.nationality,
      position: sessionResults.position, classification: sessionResults.classification,
      grid: sessionResults.gridPosition, points: sessionResults.points, status: sessionResults.status,
    }).from(sessions).innerJoin(sessionResults, eq(sessions.id, sessionResults.sessionId))
      .innerJoin(seasonEntries, eq(sessionResults.entryId, seasonEntries.id))
      .innerJoin(drivers, eq(seasonEntries.driverId, drivers.id))
      .leftJoin(constructors, eq(seasonEntries.constructorId, constructors.id))
      .where(and(eq(sessions.season, year), eq(sessions.kind, "race"), eq(seasonEntries.driverId, driverId))),
    db.selectDistinct({ round: sessions.round }).from(sessions)
      .innerJoin(sessionResults, eq(sessions.id, sessionResults.sessionId))
      .where(and(eq(sessions.season, year), eq(sessions.kind, "race"))),
  ]);
  return { results, rounds };
}), ["profile-season-races-v1"], { tags: [f1DataTag], revalidate: 60 });

const historicalSessions = unstable_cache(openF1.getSessions, ["weekend-historical-sessions-v1"], { tags: [f1DataTag], revalidate: 300 });
const sessionDrivers = unstable_cache(openF1.getHistoricalDrivers, ["profile-session-driver-v1"], { tags: [f1DataTag], revalidate: 900 });

function officialPortrait(url: string | null | undefined) {
  if (!url) return null;
  try {
    const image = new URL(url);
    return image.protocol === "https:" && ["www.formula1.com", "media.formula1.com"].includes(image.host)
      ? image.href : null;
  } catch {
    return null;
  }
}

export async function loadDriverProfile(season: SeasonView, driver: Driver) {
  const rounds = completedRounds(season.races);
  const latestRound = rounds[0]?.round;
  const year = Number(season.id);
  const available = new Map(rounds.map(race => [race.round, race]));
  const enabled = season.source === "f1";
  const imported = enabled && process.env.DATABASE_URL
    ? await storedRaceResults(year, driver.id).catch(() => null) : null;
  const importedRounds = new Set(imported?.rounds.map(row => row.round));
  const needsProvider = enabled && (!rounds.length || rounds.some(race => !importedRounds.has(race.round)));
  const [providerRows, standing] = await Promise.all([
    needsProvider ? getDriverResults(year, driver.id).catch(() => null) : null,
    enabled && latestRound !== undefined
      ? loadChampionship(season.id, latestRound, "drivers").then(rows => rows.find(row => row.id === driver.id)).catch(() => undefined)
      : undefined,
  ]);

  const published = providerRows?.filter(row => row.season === year && row.driver.driverId === driver.id) ?? [];
  const byRound = new Map(published.map(row => [row.round, {
    round: row.round, number: row.carNumber, constructorId: row.constructor?.constructorId ?? null,
    teamName: row.constructor?.name ?? null, nationality: row.driver.nationality,
    position: row.position, classification: row.classification, grid: row.gridPosition,
    status: row.status, points: row.points,
  }]));
  for (const row of imported?.results ?? []) byRound.set(row.round, row);

  const results = Array.from(byRound.values()).toSorted((a, b) => b.round - a.round).flatMap(row => {
    const race = available.get(row.round);
    return race ? [{ ...row, race }] : [];
  });
  const latest = results[0];
  const team = latest?.constructorId && latest.teamName
    ? { id: latest.constructorId, name: latest.teamName, ...teamMedia(season.id, latest.constructorId) }
    : standing?.team ?? driver.team;
  const number = results.find(row => row.number > 0)?.number ?? standing?.number ?? driver.number;
  const nationality = results.find(row => row.nationality)?.nationality ?? published.find(row => row.driver.nationality)?.driver.nationality ?? driver.nationality;
  const classified = results.filter(row => /^[0-9]+$/.test(row.classification) && row.position > 0);
  const complete = enabled && rounds.length > 0 && (providerRows !== null || rounds.every(race => importedRounds.has(race.round)));
  const portraits: string[] = [];
  const seasonPortrait = driverPortraitMedia(season.id, driver.id);
  if (seasonPortrait) portraits.push(seasonPortrait);
  if (latest?.race.meetingKey && latest.number > 0) {
    const historical = await historicalSessions(year, latest.race.meetingKey).catch(() => []);
    const raceSession = historical.find(session => session.name === "Race");
    if (raceSession) {
      const roster = await sessionDrivers(raceSession.sessionKey, latest.number).catch(() => []);
      const normalize = (name: string) => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
      const match = roster.find(entry => entry.name && normalize(entry.name) === normalize(driver.name));
      const headshot = officialPortrait(match?.headshotUrl);
      if (headshot) {
        // Legacy Formula 1 headshots may point at the one-column thumbnail.
        const original = headshot.replace(/\.transform\/[^/]+\/image\.[a-z]+$/i, "");
        portraits.push(...new Set([original, headshot]));
      }
    }
  }

  return {
    name: driver.name, team, number, nationality, portraits, results,
    artwork: driverNumberMedia(season.id, driver.id, number, team?.color),
    position: standing?.position ?? driver.position ?? null,
    points: standing?.points ?? driver.points,
    wins: standing?.wins ?? (complete ? classified.filter(row => row.position === 1).length : null),
    podiums: complete ? classified.filter(row => row.position <= 3).length : null,
    // Use the published Grand Prix starting grid, which reflects applied grid penalties.
    poles: complete && results.every(row => row.grid !== null) ? results.filter(row => row.grid === 1).length : null,
  };
}
