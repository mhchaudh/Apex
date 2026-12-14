import { compareStintPace, type RaceStrategyData, type StrategySamples } from "../../strategy/stints.ts";
import type { RaceTimelineEvent } from "../../timeline/race-events.ts";
import { matchEntry } from "./analytics.ts";
import type { ToolArgs, ToolRow } from "./registry.ts";

type Position = { lap: number; driverNumber: number; position: number };
type Weather = { air: number; track: number; rain: boolean };
type Evidence = {
  strategy: RaceStrategyData;
  samples: StrategySamples;
  timeline: RaceTimelineEvent[];
  positions: Position[];
  weather: Weather | null;
  raceLaps: number | null;
  hypotheticalExtraLoss?: number;
};

export function remainingLaps(raceLaps: number | null, lap: number) {
  return raceLaps !== null && Number.isInteger(raceLaps) && Number.isInteger(lap) && lap > 0 && lap <= raceLaps
    ? raceLaps - lap : null;
}

export function breakEvenPace(extraLoss: number | undefined, remaining: number | null) {
  return extraLoss !== undefined && Number.isFinite(extraLoss) && extraLoss > 0 && remaining !== null && remaining > 0
    ? extraLoss / remaining : null;
}

function sharedPosition(positions: Position[], first: number, second: number, lap: number) {
  const left = positions.find(row => row.driverNumber === first && row.lap === lap);
  const right = positions.find(row => row.driverNumber === second && row.lap === lap);
  return left && right ? { first: left.position, second: right.position } : null;
}

export function strategyEvidenceRows(input: Evidence, args: ToolArgs): ToolRow[] {
  const { strategy, samples, timeline, positions, weather, raceLaps } = input;
  const roster = strategy.drivers.map(entry => ({ name: entry.name, id: String(entry.number) }));
  const bySubject = (subject?: string) => {
    const driver = matchEntry(subject, roster);
    if (driver) return strategy.drivers.find(entry => entry.name === driver);
    const matching = strategy.drivers.filter(entry => entry.team?.toLowerCase() === subject?.toLowerCase());
    return matching.length === 1 ? matching[0] : undefined;
  };
  const subject = bySubject(args.subject);
  const rival = args.rival ? bySubject(args.rival)
    : strategy.drivers.length === 2 ? strategy.drivers.find(entry => entry.number !== subject?.number) : undefined;
  if (!subject || (args.rival && (!rival || rival.number === subject.number))) return [];

  const rows: ToolRow[] = [];
  const add = (section: string, measure: string, value: ToolRow[string], detail: string) =>
    rows.push({ Section: section, Measure: measure, Value: value, Detail: detail });
  const stopFor = (number: number, lap?: number) => strategy.pitStops?.find(stop =>
    stop.driverNumber === number && (!lap || stop.lap === lap));
  const first = stopFor(subject.number, args.lap);
  const second = rival ? stopFor(rival.number) : undefined;
  const pivot = args.lap ?? first?.lap;
  const remaining = pivot ? remainingLaps(raceLaps, pivot) : null;
  const stintSummary = (entry: typeof subject) => entry.stints
    .map(stint => `${stint.compound} L${stint.firstLap ?? "?"}–${stint.lastLap ?? "?"}`).join(", ");
  add("Observed", `${subject.name} pit lap`, first?.lap ?? null,
    `${subject.team ?? "Team unavailable"} · ${stintSummary(subject)}${first?.lane == null ? "" : ` · ${first.lane} s in pit lane`}`);
  if (rival && args.scenario !== "pace") {
    add("Observed", `${rival.name} pit lap`, second?.lap ?? null,
      `${rival.team ?? "Team unavailable"} · ${stintSummary(rival)}${second?.lane == null ? "" : ` · ${second.lane} s in pit lane`}`);
  }
  const cautions = timeline.filter(event => ["safety-car", "virtual-safety-car", "red-flag", "restart"].includes(event.kind));
  const conditions = [
    weather ? `Race weather summary: ${weather.air}°C air, ${weather.track}°C track, ${weather.rain ? "rain observed" : "no rain observed"}.` : "Weather unavailable.",
    cautions.length ? cautions.slice(0, 5).map(event => `${event.title}${event.lap === null ? "" : ` L${event.lap}`}`).join("; ") + "."
      : samples.messages?.length ? "No neutralization found in the available records." : "Race-control coverage unavailable.",
  ];
  add("Observed", "Conditions", null, conditions.join(" "));
  if (remaining !== null) add("Calculated", "Laps remaining", remaining, `After lap ${pivot} of ${raceLaps}.`);
  if (first && second && args.scenario !== "pace") {
    if (args.scenario === "pit_timing" || args.scenario === "undercut") {
      add("Calculated", "Pit lap difference", second.lap - first.lap, "Rival pit lap minus subject pit lap.");
    }
    const beforeLap = Math.min(first.lap, second.lap) - 1;
    const afterLap = Math.max(first.lap, second.lap) + 1;
    const before = sharedPosition(positions, first.driverNumber, second.driverNumber, beforeLap);
    const after = sharedPosition(positions, first.driverNumber, second.driverNumber, afterLap);
    add("Observed", "Track position checkpoints", null,
      before && after ? `L${beforeLap}: P${before.first} vs P${before.second}. L${afterLap}: P${after.first} vs P${after.second}.`
        : "Comparable position snapshots before and after both stops are unavailable.");
    if (before && after && args.scenario === "undercut") {
      const outcome = first.lap < second.lap && before.first > before.second
        ? after.first < after.second ? "Gained the position" : "No position gained"
        : "No earlier-stop attempt from behind established";
      add("Calculated", "Position outcome", outcome, "Based on the two shared checkpoints. Intent and causation remain unconfirmed.");
    }
    if (args.scenario === "undercut") {
      const subjectMean = first.after.seconds;
      const rivalMean = second.before.seconds;
      add("Calculated", "Clean-lap comparison (s/lap)",
        subjectMean !== null && rivalMean !== null ? Number((subjectMean - rivalMean).toFixed(3)) : null,
        subjectMean !== null && rivalMean !== null
          ? `Subject post-stop mean minus rival pre-stop mean (${first.after.laps} vs ${second.before.laps} laps). Different windows.`
          : "Insufficient clean laps on one or both sides of the pit sequence.");
    }
  }
  if (args.scenario === "pace") {
    const final = samples.stints.filter(stint => stint.driverNumber === subject.number).toSorted((a, b) => b.stintNumber - a.stintNumber)[0];
    const pace = final && compareStintPace(samples, final);
    add("Calculated", "Late minus early mean (s)", pace ? Number(pace.change.toFixed(3)) : null,
      pace ? `${pace.late.toFixed(3)} s vs ${pace.early.toFixed(3)} s, ${pace.sampleSize} clean laps in each window of the final stint.`
        : "Fewer than six distinct clean laps were available in the final stint.");
  }
  if (args.scenario === "counterfactual") {
    const threshold = breakEvenPace(input.hypotheticalExtraLoss, remaining);
    add("Calculated", "Break-even gain (s/lap)", threshold === null ? null : Number(threshold.toFixed(3)),
      threshold === null ? "Need remaining laps and a net extra stop-loss assumption."
        : `Hypothetical ${input.hypotheticalExtraLoss} s extra loss divided by ${remaining} laps. This is a threshold, not a predicted gain.`);
  }
  add("Documented", "Team explanation", null, "No documented team explanation is available for this scenario.");
  const possibilities = {
    compound: "A harder compound could suit a longer remaining stint or reduce pace drop-off. Grip, warm-up and traffic could change that trade-off.",
    pit_timing: "Tyre warm-up, traffic, track position or a shorter pit loss under neutralization could favour different pit laps.",
    undercut: "Cold tyres, traffic or a strong rival in-lap could blunt the gain. The checkpoints establish order, not which factor caused it.",
    pace: "Tyre degradation, traffic and changing track conditions are plausible. The timing comparison cannot isolate any cause or measure wear.",
    counterfactual: "An alternative would need a sustained gain above break-even after accounting for traffic, warm-up and race interruptions.",
  };
  if (args.scenario) add("Interpretation", "Possible explanation", null, possibilities[args.scenario]);
  return rows;
}

export { isStrategyReasoning } from "../racing-question.ts";
