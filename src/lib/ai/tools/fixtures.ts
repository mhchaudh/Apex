import type { Race } from "../../../data/seasons.ts";
import { buildRaceStrategy, type StrategySamples } from "../../strategy/stints.ts";
import { buildRaceTimeline } from "../../timeline/race-events.ts";
import { lapRows, matchEntry, scheduleRows, stintRows, stopRows, timelineRows } from "./analytics.ts";
import { strategyEvidenceRows } from "./strategy-evidence.ts";
import type { ToolRepository, ToolRow } from "./registry.ts";

export const fixtureSeason = 2099;
const snapshot = "2099-03-15T15:00:00.000Z";
const race: Race = {
  id: "synthetic-aurora", name: "Aurora Grand Prix", circuit: "Aurora Circuit", location: "Fictional", round: 1,
  days: "13–15", month: "Mar", status: "completed",
  sessions: [{ kind: "qualifying", startsAt: "2099-03-14T14:00:00Z" }, { kind: "race", startsAt: "2099-03-15T14:00:00Z" }],
};
const upcoming: Race = {
  id: "synthetic-meridian", name: "Meridian Grand Prix", circuit: "Meridian Circuit", location: "Fictional", round: 2,
  days: "27–29", month: "Mar", status: "upcoming", sessions: [{ kind: "race", startsAt: "2099-03-29T14:00:00Z" }],
};
const drivers = [
  { id: "vale", name: "Mira Vale", number: 71, team: "Northstar", points: 25, position: 1, wins: 1 },
  { id: "cross", name: "Remy Cross", number: 72, team: "Sundial", points: 18, position: 2, wins: 0 },
];
const constructors = [
  { id: "northstar", name: "Northstar", position: 1, points: 25, wins: 1 },
  { id: "sundial", name: "Sundial", position: 2, points: 18, wins: 0 },
];
const identities = drivers.map(driver => ({ number: driver.number, driver: driver.name, team: driver.team }));
const samples: StrategySamples = {
  stints: drivers.flatMap((driver, index) => {
    const pitLap = index === 0 ? 10 : 12;
    return [
      { driverNumber: driver.number, stintNumber: 1, compound: "MEDIUM", firstLap: 1, lastLap: pitLap, tyreAgeAtStartLaps: 0 },
      { driverNumber: driver.number, stintNumber: 2, compound: index === 0 ? "HARD" : "SOFT", firstLap: pitLap + 1, lastLap: 20, tyreAgeAtStartLaps: 0 },
    ];
  }),
  laps: drivers.flatMap((driver, index) => Array.from({ length: 20 }, (_, offset) => ({
    driverNumber: driver.number, lapNumber: offset + 1,
    startsAt: new Date(Date.parse("2099-03-15T14:00:00Z") + offset * 100_000).toISOString(),
    durationSeconds: offset === 11 ? 83.5 + index : offset >= 17 ? 86.5 + index : 84.5 + index,
    pitOutLap: offset === (index === 0 ? 10 : 12),
  }))),
  pits: drivers.map((driver, index) => ({
    driverNumber: driver.number, lapNumber: index === 0 ? 10 : 12,
    timestamp: index === 0 ? "2099-03-15T14:16:20Z" : "2099-03-15T14:19:40Z",
    stopDurationSeconds: 2.4 + index, laneDurationSeconds: 20.8 + index,
  })),
  messages: [
    { timestamp: "2099-03-15T14:00:00Z", message: "RACE STARTED", flag: null, scope: null, sector: null },
    { timestamp: "2099-03-15T14:10:00Z", message: "SAFETY CAR DEPLOYED", lapNumber: 7, flag: null, scope: "Track", sector: null },
    { timestamp: "2099-03-15T14:13:20Z", message: "TRACK CLEAR", lapNumber: 9, flag: "GREEN", scope: "Track", sector: null },
    { timestamp: "2099-03-15T14:34:00Z", message: "CHEQUERED FLAG", flag: "CHEQUERED", scope: "Track", sector: null },
  ],
};
const strategy = buildRaceStrategy(samples, identities);
const timeline = buildRaceTimeline({
  control: samples.messages ?? [], pits: samples.pits ?? [], laps: samples.laps ?? [],
  leaders: [], drivers: identities, podium: [71, 72],
});

const fixtureWeather = { air: 24, track: 35, rain: false };
const fixturePositions = [9, 13].flatMap(lap => [
  { lap, driverNumber: 71, position: 2 }, { lap, driverNumber: 72, position: 1 },
]);

export const fixtureToolRepository: ToolRepository = {
  synthetic: true,
  async read(name, args) {
    if (args.season !== fixtureSeason || args.round && args.round !== 1 && name !== "race_info") return null;
    const driver = matchEntry(args.driver, drivers);
    let rows: ToolRow[];
    switch (name) {
      case "race_info": {
        const weekend = args.round === 1 ? race : args.round === 2 ? upcoming : null;
        rows = weekend ? scheduleRows(weekend, args.session) : [];
        break;
      }
      case "upcoming_race": rows = scheduleRows(upcoming); break;
      case "session_results":
        rows = args.session === "race" || args.session === "qualifying" ? drivers
          .filter(row => !args.driver || row.name === driver)
          .map(row => ({ Driver: row.name, Team: row.team, Position: row.position, Session: args.session ?? null })) : [];
        break;
      case "championship_standings":
        rows = (args.kind === "constructors" ? constructors : drivers)
          .map(row => ({ Name: row.name, Position: row.position, Points: row.points, Round: 1 }));
        break;
      case "driver_stats":
      case "driver_comparison": {
        const name2 = matchEntry(args.opponent, drivers);
        const match = drivers.find(row => row.name === driver);
        const other = drivers.find(row => row.name === name2);
        const selected = name === "driver_stats" ? (match ? [match] : []) : match && other && match !== other ? [match, other] : [];
        rows = selected.map(row => ({ Driver: row.name, Team: row.team, Position: row.position, Wins: row.wins, Points: row.points }));
        break;
      }
      case "constructor_stats": rows = constructors.filter(row => row.name === matchEntry(args.constructor, constructors))
        .map(row => ({ Constructor: row.name, Position: row.position, Wins: row.wins, Points: row.points })); break;
      case "tyre_strategy": rows = stintRows(strategy, args.driver); break;
      case "pit_stops": rows = stopRows(strategy, args); break;
      case "lap_time_analysis": rows = lapRows(samples.laps ?? [], drivers, args); break;
      case "strategy_analysis":
        rows = strategyEvidenceRows({
          strategy, samples, timeline, positions: fixturePositions, weather: fixtureWeather,
          raceLaps: 20, hypotheticalExtraLoss: 20,
        }, args);
        break;
      case "race_weather":
        rows = !args.session || args.session === "race" ? [{ Session: "race", "Air (°C)": fixtureWeather.air, "Track (°C)": fixtureWeather.track, Rain: fixtureWeather.rain }] : [];
        break;
      case "race_timeline": rows = timelineRows(timeline).map(row => ({ ...row, Feed: "Synthetic fixture" })); break;
    }
    return { title: `${name.replaceAll("_", " ")} · ${fixtureSeason}${args.round ? ` round ${args.round}` : ""}`, rows, source: { dataset: "APEX synthetic fixtures", href: null, dataAsOf: snapshot } };
  },
};
