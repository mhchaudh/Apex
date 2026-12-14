export const compounds = {
  soft: { label: "Soft", short: "S", colour: "#ff565d" },
  medium: { label: "Medium", short: "M", colour: "#ffd04a" },
  hard: { label: "Hard", short: "H", colour: "#e8e9ee" },
  intermediate: { label: "Intermediate", short: "I", colour: "#52d187" },
  wet: { label: "Wet", short: "W", colour: "#65a9ff" },
  unknown: { label: "Unknown", short: "?", colour: "#8b8b99" },
};

export type Compound = keyof typeof compounds;
export type StintSample = {
  driverNumber: number;
  stintNumber: number;
  compound: string | null;
  firstLap: number | null;
  lastLap: number | null;
  tyreAgeAtStartLaps: number | null;
};

export type LapSample = {
  driverNumber: number;
  lapNumber: number;
  startsAt: string | null;
  durationSeconds: number | null;
  pitOutLap: boolean | null;
};

export type PitSample = {
  driverNumber: number;
  lapNumber: number;
  timestamp: string;
  laneDurationSeconds?: number | null;
  stopDurationSeconds?: number | null;
};

export type PaceSample = { seconds: number | null; laps: number };

export function paceLabel(seconds: number) {
  const ms = Math.round(seconds * 1000);
  return `${Math.floor(ms / 60_000)}:${(ms % 60_000 / 1000).toFixed(3).padStart(6, "0")}`;
}

function averagePace(laps: LapSample[]): PaceSample {
  return {
    seconds: laps.length >= 3 ? laps.reduce((total, lap) => total + (lap.durationSeconds ?? 0), 0) / laps.length : null,
    laps: laps.length,
  };
}

function validDuration(seconds: number | null | undefined) {
  return seconds != null && Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

export type PitStop = {
  id: string;
  driverNumber: number;
  driver: string;
  team: string | null;
  lap: number;
  timestamp: string;
  previous: Compound | null;
  next: Compound | null;
  stationary: number | null;
  lane: number | null;
  before: PaceSample;
  after: PaceSample;
};
export type ControlSample = {
  timestamp: string; message: string; flag: string | null; scope: string | null; sector: number | null;
  driverNumber?: number | null; lapNumber?: number | null;
};

export type StrategySamples = {
  stints: StintSample[];
  laps: LapSample[] | null;
  pits: PitSample[] | null;
  messages: ControlSample[] | null;
};

type DriverIdentity = { number: number; driver: string; team: string | null; laps?: number | null };

export function compoundKey(value: string | null): Compound {
  const key = value?.trim().toLowerCase();
  return key && Object.hasOwn(compounds, key) ? key as Compound : "unknown";
}

function cautionWindows(events: ControlSample[]) {
  const open = new Map<string, number>();
  const windows: { start: number; end: number }[] = [];
  const clear = (key: string, end: number) => {
    const start = open.get(key);
    if (start !== undefined) windows.push({ start, end });
    open.delete(key);
  };
  for (const event of events.toSorted((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp))) {
    const time = Date.parse(event.timestamp);
    if (!Number.isFinite(time)) continue;
    const message = event.message.toUpperCase();
    const flag = event.flag?.toUpperCase();
    const scope = event.scope?.toUpperCase();
    const sector = scope === "SECTOR" ? `sector:${event.sector ?? "unknown"}` : "track";
    if (flag === "RED" || /^RED FLAG|^RACE SUSPENDED/.test(message)) {
      if (!open.has("red")) open.set("red", time);
    } else if (/(?:^VIRTUAL SAFETY CAR|^SAFETY CAR|^VSC) DEPLOYED/.test(message)) {
      if (!open.has("safety")) open.set("safety", time);
    } else if (flag === "YELLOW" || flag === "DOUBLE YELLOW") {
      if (!open.has(sector)) open.set(sector, time);
    } else if (((flag === "GREEN" || flag === "CLEAR") && scope !== "DRIVER" && !message.includes("PIT EXIT")) ||
        /^(?:TRACK CLEAR|RACE RESUMED|(?:VIRTUAL SAFETY CAR|VSC) (?:ENDED|WITHDRAWN))\b/.test(message)) {
      if (scope === "SECTOR") clear(sector, time);
      else for (const key of open.keys()) clear(key, time);
    }
  }
  return [...windows, ...Array.from(open.values(), start => ({ start, end: Infinity }))];
}

function selectCleanLaps(
  samples: StrategySamples, number: number, windows: ReturnType<typeof cautionWindows> | null,
): LapSample[] {
  if (!windows || !samples.pits || !samples.laps) return [];
  const pitLaps = new Set(samples.pits.filter(stop => stop.driverNumber === number).map(stop => stop.lapNumber));
  const freshStintLaps = new Set(samples.stints.filter(stint => stint.driverNumber === number && stint.stintNumber > 1)
    .map(stint => stint.firstLap));
  return samples.laps.filter(lap => {
    if (lap.driverNumber !== number || lap.lapNumber <= 1 || lap.pitOutLap !== false ||
      pitLaps.has(lap.lapNumber) || freshStintLaps.has(lap.lapNumber)) return false;
    const start = Date.parse(lap.startsAt ?? "");
    const seconds = lap.durationSeconds;
    return Number.isFinite(start) && seconds !== null && Number.isFinite(seconds) && seconds > 0 &&
      !windows.some(window => start < window.end && start + seconds * 1000 > window.start);
  });
}

export function compareStintPace(samples: StrategySamples, stint: StintSample) {
  const windows = samples.messages?.length ? cautionWindows(samples.messages) : null;
  const { firstLap, lastLap } = stint;
  if (firstLap === null || lastLap === null) return null;
  const laps = Array.from(new Map(selectCleanLaps(samples, stint.driverNumber, windows)
    .filter(lap => lap.lapNumber >= firstLap && lap.lapNumber <= lastLap)
    .map(lap => [lap.lapNumber, lap])).values()).sort((a, b) => a.lapNumber - b.lapNumber);
  if (laps.length < 6) return null;
  const early = averagePace(laps.slice(0, 3)).seconds;
  const late = averagePace(laps.slice(-3)).seconds;
  if (early === null || late === null) return null;
  return { early, late, change: late - early, sampleSize: 3 };
}

export function buildRaceStrategy(samples: StrategySamples, classification: DriverIdentity[]) {
  const identities = new Map(classification.map(driver => [driver.number, driver]));
  const recordedNumbers = new Set([...samples.stints, ...(samples.pits ?? [])].map(row => row.driverNumber));
  const numbers = [...identities.keys()].filter(number => recordedNumbers.delete(number)).concat([...recordedNumbers].sort((a, b) => a - b));
  const windows = samples.messages?.length ? cautionWindows(samples.messages) : null;
  const reportedLaps = Math.max(0, ...classification.map(row => row.laps ?? 0));
  const raceLaps = reportedLaps || Math.max(0, ...samples.stints.map(row => Math.max(row.firstLap ?? 0, row.lastLap ?? 0)));

  const pitStops: PitStop[] = [];
  const drivers = numbers.map(number => {
    const identity = identities.get(number);
    const raw = samples.stints.filter(row => row.driverNumber === number).sort((a, b) => a.stintNumber - b.stintNumber);
    const pitEvents = samples.pits ? Array.from(new Map(samples.pits.filter(row => row.driverNumber === number)
      .map(row => [`${row.lapNumber}:${row.timestamp}`, row])).values())
      .sort((a, b) => a.lapNumber - b.lapNumber || Date.parse(a.timestamp) - Date.parse(b.timestamp)) : null;
    const cleanLaps = selectCleanLaps(samples, number, windows);
    const stints = raw.map(row => {
      const { firstLap, lastLap } = row;
      const length = firstLap !== null && lastLap !== null && firstLap >= 1 && lastLap >= firstLap
        ? lastLap - firstLap + 1 : null;
      const times = firstLap !== null && lastLap !== null && length !== null
        ? cleanLaps.filter(lap => lap.lapNumber >= firstLap && lap.lapNumber <= lastLap) : [];
      const pace = averagePace(times);
      return {
        number: row.stintNumber, compound: compoundKey(row.compound), firstLap, lastLap, length,
        tyreAge: row.tyreAgeAtStartLaps, pace: pace.seconds, samples: pace.laps,
      };
    });
    for (const [index, stop] of (pitEvents ?? []).entries()) {
      const lap = stop.lapNumber;
      const changes = raw.slice(1).flatMap((next, i) => {
        const previous = raw[i];
        if (previous.lastLap === null || next.firstLap === null ||
            next.stintNumber !== previous.stintNumber + 1 || next.firstLap !== previous.lastLap + 1) return [];
        // OpenF1 generally records the in-lap. Accept an adjacent out-lap only when the boundary is unique.
        return next.firstLap === lap + 1 || next.firstLap === lap ? [{ previous, next }] : [];
      });
      const atBoundary = changes.length === 1 ? changes[0] : undefined;
      const competingStop = atBoundary && pitEvents?.some(other => other !== stop &&
        (other.lapNumber === atBoundary.next.firstLap || other.lapNumber === atBoundary.previous.lastLap));
      const change = competingStop ? undefined : atBoundary;
      const earlierStop = pitEvents?.[index - 1]?.lapNumber ?? 0;
      const laterStop = pitEvents?.[index + 1]?.lapNumber ?? Infinity;
      const timestamp = Date.parse(stop.timestamp);
      const start = Math.max(lap - 5, earlierStop + 1, change?.previous.firstLap ?? 1);
      const end = Math.min(lap + 5, laterStop - 1, change?.next.lastLap ?? Infinity);
      const before = cleanLaps.filter(sample => sample.lapNumber >= start && sample.lapNumber < lap &&
        Date.parse(sample.startsAt ?? "") + (sample.durationSeconds ?? 0) * 1000 <= timestamp);
      const after = cleanLaps.filter(sample => sample.lapNumber > lap && sample.lapNumber <= end &&
        Date.parse(sample.startsAt ?? "") >= timestamp);
      pitStops.push({
        id: `${number}:${lap}:${stop.timestamp}`, driverNumber: number, driver: identity?.driver ?? `Car ${number}`,
        team: identity?.team ?? null, lap, timestamp: stop.timestamp,
        previous: change ? compoundKey(change.previous.compound) : null,
        next: change ? compoundKey(change.next.compound) : null,
        stationary: validDuration(stop.stopDurationSeconds), lane: validDuration(stop.laneDurationSeconds),
        before: averagePace(before), after: averagePace(after),
      });
    }
    const starting = stints.find(stint => stint.number === 1 && stint.firstLap === 1);
    const completeSequence = stints.length > 0 && stints.every((stint, index) => stint.number === index + 1);
    return {
      number, name: identity?.driver ?? `Car ${number}`, team: identity?.team ?? null,
      starting: starting?.compound ?? null,
      // A fresh set of the same compound is still a tyre change. Pit visits are counted independently.
      changes: completeSequence ? Math.max(0, stints.length - 1) : null,
      stops: pitEvents?.length ?? null,
      stints,
    };
  });
  return {
    raceLaps, drivers,
    pitStops: samples.pits === null ? null : pitStops.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp)),
  };
}

export type RaceStrategyData = ReturnType<typeof buildRaceStrategy>;
