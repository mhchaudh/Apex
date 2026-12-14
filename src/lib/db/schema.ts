import { sql } from "drizzle-orm";
import {
  check, date, doublePrecision, foreignKey, index, integer, jsonb,
  pgEnum, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid, boolean,
} from "drizzle-orm/pg-core";

const instant = (name: string) => timestamp(name, { withTimezone: true, mode: "string" });

export const seasons = pgTable("seasons", {
  year: integer().primaryKey(),
  status: text({ enum: ["active", "completed"] }).notNull(),
}, t => [
  check("season_year_valid", sql`${t.year} between 1950 and 9999`),
  check("season_status_valid", sql`${t.status} in ('active', 'completed')`),
]);

export const circuits = pgTable("circuits", {
  id: text().primaryKey(),
  name: text().notNull(),
  locality: text(),
  country: text(),
  latitude: doublePrecision(),
  longitude: doublePrecision(),
});

export const raceWeekends = pgTable("race_weekends", {
  season: integer().notNull().references(() => seasons.year),
  round: integer().notNull(),
  circuitId: text("circuit_id").notNull().references(() => circuits.id),
  name: text().notNull(),
  raceDate: date("race_date").notNull(),
  cancelled: boolean().notNull().default(false),
  openF1MeetingKey: integer("openf1_meeting_key").unique(),
}, t => [
  primaryKey({ columns: [t.season, t.round] }),
  check("weekend_round_positive", sql`${t.round} > 0`),
  index("weekends_date_idx").on(t.raceDate),
  index("weekends_circuit_idx").on(t.circuitId),
]);

export const sessions = pgTable("sessions", {
  id: text().primaryKey(),
  season: integer().notNull(),
  round: integer().notNull(),
  kind: text().notNull(),
  name: text(),
  date: date().notNull(),
  startsAt: instant("starts_at"),
  endsAt: instant("ends_at"),
  openF1SessionKey: integer("openf1_session_key").unique(),
  cancelled: boolean().notNull().default(false),
}, t => [
  unique("sessions_weekend_kind_unique").on(t.season, t.round, t.kind),
  unique("sessions_id_season_unique").on(t.id, t.season),
  foreignKey({ columns: [t.season, t.round], foreignColumns: [raceWeekends.season, raceWeekends.round] }),
  index("sessions_start_idx").on(t.startsAt),
]);

export const drivers = pgTable("drivers", {
  id: text().primaryKey(),
  givenName: text("given_name").notNull(),
  familyName: text("family_name").notNull(),
  code: text(),
  nationality: text(),
  birthDate: date("birth_date"),
});

export const constructors = pgTable("constructors", {
  id: text().primaryKey(),
  name: text().notNull(),
  nationality: text(),
});

export const seasonEntries = pgTable("season_entries", {
  id: text().primaryKey(),
  season: integer().notNull().references(() => seasons.year),
  driverId: text("driver_id").notNull().references(() => drivers.id),
  constructorId: text("constructor_id").references(() => constructors.id),
  carNumber: integer("car_number").notNull(),
}, t => [
  unique("entries_season_driver_team_number_unique").on(t.season, t.driverId, t.constructorId, t.carNumber).nullsNotDistinct(),
  unique("entries_id_season_unique").on(t.id, t.season),
  index("entries_driver_idx").on(t.driverId, t.season),
  index("entries_constructor_idx").on(t.constructorId, t.season),
]);

export const sessionResults = pgTable("session_results", {
  sessionId: text("session_id").notNull(),
  entryId: text("entry_id").notNull(),
  season: integer().notNull(),
  position: integer().notNull(),
  classification: text().notNull(),
  points: doublePrecision().notNull(),
  gridPosition: integer("grid_position"),
  lapsCompleted: integer("laps_completed"),
  status: text(),
  timeText: text("time_text"),
  timeMilliseconds: integer("time_milliseconds"),
  fastestLap: jsonb("fastest_lap").$type<{
    rank: number | null; lapNumber: number | null; timeText: string | null; averageSpeedKph: number | null;
  }>(),
}, t => [
  primaryKey({ columns: [t.sessionId, t.entryId, t.position] }),
  foreignKey({ columns: [t.sessionId, t.season], foreignColumns: [sessions.id, sessions.season] }),
  foreignKey({ columns: [t.entryId, t.season], foreignColumns: [seasonEntries.id, seasonEntries.season] }),
  index("results_entry_idx").on(t.entryId, t.season),
  index("results_classification_idx").on(t.sessionId, t.position),
]);

const standingColumns = () => ({
  season: integer().notNull(),
  round: integer().notNull(),
  position: integer(),
  classification: text().notNull(),
  points: doublePrecision().notNull(),
  wins: integer().notNull(),
});

export const driverStandings = pgTable("driver_standings", {
  ...standingColumns(),
  driverId: text("driver_id").notNull().references(() => drivers.id),
}, t => [
  primaryKey({ columns: [t.season, t.round, t.driverId] }),
  foreignKey({ columns: [t.season, t.round], foreignColumns: [raceWeekends.season, raceWeekends.round] }),
  index("driver_standings_driver_idx").on(t.driverId, t.season),
  index("driver_standings_position_idx").on(t.season, t.round, t.position),
]);

export const constructorStandings = pgTable("constructor_standings", {
  ...standingColumns(),
  constructorId: text("constructor_id").notNull().references(() => constructors.id),
}, t => [
  primaryKey({ columns: [t.season, t.round, t.constructorId] }),
  foreignKey({ columns: [t.season, t.round], foreignColumns: [raceWeekends.season, raceWeekends.round] }),
  index("constructor_standings_team_idx").on(t.constructorId, t.season),
  index("constructor_standings_position_idx").on(t.season, t.round, t.position),
]);

const sessionRef = () => text("session_id").notNull().references(() => sessions.id);
const driverNumber = () => integer("driver_number").notNull();

export const laps = pgTable("laps", {
  sessionId: sessionRef(),
  driverNumber: driverNumber(),
  lapNumber: integer("lap_number").notNull(),
  startsAt: instant("starts_at"),
  durationSeconds: doublePrecision("duration_seconds"),
  sector1Seconds: doublePrecision("sector_1_seconds"),
  sector2Seconds: doublePrecision("sector_2_seconds"),
  sector3Seconds: doublePrecision("sector_3_seconds"),
  intermediate1Kph: doublePrecision("intermediate_1_kph"),
  intermediate2Kph: doublePrecision("intermediate_2_kph"),
  speedTrapKph: doublePrecision("speed_trap_kph"),
  pitOutLap: boolean("pit_out_lap"),
}, t => [primaryKey({ columns: [t.sessionId, t.driverNumber, t.lapNumber] })]);

export const tyreStints = pgTable("tyre_stints", {
  sessionId: sessionRef(),
  driverNumber: driverNumber(),
  stintNumber: integer("stint_number").notNull(),
  compound: text(),
  firstLap: integer("first_lap"),
  lastLap: integer("last_lap"),
  tyreAgeAtStartLaps: integer("tyre_age_at_start_laps"),
}, t => [primaryKey({ columns: [t.sessionId, t.driverNumber, t.stintNumber] })]);

export const pitStops = pgTable("pit_stops", {
  sessionId: sessionRef(),
  driverNumber: driverNumber(),
  timestamp: instant("timestamp").notNull(),
  lapNumber: integer("lap_number").notNull(),
  laneDurationSeconds: doublePrecision("lane_duration_seconds"),
  stopDurationSeconds: doublePrecision("stop_duration_seconds"),
}, t => [
  primaryKey({ columns: [t.sessionId, t.driverNumber, t.timestamp, t.lapNumber] }),
  index("pit_stops_timeline_idx").on(t.sessionId, t.timestamp),
]);

export const weather = pgTable("weather", {
  sessionId: sessionRef(),
  timestamp: instant("timestamp").notNull(),
  airTemperatureCelsius: doublePrecision("air_temperature_celsius"),
  trackTemperatureCelsius: doublePrecision("track_temperature_celsius"),
  humidityPercent: doublePrecision("humidity_percent"),
  pressureMillibars: doublePrecision("pressure_millibars"),
  rainfall: boolean(),
  windDirectionDegrees: doublePrecision("wind_direction_degrees"),
  windSpeedMetersPerSecond: doublePrecision("wind_speed_meters_per_second"),
}, t => [primaryKey({ columns: [t.sessionId, t.timestamp] })]);

export const raceControl = pgTable("race_control", {
  sessionId: sessionRef(),
  timestamp: instant("timestamp").notNull(),
  eventKey: text("event_key").notNull(),
  message: text().notNull(),
  category: text(),
  scope: text(),
  flag: text(),
  driverNumber: integer("driver_number"),
  lapNumber: integer("lap_number"),
  sector: integer(),
  qualifyingPhase: integer("qualifying_phase"),
}, t => [primaryKey({ columns: [t.sessionId, t.timestamp, t.eventKey] })]);

export const syncStatus = pgEnum("sync_status", ["running", "succeeded", "failed", "deferred"]);

export const synchronizationHistory = pgTable("synchronization_history", {
  id: uuid().primaryKey().defaultRandom(),
  taskKey: text("task_key").notNull(),
  season: integer().notNull().references(() => seasons.year),
  status: syncStatus().notNull(),
  startedAt: instant("started_at").notNull().defaultNow(),
  leaseUntil: instant("lease_until").notNull(),
  finishedAt: instant("finished_at"),
  errorCode: text("error_code"),
}, t => [
  index("sync_task_history_idx").on(t.taskKey, t.startedAt),
  index("sync_season_history_idx").on(t.season, t.startedAt),
  uniqueIndex("sync_one_running_per_task").on(t.taskKey).where(sql`${t.status} = 'running'`),
]);

export const raceRecaps = pgTable("race_recaps", {
  season: integer().notNull(),
  round: integer().notNull(),
  dataVersion: text("data_version"),
  body: jsonb().$type<import("../race-recap/types.ts").RaceRecap>(),
  generatedAt: instant("generated_at"),
  leaseId: uuid("lease_id"),
  leaseUntil: instant("lease_until"),
}, t => [
  primaryKey({ columns: [t.season, t.round] }),
  foreignKey({ columns: [t.season, t.round], foreignColumns: [raceWeekends.season, raceWeekends.round] }),
]);
