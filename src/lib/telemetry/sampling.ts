import type { TelemetrySample, TimedLap } from "../../data/telemetry.ts";
import type { CarTelemetry, Lap } from "../f1/openf1.ts";

const maxLapSeconds = 300;
const samplePeriod = 0.5;

export function completedLap(row: Lap): { lap: TimedLap; from: string; to: string } | null {
  const { startsAt, durationSeconds } = row;
  if (!startsAt || durationSeconds === null || durationSeconds <= 0 || durationSeconds > maxLapSeconds || row.lapNumber < 1) return null;
  const start = Date.parse(startsAt);
  const end = start + Math.round(durationSeconds * 1000);
  if (!Number.isFinite(start) || end <= start) return null;

  return {
    lap: {
      number: row.lapNumber,
      duration: durationSeconds,
      sectors: [row.sector1Seconds, row.sector2Seconds, row.sector3Seconds],
      pitOut: row.pitOutLap === true,
    },
    from: startsAt,
    to: new Date(end).toISOString(),
  };
}

export function sampleCarData(rows: CarTelemetry[], from: string, to: string): TelemetrySample[] {
  const start = Date.parse(from);
  const end = Date.parse(to);
  const samples = new Map<number, { offset: number; sample: TelemetrySample }>();
  for (const row of rows) {
    const time = Date.parse(row.timestamp);
    if (!Number.isFinite(time) || time < start || time >= end) continue;
    const elapsed = (time - start) / 1000;
    const bucket = Math.round(elapsed / samplePeriod) * samplePeriod;
    if (bucket > (end - start) / 1000) continue;
    const offset = Math.abs(bucket - elapsed);
    const previous = samples.get(bucket);
    if (previous && previous.offset <= offset) continue;

    const { speedKph: speed, throttlePercent: throttle, brakePercent, gear } = row;
    if (speed === null && throttle === null && brakePercent === null && gear === null) continue;
    samples.set(bucket, {
      offset,
      sample: { elapsed: bucket, speed, throttle, brake: brakePercent === null ? null : Number(brakePercent > 0), gear },
    });
  }
  return [...samples.values()].map(({ sample }) => sample).sort((a, b) => a.elapsed - b.elapsed);
}
