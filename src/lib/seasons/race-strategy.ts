import "server-only";

import { unstable_cache } from "next/cache";
import { and, eq } from "drizzle-orm";
import type { Race, SeasonView } from "@/data/seasons";
import { buildRaceStrategy } from "@/lib/strategy/stints";
import { laps, pitStops, raceControl, sessions, synchronizationHistory, tyreStints, withDatabase } from "../db/index";
import { openF1 } from "../f1/openf1";
import { f1DataTag } from "./cache-tag";
import { loadMeetingSessions, resultsForSession } from "./weekend-data";

const importedStrategy = unstable_cache(async (season: number, round: number) => withDatabase(async db => {
  const [session] = await db.select({
    id: sessions.id, key: sessions.openF1SessionKey,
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
  return { key: session.key, stints, laps: raceLaps, pits, messages, complete: completed.length > 0 };
}), ["strategy-imported-v1"], { tags: [f1DataTag], revalidate: 60 });

const historicalDrivers = unstable_cache(openF1.getHistoricalDrivers,
  ["strategy-openf1-drivers-v1"], { tags: [f1DataTag], revalidate: 900 });

const historicalStrategy = unstable_cache(openF1.getHistoricalRaceStrategy,
  ["strategy-openf1-v1"], { tags: [f1DataTag], revalidate: 300 });

export async function loadRaceStrategy(season: SeasonView, race: Race) {
  if (season.source !== "f1" || race.status !== "completed") return null;
  const year = Number(season.id);
  const imported = process.env.DATABASE_URL && race.round !== null
    ? await importedStrategy(year, race.round).catch(() => null) : null;
  const complete = imported?.complete === true && imported.stints.length > 0 && imported.laps.length > 0;
  let key = imported?.key;
  if (!complete && !key && race.meetingKey) {
    const historical = await loadMeetingSessions(year, race.meetingKey).catch(() => []);
    key = historical.find(session => session.name === "Race")?.sessionKey;
  }
  const live = !complete && key ? await historicalStrategy(key).catch(() => null) : null;
  const published = live?.session.season === year && (!race.meetingKey || live.session.meetingKey === race.meetingKey) ? live : null;
  const stints = published?.stints?.length ? published.stints : imported?.stints;
  if (!stints?.length) return null;

  const classification = await resultsForSession(season, race, "race").catch(() => []);
  const classified = new Set(classification.map(row => row.number));
  const roster = key && stints.some(row => !classified.has(row.driverNumber))
    ? await historicalDrivers(key).catch(() => []) : [];
  return buildRaceStrategy({
    stints,
    laps: published?.laps?.length ? published.laps : imported?.laps ?? null,
    pits: published?.pits ?? (complete ? imported.pits : null),
    messages: published?.messages?.length ? published.messages : complete ? imported.messages : null,
  }, [
    ...classification,
    ...roster.flatMap(row => row.name && !classified.has(row.driverNumber)
      ? [{ number: row.driverNumber, driver: row.name, team: row.team }] : []),
  ]);
}
