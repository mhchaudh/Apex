import { createTransport, F1ProviderError, type ClientOptions } from "./transport.ts";
import { binaryFlag, boolean, integer, list, nullable, number, record, string, timestamp } from "./validation.ts";

const source = "openf1" as const;
const base = "https://api.openf1.org/v1/";
const historicalDelayMs = 30 * 60 * 1000;
const maxTelemetryWindowMs = 5 * 60 * 1000;

function sessionKeys(row: Record<string, unknown>, path: string) {
  return {
    source,
    sessionKey: integer(row.session_key, `${path}.session_key`),
    meetingKey: integer(row.meeting_key, `${path}.meeting_key`),
  };
}

function session(value: unknown, path: string) {
  const row = record(value, path);
  const startsAt = timestamp(row.date_start, `${path}.date_start`);
  const endsAt = timestamp(row.date_end, `${path}.date_end`);
  if (endsAt < startsAt) throw new Error(`${path}.date_end precedes date_start`);
  return {
    ...sessionKeys(row, path),
    season: integer(row.year, `${path}.year`),
    name: string(row.session_name, `${path}.session_name`),
    type: string(row.session_type, `${path}.session_type`),
    circuitKey: integer(row.circuit_key, `${path}.circuit_key`),
    circuitName: string(row.circuit_short_name, `${path}.circuit_short_name`),
    country: nullable(row.country_name, `${path}.country_name`, string),
    location: nullable(row.location, `${path}.location`, string),
    startsAt,
    endsAt,
    cancelled: nullable(row.is_cancelled, `${path}.is_cancelled`, boolean),
  };
}

function sessionDriver(row: Record<string, unknown>, path: string) {
  return {
    ...sessionKeys(row, path),
    driverNumber: integer(row.driver_number, `${path}.driver_number`),
  };
}

function racePosition(row: Record<string, unknown>, path: string) {
  return {
    ...sessionDriver(row, path),
    timestamp: timestamp(row.date, `${path}.date`),
    position: integer(row.position, `${path}.position`),
  };
}

function classification(row: Record<string, unknown>, path: string) {
  const duration = (value: unknown, field: string) => nullable(value, field, number);
  const disqualified = nullable(row.dsq, `${path}.dsq`, boolean);
  const didNotStart = nullable(row.dns, `${path}.dns`, boolean);
  const didNotFinish = nullable(row.dnf, `${path}.dnf`, boolean);
  return {
    ...sessionDriver(row, path),
    position: nullable(row.position, `${path}.position`, integer),
    laps: nullable(row.number_of_laps, `${path}.number_of_laps`, integer),
    gap: Array.isArray(row.gap_to_leader) ? null : nullable(row.gap_to_leader, `${path}.gap_to_leader`, (value, field) =>
      typeof value === "string" ? string(value, field) : number(value, field)),
    duration: Array.isArray(row.duration) ? list(row.duration, `${path}.duration`, duration) : duration(row.duration, `${path}.duration`),
    status: disqualified ? "Disqualified" : didNotStart ? "Did not start" : didNotFinish ? "Did not finish" : null,
  };
}

function driverProfile(row: Record<string, unknown>, path: string) {
  return {
    ...sessionDriver(row, path),
    name: nullable(row.full_name, `${path}.full_name`, string),
    headshotUrl: nullable(row.headshot_url, `${path}.headshot_url`, string),
    team: nullable(row.team_name, `${path}.team_name`, string),
    colour: nullable(row.team_colour, `${path}.team_colour`, string),
  };
}

export const openF1SessionKinds: Readonly<Record<string, string>> = {
  "Practice 1": "practice1", "Practice 2": "practice2", "Practice 3": "practice3",
  Qualifying: "qualifying", Race: "race", Sprint: "sprint",
  "Sprint Qualifying": "sprintQualifying", "Sprint Shootout": "sprintShootout",
};

function lap(row: Record<string, unknown>, path: string) {
  return {
    ...sessionDriver(row, path),
    lapNumber: integer(row.lap_number, `${path}.lap_number`),
    startsAt: nullable(row.date_start, `${path}.date_start`, timestamp),
    durationSeconds: nullable(row.lap_duration, `${path}.lap_duration`, number),
    sector1Seconds: nullable(row.duration_sector_1, `${path}.duration_sector_1`, number),
    sector2Seconds: nullable(row.duration_sector_2, `${path}.duration_sector_2`, number),
    sector3Seconds: nullable(row.duration_sector_3, `${path}.duration_sector_3`, number),
    intermediate1Kph: nullable(row.i1_speed, `${path}.i1_speed`, number),
    intermediate2Kph: nullable(row.i2_speed, `${path}.i2_speed`, number),
    speedTrapKph: nullable(row.st_speed, `${path}.st_speed`, number),
    pitOutLap: nullable(row.is_pit_out_lap, `${path}.is_pit_out_lap`, boolean),
  };
}

function stint(row: Record<string, unknown>, path: string) {
  return {
    ...sessionDriver(row, path),
    stintNumber: integer(row.stint_number, `${path}.stint_number`),
    compound: nullable(row.compound, `${path}.compound`, string),
    firstLap: nullable(row.lap_start, `${path}.lap_start`, integer),
    lastLap: nullable(row.lap_end, `${path}.lap_end`, integer),
    tyreAgeAtStartLaps: nullable(row.tyre_age_at_start, `${path}.tyre_age_at_start`, integer),
  };
}

function pitStop(row: Record<string, unknown>, path: string) {
  return {
    ...sessionDriver(row, path),
    timestamp: timestamp(row.date, `${path}.date`),
    lapNumber: integer(row.lap_number, `${path}.lap_number`),
    laneDurationSeconds: nullable(row.lane_duration ?? row.pit_duration, `${path}.lane_duration`, number),
    stopDurationSeconds: nullable(row.stop_duration, `${path}.stop_duration`, number),
  };
}

function weather(row: Record<string, unknown>, path: string) {
  return {
    ...sessionKeys(row, path),
    timestamp: timestamp(row.date, `${path}.date`),
    airTemperatureCelsius: nullable(row.air_temperature, `${path}.air_temperature`, number),
    trackTemperatureCelsius: nullable(row.track_temperature, `${path}.track_temperature`, number),
    humidityPercent: nullable(row.humidity, `${path}.humidity`, number),
    pressureMillibars: nullable(row.pressure, `${path}.pressure`, number),
    rainfall: nullable(row.rainfall, `${path}.rainfall`, binaryFlag),
    windDirectionDegrees: nullable(row.wind_direction, `${path}.wind_direction`, number),
    windSpeedMetersPerSecond: nullable(row.wind_speed, `${path}.wind_speed`, number),
  };
}

function raceControl(row: Record<string, unknown>, path: string) {
  return {
    ...sessionKeys(row, path),
    timestamp: timestamp(row.date, `${path}.date`),
    message: string(row.message, `${path}.message`),
    category: nullable(row.category, `${path}.category`, string),
    scope: nullable(row.scope, `${path}.scope`, string),
    flag: nullable(row.flag, `${path}.flag`, string),
    driverNumber: nullable(row.driver_number, `${path}.driver_number`, integer),
    lapNumber: nullable(row.lap_number, `${path}.lap_number`, integer),
    sector: nullable(row.sector, `${path}.sector`, integer),
    qualifyingPhase: nullable(row.qualifying_phase, `${path}.qualifying_phase`, integer),
  };
}

function carTelemetry(row: Record<string, unknown>, path: string) {
  return {
    ...sessionDriver(row, path),
    timestamp: timestamp(row.date, `${path}.date`),
    speedKph: nullable(row.speed, `${path}.speed`, number),
    engineRpm: nullable(row.rpm, `${path}.rpm`, number),
    gear: nullable(row.n_gear, `${path}.n_gear`, integer),
    throttlePercent: nullable(row.throttle, `${path}.throttle`, number),
    brakePercent: nullable(row.brake, `${path}.brake`, number),
    drsCode: nullable(row.drs, `${path}.drs`, integer),
  };
}

function carLocation(row: Record<string, unknown>, path: string) {
  return {
    ...sessionDriver(row, path),
    timestamp: timestamp(row.date, `${path}.date`),
    x: nullable(row.x, `${path}.x`, number),
    y: nullable(row.y, `${path}.y`, number),
    z: nullable(row.z, `${path}.z`, number),
  };
}

export type HistoricalSession = ReturnType<typeof session>;
export type Lap = ReturnType<typeof lap>;
export type TyreStint = ReturnType<typeof stint>;
export type PitStop = ReturnType<typeof pitStop>;
export type SessionWeather = ReturnType<typeof weather>;
export type RaceControlMessage = ReturnType<typeof raceControl>;
export type CarTelemetry = ReturnType<typeof carTelemetry>;
export type CarLocation = ReturnType<typeof carLocation>;

export type TelemetryQuery = { sessionKey: number; driverNumber: number; from: string; to: string };
type SessionRow = ReturnType<typeof sessionKeys> & { driverNumber?: number | null; timestamp?: string };
type SessionParser<T> = (row: Record<string, unknown>, path: string) => T;

export function createOpenF1Client(options?: ClientOptions) {
  const get = createTransport(source, options);
  const now = options?.now ?? Date.now;

  function historicalCutoff() {
    return new Date(now() - historicalDelayMs).toISOString();
  }

  function getMeetingSchedules(season: number) {
    if (!Number.isSafeInteger(season) || season < 2023 || season > 9999) {
      throw new F1ProviderError(source, "meetings", "invalid-input", "Provide a season year from 2023 onward");
    }
    // This endpoint provides published schedule metadata, without live timing or authentication.
    return get(new URL(`meetings?year=${season}`, base), data => list(data, "meetings", (value, path) => {
      const row = record(value, path);
      if (integer(row.year, `${path}.year`) !== season) throw new Error(`${path}.year does not match the request`);
      return {
        name: string(row.meeting_name, `${path}.meeting_name`),
        key: integer(row.meeting_key, `${path}.meeting_key`),
        circuitKey: nullable(row.circuit_key, `${path}.circuit_key`, integer),
        circuit: nullable(row.circuit_short_name, `${path}.circuit_short_name`, string),
        locality: nullable(row.location, `${path}.location`, string),
        country: nullable(row.country_name, `${path}.country_name`, string),
        startsAt: nullable(row.date_start, `${path}.date_start`, timestamp),
        endsAt: nullable(row.date_end, `${path}.date_end`, timestamp),
        cancelled: nullable(row.is_cancelled, `${path}.is_cancelled`, boolean),
      };
    }));
  }

  async function getPublishedSessions(season: number) {
    if (!Number.isInteger(season) || season < 2023 || season > 9999) return [];
    return get(new URL(`sessions?year=${season}`, base), data => list(data, "sessions", (value, path) => {
      const row = record(value, path);
      return {
        meetingKey: integer(row.meeting_key, `${path}.meeting_key`),
        name: string(row.session_name, `${path}.session_name`),
        startsAt: nullable(row.date_start, `${path}.date_start`, timestamp),
        cancelled: nullable(row.is_cancelled, `${path}.is_cancelled`, boolean),
      };
    }));
  }

  async function getSessions(season: number, meetingKey?: number): Promise<HistoricalSession[]> {
    if (!Number.isSafeInteger(season) || season < 2023 || season > 9999) {
      throw new F1ProviderError(source, "sessions", "invalid-input", "Provide a season year from 2023 onward");
    }
    const cutoff = historicalCutoff();
    const url = new URL(`sessions?year=${season}&date_end<=${encodeURIComponent(cutoff)}`, base);
    if (meetingKey !== undefined) url.searchParams.set("meeting_key", String(meetingKey));
    return get(url, data => list(data, "sessions", session).filter(
      row => row.season === season && (meetingKey === undefined || row.meetingKey === meetingKey) && isHistorical(row, cutoff),
    ));
  }

  function isHistorical(row: HistoricalSession, cutoff: string) {
    return !row.cancelled && Date.parse(row.endsAt) <= Date.parse(cutoff);
  }

  async function getHistoricalSession(sessionKey: number) {
    if (!Number.isSafeInteger(sessionKey) || sessionKey < 1) {
      throw new F1ProviderError(source, "sessions", "invalid-input", "Provide a positive numeric session key");
    }
    const cutoff = historicalCutoff();
    const url = new URL(`sessions?session_key=${sessionKey}&date_end<=${encodeURIComponent(cutoff)}`, base);
    const rows = await get(url, data => list(data, "sessions", session));
    const row = rows[0];
    if (rows.length !== 1 || row.sessionKey !== sessionKey || !isHistorical(row, cutoff)) {
      throw new F1ProviderError(source, "sessions", "unavailable", "Session is missing, cancelled, or has not cleared the historical delay");
    }
    return row;
  }

  async function getSessionData<T extends SessionRow>(
    endpoint: string, parse: SessionParser<T>, sessionKey: number, driverNumber?: number,
    window?: { from: string; to: string },
  ) {
    if (driverNumber !== undefined && (!Number.isSafeInteger(driverNumber) || driverNumber < 0)) {
      throw new F1ProviderError(source, endpoint, "invalid-input", "Provide a nonnegative numeric driver number");
    }
    const session = await getHistoricalSession(sessionKey);
    return readSessionData(endpoint, parse, session, driverNumber, window);
  }

  function readSessionData<T extends SessionRow>(
    endpoint: string, parse: SessionParser<T>, session: HistoricalSession, driverNumber?: number,
    window?: { from: string; to: string },
    position?: number,
  ) {
    const { sessionKey } = session;
    const url = new URL(`${endpoint}?session_key=${sessionKey}`, base);
    if (driverNumber !== undefined) url.searchParams.set("driver_number", String(driverNumber));
    if (position !== undefined) url.searchParams.set("position", String(position));
    if (window) {
      // OpenF1 uses operators between the field and value, rather than an encoded query key.
      url.search += `&date>=${encodeURIComponent(window.from)}&date<${encodeURIComponent(window.to)}`;
    }
    return get(url, data => list(data, endpoint, (value, path) => {
      const row = parse(record(value, path), path);
      if (row.sessionKey !== session.sessionKey || row.meetingKey !== session.meetingKey ||
          (driverNumber !== undefined && row.driverNumber !== driverNumber) ||
          (window && (!row.timestamp || row.timestamp < window.from || row.timestamp >= window.to))) {
        throw new Error(`${path} does not match the requested filters`);
      }
      return row;
    }));
  }

  async function telemetry<T extends SessionRow>(endpoint: string, parse: SessionParser<T>, query: TelemetryQuery) {
    let from: string;
    let to: string;
    try {
      from = timestamp(query.from, "from");
      to = timestamp(query.to, "to");
    } catch (cause) {
      throw new F1ProviderError(source, endpoint, "invalid-input", "Provide a timestamp with timezone for each bound",
        undefined, undefined, { cause });
    }
    const durationMs = Date.parse(to) - Date.parse(from);
    if (!Number.isSafeInteger(query.driverNumber) || query.driverNumber < 0 || from >= to || durationMs > maxTelemetryWindowMs) {
      throw new F1ProviderError(source, endpoint, "invalid-input", "Telemetry requires a driver number and a positive window of at most five minutes");
    }
    return getSessionData(endpoint, parse, query.sessionKey, query.driverNumber, { from, to });
  }

  async function getHistoricalSessionData(sessionKey: number) {
    const session = await getHistoricalSession(sessionKey);
    const laps = await readSessionData("laps", lap, session);
    const stints = await readSessionData("stints", stint, session);
    const pits = await readSessionData("pit", pitStop, session);
    const conditions = await readSessionData("weather", weather, session);
    const messages = await readSessionData("race_control", raceControl, session);
    return { session, laps, stints, pits, conditions, messages };
  }

  return {
    getSessions,
    getPublishedSessions,
    getHistoricalDrivers: (sessionKey: number, driverNumber?: number) => getSessionData("drivers", driverProfile, sessionKey, driverNumber),
    async getHistoricalClassification(sessionKey: number) {
      const session = await getHistoricalSession(sessionKey);
      const results = await readSessionData("session_result", classification, session);
      const [profiles, grid] = results.length ? await Promise.all([
        readSessionData("drivers", driverProfile, session).catch(() => []),
        session.name === "Race" || session.name === "Sprint"
          ? readSessionData("starting_grid", (row, path) => ({
            ...sessionDriver(row, path),
            position: nullable(row.position, `${path}.position`, integer),
          }), session).catch(() => []) : [],
      ]) : [[], []];
      return { results, profiles, grid };
    },
    getMeetingSchedules,
    getHistoricalSession,
    async getHistoricalRaceStrategy(sessionKey: number) {
      const session = await getHistoricalSession(sessionKey);
      if (session.name !== "Race") throw new F1ProviderError(source, "stints", "invalid-input", "Expected a Grand Prix race session");
      const [stints, pits] = await Promise.all([
        readSessionData("stints", stint, session).catch(() => null),
        readSessionData("pit", pitStop, session).catch(() => null),
      ]);
      const [laps, messages] = await Promise.all([
        readSessionData("laps", lap, session).catch(() => null),
        readSessionData("race_control", raceControl, session).catch(() => null),
      ]);
      return { session, stints, laps, pits, messages };
    },
    async getHistoricalRaceLeaders(sessionKey: number) {
      const session = await getHistoricalSession(sessionKey);
      if (session.name !== "Race") throw new F1ProviderError(source, "position", "invalid-input", "Expected a Grand Prix race session");
      const rows = await readSessionData("position", racePosition, session, undefined, undefined, 1);
      return rows.filter(row => row.position === 1);
    },
    getHistoricalSessionData,
    getLaps: (sessionKey: number, driverNumber?: number) => getSessionData("laps", lap, sessionKey, driverNumber),
    getStints: (sessionKey: number, driverNumber?: number) => getSessionData("stints", stint, sessionKey, driverNumber),
    getPitStops: (sessionKey: number, driverNumber?: number) => getSessionData("pit", pitStop, sessionKey, driverNumber),
    getWeather: (sessionKey: number) => getSessionData("weather", weather, sessionKey),
    getRaceControl: (sessionKey: number) => getSessionData("race_control", raceControl, sessionKey),
    getCarTelemetry: (query: TelemetryQuery) => telemetry("car_data", carTelemetry, query),
    getCarLocations: (query: TelemetryQuery) => telemetry("location", carLocation, query),
  };
}

export const openF1 = createOpenF1Client();
