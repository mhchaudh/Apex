import { createTransport, F1ProviderError, type ClientOptions } from "./transport.ts";
import { calendarDate, integerString, list, nullable, numericString, record, string, timestamp } from "./validation.ts";

const source = "jolpica" as const;
const base = "https://api.jolpi.ca/ergast/f1/";
const pageSize = 100;
const maxPages = 30;

function raceKey(row: Record<string, unknown>, path: string) {
  return {
    source,
    season: integerString(row.season, `${path}.season`),
    round: integerString(row.round, `${path}.round`),
  };
}

function driver(value: unknown, path: string) {
  const row = record(value, path);
  return {
    source,
    driverId: string(row.driverId, `${path}.driverId`),
    givenName: string(row.givenName, `${path}.givenName`),
    familyName: string(row.familyName, `${path}.familyName`),
    permanentNumber: nullable(row.permanentNumber, `${path}.permanentNumber`, integerString),
    code: nullable(row.code, `${path}.code`, string),
    nationality: nullable(row.nationality, `${path}.nationality`, string),
    birthDate: nullable(row.dateOfBirth, `${path}.dateOfBirth`, calendarDate),
  };
}

function constructor(value: unknown, path: string) {
  const row = record(value, path);
  return {
    source,
    constructorId: nullable(row.constructorId, `${path}.constructorId`, string),
    name: string(row.name, `${path}.name`),
    nationality: nullable(row.nationality, `${path}.nationality`, string),
  };
}

function scheduleDate(row: Record<string, unknown>, path: string) {
  const date = calendarDate(row.date, `${path}.date`);
  const time = nullable(row.time, `${path}.time`, string);
  return { date, startsAt: time === null ? null : timestamp(`${date}T${time}`, `${path}.time`) };
}

const calendarSessions = {
  FirstPractice: "practice1",
  SecondPractice: "practice2",
  ThirdPractice: "practice3",
  Qualifying: "qualifying",
  Sprint: "sprint",
  SprintQualifying: "sprintQualifying",
  SprintShootout: "sprintShootout",
} as const;

function race(value: unknown, path: string) {
  const row = record(value, path);
  const circuit = record(row.Circuit, `${path}.Circuit`);
  const location = record(circuit.Location, `${path}.Circuit.Location`);
  const sessions = Object.entries(calendarSessions).flatMap(([field, kind]) => {
    if (row[field] == null) return [];
    return [{ kind, ...scheduleDate(record(row[field], `${path}.${field}`), `${path}.${field}`) }];
  });

  return {
    ...raceKey(row, path),
    name: string(row.raceName, `${path}.raceName`),
    ...scheduleDate(row, path),
    circuit: {
      circuitId: string(circuit.circuitId, `${path}.Circuit.circuitId`),
      name: string(circuit.circuitName, `${path}.Circuit.circuitName`),
      locality: nullable(location.locality, `${path}.Circuit.Location.locality`, string),
      country: nullable(location.country, `${path}.Circuit.Location.country`, string),
      latitude: nullable(location.lat, `${path}.Circuit.Location.lat`, numericString),
      longitude: nullable(location.long, `${path}.Circuit.Location.long`, numericString),
    },
    sessions,
  };
}

function fastestLap(value: unknown, path: string) {
  const row = record(value, path);
  const time = nullable(row.Time, `${path}.Time`, record);
  const speed = nullable(row.AverageSpeed, `${path}.AverageSpeed`, record);
  return {
    rank: nullable(row.rank, `${path}.rank`, integerString),
    lapNumber: nullable(row.lap, `${path}.lap`, integerString),
    timeText: nullable(time?.time, `${path}.Time.time`, string),
    averageSpeedKph: speed?.units === "kph" ? nullable(speed.speed, `${path}.AverageSpeed.speed`, numericString) : null,
  };
}

function result(value: unknown, path: string, key: ReturnType<typeof raceKey>) {
  const row = record(value, path);
  const time = nullable(row.Time, `${path}.Time`, record);
  return {
    ...key,
    driver: driver(row.Driver, `${path}.Driver`),
    constructor: nullable(row.Constructor, `${path}.Constructor`, constructor),
    carNumber: integerString(row.number, `${path}.number`),
    position: integerString(row.position, `${path}.position`),
    classification: string(row.positionText, `${path}.positionText`),
    points: numericString(row.points, `${path}.points`),
    gridPosition: nullable(row.grid, `${path}.grid`, integerString),
    lapsCompleted: nullable(row.laps, `${path}.laps`, integerString),
    status: nullable(row.status, `${path}.status`, string),
    fastestLap: nullable(row.FastestLap, `${path}.FastestLap`, fastestLap),
    timeText: time?.time === "" ? null : nullable(time?.time, `${path}.Time.time`, string),
    timeMilliseconds: nullable(time?.millis, `${path}.Time.millis`, integerString),
  };
}

function qualifyingResult(value: unknown, path: string, key: ReturnType<typeof raceKey>) {
  const row = record(value, path);
  const segment = (name: string) => row[name] === "" ? null : nullable(row[name], `${path}.${name}`, string);
  return {
    ...key,
    driver: driver(row.Driver, `${path}.Driver`),
    constructor: nullable(row.Constructor, `${path}.Constructor`, constructor),
    carNumber: integerString(row.number, `${path}.number`),
    position: integerString(row.position, `${path}.position`),
    segments: [segment("Q1"), segment("Q2"), segment("Q3")],
  };
}

function standing(value: unknown, path: string, key: ReturnType<typeof raceKey>) {
  const row = record(value, path);
  return {
    ...key,
    position: nullable(row.position, `${path}.position`, integerString),
    classification: string(row.positionText, `${path}.positionText`),
    points: numericString(row.points, `${path}.points`),
    wins: integerString(row.wins, `${path}.wins`),
  };
}

function driverStanding(value: unknown, path: string, key: ReturnType<typeof raceKey>) {
  const row = record(value, path);
  return {
    ...standing(row, path, key),
    driver: driver(row.Driver, `${path}.Driver`),
    constructors: list(row.Constructors, `${path}.Constructors`, constructor),
  };
}

function constructorStanding(value: unknown, path: string, key: ReturnType<typeof raceKey>) {
  const row = record(value, path);
  return {
    ...standing(row, path, key),
    constructor: constructor(row.Constructor, `${path}.Constructor`),
  };
}

type RowParser<T> = (value: unknown, path: string) => T;

function groupedRows<T>(field: string, parse: (value: unknown, path: string, key: ReturnType<typeof raceKey>) => T) {
  return (value: unknown, path: string) => {
    const group = record(value, path);
    const key = raceKey(group, path);
    return list(group[field], `${path}.${field}`, (row, rowPath) => parse(row, rowPath, key));
  };
}

export function createJolpicaClient(options?: ClientOptions) {
  const get = createTransport(source, options);

  function seasonPath(season: number, endpoint: string, round?: number) {
    if (!Number.isSafeInteger(season) || season < 1950 || season > 9999 ||
        (round !== undefined && (!Number.isSafeInteger(round) || round < 1))) {
      throw new F1ProviderError(source, endpoint, "invalid-input", "Provide a season year and, if needed, a positive round");
    }
    return [season, round, endpoint].filter(part => part !== undefined).join("/") + "/";
  }

  async function collect<T>(path: string, table: string, field: string, parse: RowParser<T[]>) {
    const url = new URL(path, base);
    const items: T[] = [];
    let expectedTotal: number | undefined;
    for (let page = 0; page < maxPages; page++) {
      const offset = items.length;
      url.search = new URLSearchParams({ limit: String(pageSize), offset: String(offset) }).toString();
      const response = await get(url, (data) => {
        const envelope = record(record(data, "response").MRData, "MRData");
        const total = integerString(envelope.total, "MRData.total");
        const returnedOffset = integerString(envelope.offset, "MRData.offset");
        const limit = integerString(envelope.limit, "MRData.limit");
        const group = record(envelope[table], table);
        const rows = list(group[field], `${table}.${field}`, parse).flat();
        // The nested race and standings endpoints count child records, not the groups around them.
        if (returnedOffset !== offset || (expectedTotal !== undefined && total !== expectedTotal) ||
            limit < 1 || limit > pageSize || rows.length > limit || offset + rows.length > total ||
            (rows.length === 0 && offset < total)) {
          throw new Error("Pagination metadata does not match returned records");
        }
        return { total, rows };
      });
      expectedTotal = response.total;
      items.push(...response.rows);
      if (items.length === expectedTotal) return items;
    }
    throw new F1ProviderError(source, url.pathname, "unavailable", "Page limit exceeded");
  }

  return {
    getSeasons: () => collect("seasons/", "SeasonTable", "Seasons", (value, path) => [
      integerString(record(value, path).season, `${path}.season`),
    ]),
    getCalendar: async (season: number) =>
      collect(seasonPath(season, "races"), "RaceTable", "Races", (row, path) => [race(row, path)]),
    getDrivers: async (season: number) =>
      collect(seasonPath(season, "drivers"), "DriverTable", "Drivers", (row, path) => [driver(row, path)]),
    getConstructors: async (season: number) =>
      collect(seasonPath(season, "constructors"), "ConstructorTable", "Constructors", (row, path) => [constructor(row, path)]),
    getRaceResults: async (season: number, round?: number) =>
      collect(seasonPath(season, "results", round), "RaceTable", "Races", groupedRows("Results", result)),
    getRaceWinners: async (season: number) =>
      collect(seasonPath(season, "results/1"), "RaceTable", "Races", groupedRows("Results", result)),
    getConstructorRaceResults: async (season: number, constructorId: string) => {
      if (!/^[a-z0-9_-]+$/.test(constructorId)) {
        throw new F1ProviderError(source, "results", "invalid-input", "Provide a valid Jolpica constructor ID");
      }
      return collect(seasonPath(season, `constructors/${constructorId}/results`), "RaceTable", "Races", groupedRows("Results", result));
    },
    getDriverRaceResults: async (season: number, driverId: string) => {
      if (!/^[a-z0-9_-]+$/.test(driverId)) {
        throw new F1ProviderError(source, "results", "invalid-input", "Provide a valid Jolpica driver ID");
      }
      return collect(seasonPath(season, `drivers/${driverId}/results`), "RaceTable", "Races", groupedRows("Results", result));
    },
    getQualifyingResults: async (season: number, round: number) =>
      collect(seasonPath(season, "qualifying", round), "RaceTable", "Races", groupedRows("QualifyingResults", qualifyingResult)),
    getSprintResults: async (season: number, round: number) =>
      collect(seasonPath(season, "sprint", round), "RaceTable", "Races", groupedRows("SprintResults", result)),
    getDriverStandings: async (season: number, round?: number) =>
      collect(seasonPath(season, "driverstandings", round), "StandingsTable", "StandingsLists",
        groupedRows("DriverStandings", driverStanding)),
    getConstructorStandings: async (season: number, round?: number) =>
      collect(seasonPath(season, "constructorstandings", round), "StandingsTable", "StandingsLists",
        groupedRows("ConstructorStandings", constructorStanding)),
  };
}

export type Race = ReturnType<typeof race>;
export type Driver = ReturnType<typeof driver>;
export type Constructor = ReturnType<typeof constructor>;
export type RaceResult = ReturnType<typeof result>;
export type DriverStanding = ReturnType<typeof driverStanding>;
export type ConstructorStanding = ReturnType<typeof constructorStanding>;

export const jolpica = createJolpicaClient();
