import { buildRaceStrategy } from "../strategy/stints.ts";
import { buildRaceTimeline } from "../timeline/race-events.ts";
import type { RecapEvidence } from "./store.ts";
import type { RaceRecap } from "./types.ts";

function championshipChange(rows: RecapEvidence["driverTable"], round: number, label: string) {
  const leader = rows.find(row => row.round === round && row.position === 1);
  if (!leader) return null;
  const runnerUp = rows.find(row => row.round === round && row.position === 2);
  const previous = rows.find(row => row.round === round - 1 && row.position === 1);
  const previousSecond = rows.find(row => row.round === round - 1 && row.position === 2);
  const gap = runnerUp ? leader.points - runnerUp.points : null;
  const delta = previous && previousSecond && previous.name === leader.name && gap !== null
    ? gap - (previous.points - previousSecond.points) : null;
  const change = previous && previous.name !== leader.name
    ? ` Took the lead from ${previous.name}.`
    : delta ? ` The lead ${delta > 0 ? "grew" : "fell"} by ${Math.abs(delta)} points from the previous round.` : "";
  return `${label}: ${leader.name} leads with ${leader.points} points${gap === null ? "" : `, ${gap} ahead of ${runnerUp?.name}`}.${change}`;
}

export function buildRaceRecap(evidence: RecapEvidence, season: number, round: number, name: string) {
  const { results, driverTable, constructorTable, lapRows, stints, pits, messages } = evidence;
  const classified = results.filter(row => /^\d+$/.test(row.classification) && row.position > 0)
    .sort((a, b) => a.position - b.position);
  const winner = classified.find(row => row.position === 1);
  if (!winner) return null;
  const podium = classified.filter(row => row.position >= 2 && row.position <= 3);
  const identities = results.map(row => ({ driver: row.name, number: row.number, team: row.team, laps: row.laps }));
  const samples = { stints, laps: lapRows.length ? lapRows : null, pits: pits.length ? pits : null, messages: messages.length ? messages : null };
  const strategy = buildRaceStrategy(samples, identities);
  const timeline = buildRaceTimeline({
    control: messages, laps: lapRows, pits, leaders: [], drivers: identities,
    podium: [winner.number, ...podium.map(row => row.number)], winner: { number: winner.number, laps: winner.laps },
  });
  const moments = timeline.filter(event => ["safety-car", "virtual-safety-car", "red-flag", "restart", "penalty"].includes(event.kind))
    .slice(0, 4).map(event => event.lap === null ? event.title : `Lap ${event.lap} · ${event.title}`);
  const mover = classified.flatMap(row => row.grid !== null && row.grid > row.position
    ? [{ ...row, gained: row.grid - row.position }] : []).sort((a, b) => b.gained - a.gained || a.position - b.position)[0];
  const fastest = classified.find(row => row.fastestLap?.rank === 1 && row.fastestLap.timeText);
  const performances = [
    mover ? `${mover.name} gained ${mover.gained} places from the published grid (P${mover.grid} to P${mover.position}).` : null,
    fastest ? `${fastest.name} set the fastest recorded lap (${fastest.fastestLap?.timeText}).` : null,
  ].filter((value): value is string => value !== null);
  const winnerStints = strategy.drivers.find(row => row.number === winner.number)?.stints ?? [];
  const compounds = winnerStints.map(stint => stint.compound).filter(compound => compound !== "unknown");
  const quickest = strategy.pitStops?.filter(stop => stop.stationary !== null)
    .sort((left, right) => (left.stationary ?? Infinity) - (right.stationary ?? Infinity))[0];
  const strategyNotes = [
    compounds.length && compounds.length === winnerStints.length
      ? `${winner.name} ran ${compounds.join(" → ")} across the recorded stints.` : null,
    quickest?.stationary != null ? `${quickest.driver} recorded the shortest measured stationary stop, ${quickest.stationary.toFixed(3)} s on lap ${quickest.lap}.` : null,
  ].filter((value): value is string => value !== null);
  const championship = [championshipChange(driverTable, round, "Drivers"), championshipChange(constructorTable, round, "Constructors")]
    .filter((value): value is string => value !== null);
  const path = `/calendar/${season}/${season}-${round}`;
  const recap: RaceRecap = {
    overview: `${winner.name}${winner.team ? ` (${winner.team})` : ""} won the ${name}.${podium.length ? ` ${podium.map(row => `${row.name} finished P${row.position}`).join("; ")}.` : ""}`,
    moments, performances, strategy: strategyNotes, championship, interpretation: null,
    sources: [
      { label: "Race classification · Jolpica F1", href: `${path}?section=results` },
      ...(moments.length ? [{ label: "Race timeline · OpenF1", href: `${path}?section=timeline` }] : []),
      ...(strategyNotes.length ? [{ label: "Tyres and pit stops · OpenF1", href: `${path}?section=strategy` }] : []),
      ...(driverTable.some(item => item.round === round && item.position === 1)
        ? [{ label: "Driver standings · Jolpica F1", href: `/standings?season=${season}&round=${round}&kind=drivers` }] : []),
      ...(constructorTable.some(item => item.round === round && item.position === 1)
        ? [{ label: "Constructor standings · Jolpica F1", href: `/standings?season=${season}&round=${round}&kind=constructors` }] : []),
      { label: "Jolpica data terms", href: "https://github.com/jolpica/jolpica-f1/blob/main/TERMS.md" },
    ],
  };

  return {
    recap,
    signals: {
      neutralizationRecorded: timeline.some(event => ["safety-car", "virtual-safety-car", "red-flag"].includes(event.kind)),
      contrastingTyreSequences: new Set(strategy.drivers.filter(row => row.stints.length > 0)
        .map(row => row.stints.map(stint => stint.compound).join(","))).size > 1,
      stationaryStopsAvailable: Boolean(quickest),
    },
  };
}
