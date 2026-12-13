import type { ControlSample, LapSample, PitSample } from "../strategy/stints.ts";

export const timelineCategories = {
  race: "Race",
  control: "Race control",
  penalty: "Penalties",
  lead: "Lead changes",
  pit: "Pit stops",
};

export type TimelineCategory = keyof typeof timelineCategories;
export type RaceTimelineEvent = {
  id: string;
  category: TimelineCategory;
  kind: "start" | "finish" | "safety-car" | "virtual-safety-car" | "red-flag" | "restart" | "penalty" | "lead" | "pit";
  title: string;
  timestamp: string;
  lap: number | null;
  driverNumbers: number[];
  source: "openf1:race_control" | "openf1:position" | "openf1:pit" | "openf1:laps";
  messages?: string[];
  groupId?: string;
};

type Leader = { timestamp: string; driverNumber: number };
type Driver = { number: number; driver: string };
const byTime = <T extends { timestamp: string }>(a: T, b: T) => Date.parse(a.timestamp) - Date.parse(b.timestamp);
const orderTimestamp = (value: string) => Date.parse(value);
const validLap = (lap?: number | null) => lap !== undefined && lap !== null && lap > 0 ? lap : null;
const iso = (value: number) => new Date(value).toISOString();

export type TimelineSamples = {
  control: ControlSample[];
  laps: LapSample[];
  pits: PitSample[];
  leaders: Leader[];
  drivers: Driver[];
  winner?: { number: number; laps: number | null };
  podium: number[];
};

export function buildRaceTimeline(data: TimelineSamples): RaceTimelineEvent[] {
  const events: RaceTimelineEvent[] = [];
  const drivers = new Map(data.drivers.map(driver => [driver.number, driver.driver]));
  const name = (number: number) => drivers.get(number) ?? `Car ${number}`;
  const lapStarts = data.laps.flatMap(lap => lap.startsAt && validLap(lap.lapNumber)
    ? [{ ...lap, time: orderTimestamp(lap.startsAt) }] : []).filter(lap => Number.isFinite(lap.time)).sort((a, b) => a.time - b.time);
  const lapAt = (time: number, driverNumber?: number) => {
    const driverLap = driverNumber === undefined ? undefined : lapStarts.findLast(lap => lap.driverNumber === driverNumber && lap.time <= time);
    if (driverLap) return driverLap.lapNumber;
    const raceLap = lapStarts.reduce((latest, lap) => lap.time <= time ? Math.max(latest, lap.lapNumber) : latest, 0);
    return raceLap || null;
  };
  const control = data.control.filter(row => Number.isFinite(orderTimestamp(row.timestamp))).toSorted(byTime);
  const start = control.find(row => /^(?:RACE|SESSION) STARTED\b/i.test(row.message.trim()));
  const firstLap = lapStarts.find(lap => lap.lapNumber === 1);
  const startedAt = start?.timestamp ?? (firstLap ? iso(firstLap.time) : null);
  const finish = control.find(row => row.flag?.toUpperCase() === "CHEQUERED" ||
    /^(?:CHEQUERED FLAG|RACE FINISHED)\b/i.test(row.message.trim()));
  const winningLap = lapStarts.find(lap => lap.driverNumber === data.winner?.number && lap.lapNumber === data.winner.laps);
  const finishedAt = finish?.timestamp ?? (winningLap?.durationSeconds && winningLap.durationSeconds > 0
    ? iso(winningLap.time + winningLap.durationSeconds * 1000) : null);

  function add(event: Omit<RaceTimelineEvent, "id">) {
    const result = { ...event, id: `${event.kind}:${event.timestamp}:${event.driverNumbers.join(",")}` };
    events.push(result);
    return result;
  }

  if (startedAt) add({
    kind: "start", category: "race", title: start ? "Race start" : "First recorded race lap",
    timestamp: startedAt, lap: 1, driverNumbers: [], source: start ? "openf1:race_control" : "openf1:laps",
  });
  if (finishedAt) add({
    kind: "finish", category: "race", title: finish ? "Chequered flag" : "Winner completes final lap",
    timestamp: finishedAt, lap: validLap(finish?.lapNumber) ?? data.winner?.laps ?? lapAt(orderTimestamp(finishedAt)),
    driverNumbers: data.winner ? [data.winner.number] : [], source: finish ? "openf1:race_control" : "openf1:laps",
  });

  let caution: RaceTimelineEvent | undefined;
  const cautions: { start: number; end: number; id: string; title: string }[] = [];
  const recentPenalties = new Map<string, number>();
  for (const row of control) {
    const text = row.message.trim();
    const message = text.toUpperCase().replace(/\s+/g, " ");
    const time = orderTimestamp(row.timestamp);
    const lap = validLap(row.lapNumber) ?? lapAt(time, row.driverNumber ?? undefined);
    const kind = row.flag?.toUpperCase() === "RED" || /^(?:RED FLAG|RACE SUSPENDED)\b/.test(message)
      ? "red-flag" : /^(?:VIRTUAL SAFETY CAR|VSC) DEPLOYED\b/.test(message) ? "virtual-safety-car"
        : /^SAFETY CAR DEPLOYED\b/.test(message) ? "safety-car" : null;
    const duringRace = (!startedAt || time >= orderTimestamp(startedAt)) && (!finishedAt || time <= orderTimestamp(finishedAt));
    if (duringRace && kind && caution?.kind !== kind) {
      if (caution) cautions.push({ start: orderTimestamp(caution.timestamp), end: time, id: caution.id, title: caution.title });
      caution = add({
        category: "control", kind, title: kind === "red-flag" ? "Red flag" : kind === "safety-car" ? "Safety car" : "Virtual safety car",
        timestamp: row.timestamp, lap, driverNumbers: [], source: "openf1:race_control", messages: [text],
      });
    } else if (caution && /^(?:SAFETY CAR IN THIS LAP|VIRTUAL SAFETY CAR ENDING|VSC ENDING|RACE WILL RESUME)\b/.test(message)) {
      if (!caution.messages?.includes(text)) caution.messages?.push(text);
    } else if (caution && duringRace &&
      (/^(?:(?:RACE|SESSION) (?:RESUMED|RESTARTED)|TRACK CLEAR|VSC ENDED|VIRTUAL SAFETY CAR ENDED)\b/.test(message) ||
        (row.flag?.toUpperCase() === "GREEN" && row.scope?.toUpperCase() === "TRACK" && !message.includes("PIT EXIT")))) {
      cautions.push({ start: orderTimestamp(caution.timestamp), end: time, id: caution.id, title: caution.title });
      add({
        category: "control", kind: "restart", title: caution.kind === "red-flag" ? "Race resumed" :
          caution.kind === "safety-car" ? "Safety car period ended" : "Virtual safety car period ended",
        timestamp: row.timestamp, lap, source: "openf1:race_control", driverNumbers: [], groupId: caution.id, messages: [text],
      });
      caution = undefined;
    }

    const confirmed = /(?:\b(?:TIME|DRIVE[- ]THROUGH|STOP[- ]AND[- ]GO|GRID|SECOND|SEC) PENALTY\b|\bDISQUALIFIED\b)/.test(message) &&
      !/\b(?:NOTED|INVESTIGATION|NO FURTHER ACTION|NO PENALTY|PENALTY SERVED|PENALTY APPEAL)\b/.test(message);
    if (!confirmed || /^CAR \d+ .*\bSERVED\b/.test(message) || time - (recentPenalties.get(message) ?? -Infinity) < 90_000) continue;
    recentPenalties.set(message, time);
    add({
      category: "penalty", kind: "penalty", title: "Penalty decision", timestamp: row.timestamp, lap,
      driverNumbers: row.driverNumber == null ? [] : [row.driverNumber], source: "openf1:race_control", messages: [text],
    });
  }
  if (caution) cautions.push({
    start: orderTimestamp(caution.timestamp), end: finishedAt ? orderTimestamp(finishedAt) : Infinity,
    id: caution.id, title: caution.title,
  });

  const leaders = data.leaders.filter(row => Number.isFinite(orderTimestamp(row.timestamp))).toSorted(byTime);
  let leader = startedAt ? leaders.findLast(row => orderTimestamp(row.timestamp) <= orderTimestamp(startedAt)) : undefined;
  const raceLeaders: Leader[] = leader ? [leader] : [];
  for (const row of leaders) {
    if (startedAt && orderTimestamp(row.timestamp) <= orderTimestamp(startedAt)) continue;
    if (finishedAt && orderTimestamp(row.timestamp) > orderTimestamp(finishedAt)) break;
    if (leader?.driverNumber === row.driverNumber) continue;
    raceLeaders.push(row);
    if (leader) add({
      category: "lead", kind: "lead", title: `${name(row.driverNumber)} takes the recorded lead`,
      timestamp: row.timestamp, lap: lapAt(orderTimestamp(row.timestamp), row.driverNumber),
      driverNumbers: [row.driverNumber, leader.driverNumber], source: "openf1:position",
    });
    leader = row;
  }

  const pitGroups = new Map<string, { stops: PitSample[]; caution?: typeof cautions[number] }>();
  const stops = data.pits.filter(stop => {
    const time = orderTimestamp(stop.timestamp);
    return Number.isFinite(time) && validLap(stop.lapNumber) &&
      (!startedAt || time >= orderTimestamp(startedAt)) && (!finishedAt || time <= orderTimestamp(finishedAt));
  }).toSorted(byTime);
  const quickest = stops.filter(stop => (stop.stopDurationSeconds ?? 0) > 0)
    .toSorted((a, b) => (a.stopDurationSeconds ?? Infinity) - (b.stopDurationSeconds ?? Infinity)).slice(0, 3);
  for (const stop of stops) {
    const time = orderTimestamp(stop.timestamp);
    const active = cautions.find(period => time >= period.start && time <= period.end);
    const inLead = raceLeaders.findLast(row => orderTimestamp(row.timestamp) <= time)?.driverNumber === stop.driverNumber;
    if (!active && !inLead && !data.podium.includes(stop.driverNumber) && !quickest.includes(stop)) continue;
    const key = active ? `${active.id}:${stop.lapNumber}` : `lap:${stop.lapNumber}`;
    const group = pitGroups.get(key) ?? { stops: [], caution: active };
    group.stops.push(stop);
    pitGroups.set(key, group);
  }
  for (const { stops: grouped, caution: period } of pitGroups.values()) {
    const first = grouped[0];
    const numbers = [...new Set(grouped.map(stop => stop.driverNumber))];
    const title = grouped.length > 1 ? "Pit stops" : `${name(first.driverNumber)} pits`;
    add({
      category: "pit", kind: "pit", title: period ? `${title} during ${period.title.toLowerCase()}` : title,
      timestamp: first.timestamp, lap: first.lapNumber, driverNumbers: numbers, source: "openf1:pit", groupId: period?.id,
      messages: grouped.map(stop => {
        const seconds = stop.stopDurationSeconds;
        return seconds != null && seconds > 0 ? `${name(stop.driverNumber)} · ${seconds.toFixed(3)} s stationary` : name(stop.driverNumber);
      }),
    });
  }
  return events.sort(byTime);
}
