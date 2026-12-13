import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import type { Race, RaceResult, Driver, Constructor, DriverStanding, ConstructorStanding } from "../f1/jolpica.ts";
import type { openF1 } from "../f1/openf1.ts";
import { sessionId, type SeasonCalendar, type matchHistoricalSessions } from "./import-plan.ts";
import { type ImportTransaction, upsert } from "./import-store.ts";
import * as schema from "./schema.ts";

type MatchedSession = ReturnType<typeof matchHistoricalSessions>[number];
type SessionData = Awaited<ReturnType<typeof openF1.getHistoricalSessionData>>;

export async function saveRoster(tx: ImportTransaction, drivers: Driver[], constructors: Constructor[]) {
  await upsert(tx, schema.drivers, drivers.map(({ driverId, givenName, familyName, code, nationality, birthDate }) =>
    ({ id: driverId, givenName, familyName, code, nationality, birthDate })),
  [schema.drivers.id], ["givenName", "familyName", "code", "nationality", "birthDate"]);
  await upsert(tx, schema.constructors, constructors.flatMap(({ constructorId, name, nationality }) =>
    constructorId === null ? [] : [{ id: constructorId, name, nationality }]),
  [schema.constructors.id], ["name", "nationality"]);
}

export async function saveCalendar(tx: ImportTransaction, calendar: SeasonCalendar, historical: MatchedSession[], status: "active" | "completed") {
  const { season, races } = calendar;
  await upsert(tx, schema.seasons, [{ year: season, status }], [schema.seasons.year], ["status"]);
  await upsert(tx, schema.circuits, races.map(({ circuit: { circuitId, ...circuit } }) => ({ id: circuitId, ...circuit })),
    [schema.circuits.id], ["name", "locality", "country", "latitude", "longitude"]);
  await upsert(tx, schema.raceWeekends, races.map(race => ({
    season, round: race.round, circuitId: race.circuit.circuitId, name: race.name, raceDate: race.date,
  })), [schema.raceWeekends.season, schema.raceWeekends.round], ["circuitId", "name", "raceDate"]);

  const scheduled = races.flatMap(race => [
    { ...race, kind: "race" as const },
    ...race.sessions.map(session => ({ ...session, round: race.round })),
  ].map(event => ({
    id: sessionId(season, event.round, event.kind), season, round: event.round,
    kind: event.kind, date: event.date, startsAt: event.startsAt,
  })));
  if (scheduled.length) {
    await tx.insert(schema.sessions).values(scheduled).onConflictDoUpdate({
      target: schema.sessions.id,
      set: {
        date: sql`excluded.date`,
        startsAt: sql`case when excluded.date = ${schema.sessions.date}
          then coalesce(excluded.starts_at, ${schema.sessions.startsAt}) else excluded.starts_at end`,
      },
      setWhere: sql`${schema.sessions.openF1SessionKey} is null`,
    });
  }

  const meetingByRound = new Map(historical.map(({ race, session }) => [race.round, session.meetingKey]));
  for (const [round, openF1MeetingKey] of meetingByRound) {
    await tx.update(schema.raceWeekends).set({ openF1MeetingKey }).where(and(
      eq(schema.raceWeekends.season, season), eq(schema.raceWeekends.round, round),
    ));
  }
  await upsert(tx, schema.sessions, historical.map(({ id, kind, race, session }) => ({
    id, season, round: race.round, kind, name: session.name, startsAt: session.startsAt,
    endsAt: session.endsAt, date: session.startsAt.slice(0, 10), openF1SessionKey: session.sessionKey,
  })), [schema.sessions.id], ["name", "date", "startsAt", "endsAt", "openF1SessionKey"]);
}

export function seasonEntry(result: RaceResult) {
  const season = result.season;
  const driverId = result.driver.driverId;
  const constructorId = result.constructor?.constructorId ?? null;
  return {
    id: JSON.stringify([season, driverId, constructorId, result.carNumber]),
    season, driverId, constructorId, carNumber: result.carNumber,
  };
}

export type WeekendData = {
  results: RaceResult[];
  drivers: DriverStanding[];
  constructors: ConstructorStanding[];
};

function checkRound(race: Pick<Race, "season" | "round">, rows: Iterable<{ season: number; round: number }>) {
  for (const row of rows) {
    if (row.season !== race.season || row.round !== race.round) {
      throw new Error("Jolpica row does not belong to the requested round");
    }
  }
}

export async function saveClassifications(tx: ImportTransaction, race: Pick<Race, "season" | "round">, kind: "race" | "sprint", results: RaceResult[]) {
  if (!results.length) return "deferred";
  checkRound(race, results);
  await saveRoster(tx, results.map(result => result.driver),
    results.flatMap(({ constructor }) => constructor ? [constructor] : []));
  await upsert(tx, schema.seasonEntries, results.map(seasonEntry), [schema.seasonEntries.id]);
  const id = sessionId(race.season, race.round, kind);
  await tx.delete(schema.sessionResults).where(eq(schema.sessionResults.sessionId, id));
  await upsert(tx, schema.sessionResults, results.map(result => ({
    sessionId: id, entryId: seasonEntry(result).id, season: result.season, position: result.position,
    classification: result.classification, points: result.points, gridPosition: result.gridPosition,
    lapsCompleted: result.lapsCompleted, status: result.status, timeText: result.timeText,
    timeMilliseconds: result.timeMilliseconds, fastestLap: result.fastestLap,
  })), [schema.sessionResults.sessionId, schema.sessionResults.entryId, schema.sessionResults.position]);
  return "succeeded";
}

function standingValues({ season, round, position, classification, points, wins }: DriverStanding | ConstructorStanding) {
  return { season, round, position, classification, points, wins };
}

export async function saveWeekend(tx: ImportTransaction, race: Pick<Race, "season" | "round">, data: WeekendData) {
  const { results, drivers, constructors } = data;
  if (!results.length || !drivers.length || !constructors.some(standing => standing.constructor.constructorId !== null)) return "deferred";
  await saveClassifications(tx, race, "race", results);
  return saveChampionshipSnapshots(tx, race, { drivers, constructors });
}

export async function saveChampionshipSnapshots(
  tx: ImportTransaction,
  race: Pick<Race, "season" | "round">,
  { drivers, constructors }: Pick<WeekendData, "drivers" | "constructors">,
  mode: "replace" | "fill" = "replace",
) {
  if (!drivers.length || !constructors.some(standing => standing.constructor.constructorId !== null)) return "deferred";
  checkRound(race, [...drivers, ...constructors]);
  await saveRoster(tx, drivers.map(standing => standing.driver), [
    ...drivers.flatMap(standing => standing.constructors),
    ...constructors.map(standing => standing.constructor),
  ]);

  if (mode === "replace") await tx.delete(schema.driverStandings).where(and(eq(schema.driverStandings.season, race.season),
    eq(schema.driverStandings.round, race.round)));
  await upsert(tx, schema.driverStandings, drivers.map(standing =>
    ({ ...standingValues(standing), driverId: standing.driver.driverId })),
  [schema.driverStandings.season, schema.driverStandings.round, schema.driverStandings.driverId]);

  if (mode === "replace") await tx.delete(schema.constructorStandings).where(and(eq(schema.constructorStandings.season, race.season),
    eq(schema.constructorStandings.round, race.round)));
  await upsert(tx, schema.constructorStandings, constructors.flatMap(standing =>
    standing.constructor.constructorId === null ? [] : [{ ...standingValues(standing), constructorId: standing.constructor.constructorId }]),
  [schema.constructorStandings.season, schema.constructorStandings.round, schema.constructorStandings.constructorId]);

  return "succeeded" as const;
}

function attachSession<T extends { source: string; sessionKey: number; meetingKey: number }>(
  rows: T[], sessionId: string, session: SessionData["session"],
) {
  return rows.map(({ source, sessionKey, meetingKey, ...row }) => {
    if (source !== session.source || sessionKey !== session.sessionKey || meetingKey !== session.meetingKey) {
      throw new Error("OpenF1 row does not belong to the session being imported");
    }
    return { ...row, sessionId };
  });
}

export async function saveSession(tx: ImportTransaction, id: string, data: SessionData, merge = false) {
  if (!merge) await tx.delete(schema.laps).where(eq(schema.laps.sessionId, id));
  await upsert(tx, schema.laps, attachSession(data.laps, id, data.session),
    [schema.laps.sessionId, schema.laps.driverNumber, schema.laps.lapNumber],
    ["startsAt", "durationSeconds", "sector1Seconds", "sector2Seconds", "sector3Seconds", "intermediate1Kph", "intermediate2Kph", "speedTrapKph", "pitOutLap"]);

  if (!merge) await tx.delete(schema.tyreStints).where(eq(schema.tyreStints.sessionId, id));
  await upsert(tx, schema.tyreStints, attachSession(data.stints, id, data.session),
    [schema.tyreStints.sessionId, schema.tyreStints.driverNumber, schema.tyreStints.stintNumber],
    ["compound", "firstLap", "lastLap", "tyreAgeAtStartLaps"]);

  if (!merge) await tx.delete(schema.pitStops).where(eq(schema.pitStops.sessionId, id));
  await upsert(tx, schema.pitStops, attachSession(data.pits, id, data.session),
    [schema.pitStops.sessionId, schema.pitStops.driverNumber, schema.pitStops.timestamp, schema.pitStops.lapNumber],
    ["laneDurationSeconds", "stopDurationSeconds"]);

  if (!merge) await tx.delete(schema.weather).where(eq(schema.weather.sessionId, id));
  await upsert(tx, schema.weather, attachSession(data.conditions, id, data.session),
    [schema.weather.sessionId, schema.weather.timestamp],
    ["airTemperatureCelsius", "trackTemperatureCelsius", "humidityPercent", "pressureMillibars", "rainfall", "windDirectionDegrees", "windSpeedMetersPerSecond"]);

  if (!merge) await tx.delete(schema.raceControl).where(eq(schema.raceControl.sessionId, id));
  await upsert(tx, schema.raceControl, attachSession(data.messages, id, data.session).map(row => ({
    ...row, eventKey: createHash("sha256").update(JSON.stringify(row)).digest("hex"),
  })), [schema.raceControl.sessionId, schema.raceControl.timestamp, schema.raceControl.eventKey]);
  return "succeeded" as const;
}
