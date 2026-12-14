import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, isNull, lte, ne, or, sql, type SQL } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import {
  constructorStandings, constructors, drivers, driverStandings, laps, pitStops, raceControl,
  raceRecaps, raceWeekends, seasonEntries, sessionResults, sessions, synchronizationHistory, tyreStints,
} from "../db/schema.ts";
import type { ImportDatabase } from "../db/import-store.ts";
import type { RaceRecap } from "./types.ts";

type RecapKey = { season: number; round: number };

function digest(table: PgTable, where: SQL) {
  return sql`(select md5(coalesce(jsonb_agg(to_jsonb(${table}) order by to_jsonb(${table}))::text, '[]'))
    from ${table} where ${where})`;
}

export async function recapSyncState(db: ImportDatabase, { season, round }: RecapKey) {
  const [session] = await db.select({ id: sessions.id, name: raceWeekends.name })
    .from(sessions).innerJoin(raceWeekends, and(eq(raceWeekends.season, sessions.season), eq(raceWeekends.round, sessions.round)))
    .where(and(eq(sessions.season, season), eq(sessions.round, round), eq(sessions.kind, "race"),
      eq(sessions.cancelled, false), eq(raceWeekends.cancelled, false),
      sql`exists (select 1 from ${sessionResults} where ${sessionResults.sessionId} = ${sessions.id}
        and ${sessionResults.position} = 1 and ${sessionResults.classification} = '1')`));
  if (!session) return null;

  const [sync] = await db.select({ finishedAt: synchronizationHistory.finishedAt }).from(synchronizationHistory)
    .where(and(eq(synchronizationHistory.taskKey, `jolpica:weekend:${season}:${round}`), eq(synchronizationHistory.status, "succeeded")))
    .orderBy(desc(synchronizationHistory.finishedAt)).limit(1);
  return sync?.finishedAt ? { sessionId: session.id, name: session.name, syncedAt: sync.finishedAt } : null;
}

export async function recapVersion(db: ImportDatabase, { season, round }: RecapKey, sessionId: string) {
  const rounds = round > 1 ? [round - 1, round] : [round];
  const [row] = await db.select({
    value: sql<string>`md5(concat_ws(':', 'race-recap-v1',
      ${digest(sessionResults, eq(sessionResults.sessionId, sessionId))},
      ${digest(driverStandings, and(eq(driverStandings.season, season), inArray(driverStandings.round, rounds))!)},
      ${digest(constructorStandings, and(eq(constructorStandings.season, season), inArray(constructorStandings.round, rounds))!)},
      ${digest(laps, eq(laps.sessionId, sessionId))},
      ${digest(tyreStints, eq(tyreStints.sessionId, sessionId))},
      ${digest(pitStops, eq(pitStops.sessionId, sessionId))},
      ${digest(raceControl, eq(raceControl.sessionId, sessionId))}))`,
  }).from(sessions).where(eq(sessions.id, sessionId));
  return row?.value ?? null;
}

export async function readRecapEvidence(db: ImportDatabase, { season, round }: RecapKey, sessionId: string) {
  const rounds = round > 1 ? [round - 1, round] : [round];
  const [results, driverTable, constructorTable, lapRows, stints, pits, messages] = await Promise.all([
    db.select({
      position: sessionResults.position, classification: sessionResults.classification,
      grid: sessionResults.gridPosition, laps: sessionResults.lapsCompleted, number: seasonEntries.carNumber,
      name: sql<string>`concat(${drivers.givenName}, ' ', ${drivers.familyName})`,
      team: constructors.name, fastestLap: sessionResults.fastestLap,
    }).from(sessionResults)
      .innerJoin(seasonEntries, eq(seasonEntries.id, sessionResults.entryId))
      .innerJoin(drivers, eq(drivers.id, seasonEntries.driverId))
      .leftJoin(constructors, eq(constructors.id, seasonEntries.constructorId))
      .where(eq(sessionResults.sessionId, sessionId)),
    db.select({
      round: driverStandings.round, position: driverStandings.position, points: driverStandings.points,
      name: sql<string>`concat(${drivers.givenName}, ' ', ${drivers.familyName})`,
    }).from(driverStandings).innerJoin(drivers, eq(drivers.id, driverStandings.driverId))
      .where(and(eq(driverStandings.season, season), inArray(driverStandings.round, rounds))),
    db.select({
      round: constructorStandings.round, position: constructorStandings.position, points: constructorStandings.points, name: constructors.name,
    }).from(constructorStandings).innerJoin(constructors, eq(constructors.id, constructorStandings.constructorId))
      .where(and(eq(constructorStandings.season, season), inArray(constructorStandings.round, rounds))),
    db.select().from(laps).where(eq(laps.sessionId, sessionId)),
    db.select().from(tyreStints).where(eq(tyreStints.sessionId, sessionId)),
    db.select().from(pitStops).where(eq(pitStops.sessionId, sessionId)),
    db.select().from(raceControl).where(eq(raceControl.sessionId, sessionId)),
  ]);
  return { results, driverTable, constructorTable, lapRows, stints, pits, messages };
}

export type RecapEvidence = Awaited<ReturnType<typeof readRecapEvidence>>;

function cacheKey({ season, round }: RecapKey) {
  return and(eq(raceRecaps.season, season), eq(raceRecaps.round, round));
}

export async function readCachedRecap(db: ImportDatabase, key: RecapKey) {
  const [row] = await db.select().from(raceRecaps).where(cacheKey(key));
  return row;
}

export async function claimRecap(db: ImportDatabase, key: RecapKey, version: string) {
  const leaseId = randomUUID();
  const leaseUntil = sql`clock_timestamp() + interval '65 seconds'`;
  const rows = await db.insert(raceRecaps).values({ ...key, leaseId, leaseUntil }).onConflictDoUpdate({
    target: [raceRecaps.season, raceRecaps.round], set: { leaseId, leaseUntil },
    setWhere: and(
      or(isNull(raceRecaps.dataVersion), ne(raceRecaps.dataVersion, version)),
      or(isNull(raceRecaps.leaseUntil), lte(raceRecaps.leaseUntil, sql`clock_timestamp()`)),
    ),
  }).returning({ lease: raceRecaps.leaseId });
  return rows[0]?.lease ?? null;
}

export async function finishRecap(db: ImportDatabase, key: RecapKey, leaseId: string, value?: { version: string; recap: RaceRecap }) {
  const [row] = await db.update(raceRecaps).set({
    leaseId: null, leaseUntil: null,
    ...(value ? { dataVersion: value.version, body: value.recap, generatedAt: sql`clock_timestamp()` } : {}),
  }).where(and(cacheKey(key), eq(raceRecaps.leaseId, leaseId))).returning({ generatedAt: raceRecaps.generatedAt });
  return row;
}
