import type { Race } from "../../../data/seasons.ts";
import type { RaceStrategyData, LapSample } from "../../strategy/stints.ts";
import type { RaceTimelineEvent } from "../../timeline/race-events.ts";
import { normalizeQuestion } from "../racing-question.ts";
import type { ToolArgs, ToolRow } from "./registry.ts";

export function matchEntry(value: string | undefined, options: { id?: string; name: string }[]) {
  if (!value) return undefined;
  const target = normalizeQuestion(value);
  if (!target) return undefined;
  const exact = options.filter(option => normalizeQuestion(option.id ?? "") === target || normalizeQuestion(option.name) === target);
  if (exact.length) return exact.length === 1 ? exact[0].name : undefined;
  const matches = options.filter(option => normalizeQuestion(option.name).split(" ").at(-1) === target);
  return matches.length === 1 ? matches[0].name : undefined;
}

export function scheduleRows(race: Race, session?: ToolArgs["session"]): ToolRow[] {
  const sessions = (race.sessions ?? []).filter(item => item.kind !== "weekend" && (!session || item.kind === session));
  const raceRow = { Race: race.name, Round: race.round, Circuit: race.circuit, Status: race.status };
  return sessions.length ? sessions.map(item => ({
    ...raceRow, Session: item.kind, "Starts (UTC)": item.startsAt, Cancelled: item.cancelled ?? false,
  })) : session ? [] : [raceRow];
}

export function stintRows(strategy: RaceStrategyData, driver?: string): ToolRow[] {
  const name = matchEntry(driver, strategy.drivers);
  if (driver && !name) return [];
  return strategy.drivers.filter(entry => !name || entry.name === name).flatMap(entry =>
    entry.stints.map(stint => ({
      Driver: entry.name, Stint: stint.number, Compound: stint.compound,
      "First lap": stint.firstLap, "Last lap": stint.lastLap, "Clean lap mean (s)": stint.pace, "Clean laps": stint.samples,
    })));
}

export function stopRows(strategy: RaceStrategyData, args: ToolArgs): ToolRow[] {
  const name = matchEntry(args.driver, strategy.drivers);
  if (args.driver && !name) return [];
  return (strategy.pitStops ?? [])
    .filter(stop => (!name || stop.driver === name) && (!args.lap || stop.lap === args.lap))
    .map(stop => ({ Driver: stop.driver, Lap: stop.lap, "Stationary (s)": stop.stationary, "Pit lane (s)": stop.lane, "Time (UTC)": stop.timestamp }));
}

export function lapRows(samples: LapSample[], drivers: { number: number; name: string }[], args: ToolArgs): ToolRow[] {
  const name = matchEntry(args.driver, drivers);
  if (args.driver && !name) return [];
  const names = new Map(drivers.map(driver => [driver.number, driver.name]));
  return samples.flatMap(row =>
    row.durationSeconds !== null && row.durationSeconds > 0 && (!name || names.get(row.driverNumber) === name) &&
    (!args.lap || row.lapNumber === args.lap)
      ? [{ Driver: names.get(row.driverNumber) ?? `Car ${row.driverNumber}`, Lap: row.lapNumber,
          "Lap time (s)": row.durationSeconds, "Lap start (UTC)": row.startsAt }] : [])
    .sort((a, b) => a["Lap time (s)"] - b["Lap time (s)"]);
}

export function timelineRows(events: RaceTimelineEvent[]): ToolRow[] {
  return events.map(event => ({ Event: event.title, Lap: event.lap, "Time (UTC)": event.timestamp, Feed: event.source }));
}
