import "server-only";

import { unstable_cache } from "next/cache";
import { and, eq } from "drizzle-orm";
import type { Race, SeasonView } from "@/data/seasons";
import { buildRaceStrategy, type StrategySamples } from "@/lib/strategy/stints";
import { laps, pitStops, raceControl, sessions, synchronizationHistory, tyreStints, withDatabase } from "../db/index";
import { openF1 } from "../f1/openf1";
import { f1DataTag } from "./cache-tag";
import { loadMeetingSessions, resultsForSession } from "./weekend-data";

const importedStrategy = unstable_cache(async (season: number, round: number) => withDatabase(async db => {
  const [session] = await db.select({
    id: sessions.id, key: sessions.openF1SessionKey, startsAt: sessions.startsAt,
  }).from(sessions).where(and(eq(sessions.season, season), eq(sessions.round, round), eq(sessions.kind, "race"),
    eq(sessions.cancelled, false)));
  if (!session?.key) return null;

  const [stints, raceLaps, pits, messages, completed] = await Promise.all([
    db.select().from(tyreStints).where(eq(tyreStints.sessionId, session.id)),
    db.select().from(laps).where(eq(laps.sessionId, session.id)),
    db.select().from(pitStops).where(eq(pitStops.sessionId, session.id)),
    db.select().from(raceControl).where(eq(raceControl.sessionId, session.id)),
    db.select({ id: synchronizationHistory.id }).from(synchronizationHistory).where(and(
      eq(synchronizationHistory.taskKey, `openf1:session:${session.key}:${session.id}`),
      eq(synchronizationHistory.status, "succeeded"),
    )).limit(1),
  ]);
  return { key: session.key, startsAt: session.startsAt, stints, laps: raceLaps, pits, messages, complete: completed.length > 0 };
}), ["strategy-imported-v1"], { tags: [f1DataTag], revalidate: 60 });

const historicalDrivers = unstable_cache(openF1.getHistoricalDrivers,
  ["strategy-openf1-drivers-v1"], { tags: [f1DataTag], revalidate: 900 });

const historicalPitStops = unstable_cache(openF1.getPitStops,
  ["strategy-openf1-pits-v1"], { tags: [f1DataTag], revalidate: 900 });

const historicalStrategy = unstable_cache(openF1.getHistoricalRaceStrategy,
  ["strategy-openf1-v3"], { tags: [f1DataTag], revalidate: 300 });

export async function loadHistoricalRaceObservations(season: SeasonView, race: Race, requireRaceControl = false) {
  if (season.source !== "f1" || race.status !== "completed") return null;
  const year = Number(season.id);
  const imported = process.env.DATABASE_URL && race.round !== null
    ? await importedStrategy(year, race.round).catch(() => null) : null;
  const complete = imported?.complete === true && imported.stints.length > 0 && imported.laps.length > 0;
  const fetchHistorical = !complete || (requireRaceControl && !imported.messages.length);
  let key = imported?.key;
  if (!key && race.meetingKey) {
    const historical = await loadMeetingSessions(year, race.meetingKey).catch(() => []);
    key = historical.find(session => session.name === "Race")?.sessionKey;
  }
  const live = fetchHistorical && key ? await historicalStrategy(key).catch(() => null) : null;
  const published = live?.session.season === year && (!race.meetingKey || live.session.meetingKey === race.meetingKey) ? live : null;
  const stints = published?.stints?.length ? published.stints : imported?.stints ?? [];
  const recordedPits = imported?.pits.length || complete ? imported.pits : null;
  // OpenF1 can publish stationary readings hours after the first successful import.
  const stationaryCoverageStart = Date.UTC(2024, 9, 20);
  const refreshPitTiming = complete && (race.endsAt ?? Date.parse(imported.startsAt ?? "")) >= stationaryCoverageStart &&
    imported.pits.some(stop => stop.stopDurationSeconds === null || stop.laneDurationSeconds === null);
  const refreshedPits = refreshPitTiming && key !== undefined ? await historicalPitStops(key).catch(() => null) : null;
  const pitKey = (row: { driverNumber: number; lapNumber: number; timestamp: string }) =>
    `${row.driverNumber}:${row.lapNumber}:${Date.parse(row.timestamp)}`;
  const pitRows = refreshedPits?.length ? refreshedPits : published?.pits;
  const merged = new Map<string, NonNullable<StrategySamples["pits"]>[number]>((recordedPits ?? []).map(stop => [pitKey(stop), stop]));
  for (const row of pitRows ?? []) {
    const previous = merged.get(pitKey(row));
    merged.set(pitKey(row), {
      ...row,
      stopDurationSeconds: row.stopDurationSeconds ?? previous?.stopDurationSeconds ?? null,
      laneDurationSeconds: row.laneDurationSeconds ?? previous?.laneDurationSeconds ?? null,
    });
  }
  const pits = recordedPits || pitRows ? Array.from(merged.values()) : null;
  const messages = published?.messages?.length ? published.messages : imported?.messages ?? null;
  const raceLaps = published?.laps?.length ? published.laps : imported?.laps ?? null;
  if (!stints.length && !pits?.length && !messages?.length && !(requireRaceControl && key)) return null;

  const classification = await resultsForSession(season, race, "race").catch(() => []);
  const classified = new Set(classification.map(row => row.number));
  const roster = key && [...stints, ...(pits ?? [])].some(row => !classified.has(row.driverNumber))
    ? await historicalDrivers(key).catch(() => []) : [];
  return {
    sessionKey: key,
    samples: { stints, laps: raceLaps, pits, messages },
    classification,
    drivers: [
      ...classification,
      ...roster.flatMap(row => row.name && !classified.has(row.driverNumber)
        ? [{ number: row.driverNumber, driver: row.name, team: row.team }] : []),
    ],
  };
}

export async function loadRaceStrategy(season: SeasonView, race: Race) {
  const raceData = await loadHistoricalRaceObservations(season, race);
  return raceData && (raceData.samples.stints.length || raceData.samples.pits?.length)
    ? buildRaceStrategy(raceData.samples, raceData.drivers) : null;
}
