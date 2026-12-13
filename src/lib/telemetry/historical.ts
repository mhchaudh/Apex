import "server-only";

import { unstable_cache } from "next/cache";
import type { ComparedLap, TelemetryDriver, TelemetrySession } from "@/data/telemetry";
import { createOpenF1Client, openF1SessionKinds } from "@/lib/f1/openf1";
import { F1ProviderError } from "@/lib/f1/transport";
import { f1DataTag } from "@/lib/seasons/cache-tag";
import { completedLap, sampleCarData } from "./sampling";

function historicalClient() {
  return createOpenF1Client({ timeoutMs: 4500, signal: AbortSignal.timeout(15_000) });
}

const metadataCache = { revalidate: 900, tags: [f1DataTag] };

export const telemetrySessions = unstable_cache(async (year: number, meeting: number): Promise<TelemetrySession[]> => {
  const sessions = await historicalClient().getSessions(year, meeting);
  return sessions.filter(session => Object.hasOwn(openF1SessionKinds, session.name))
    .sort((first, second) => Date.parse(first.startsAt) - Date.parse(second.startsAt))
    .map(session => ({ key: session.sessionKey, name: session.name }));
}, ["telemetry-sessions-v1"], metadataCache);

export const telemetryDrivers = unstable_cache(async (session: number): Promise<TelemetryDriver[]> => {
  const rows = await historicalClient().getHistoricalDrivers(session);
  const drivers = new Map<number, TelemetryDriver>();
  for (const row of rows) {
    const color = row.colour?.replace(/^#/, "");
    drivers.set(row.driverNumber, {
      number: row.driverNumber,
      name: row.name ?? `Driver ${row.driverNumber}`,
      color: color && /^[\da-f]{6}$/i.test(color) ? `#${color}` : null,
    });
  }
  return [...drivers.values()].sort((first, second) => first.name.localeCompare(second.name));
}, ["telemetry-drivers-v1"], metadataCache);

export const telemetryLaps = unstable_cache(async (session: number, driver: number) => {
  const rows = await historicalClient().getLaps(session, driver);
  const laps = new Map<number, NonNullable<ReturnType<typeof completedLap>>>();
  for (const row of rows) {
    const window = completedLap(row);
    if (window) laps.set(window.lap.number, window);
  }
  return [...laps.values()].sort((first, second) => first.lap.number - second.lap.number);
}, ["telemetry-laps-v1"], metadataCache);

class MissingLapTrace extends Error {}

const cachedLapTrace = unstable_cache(async (sessionKey: number, driverNumber: number, from: string, to: string) => {
  const rows = await historicalClient().getCarTelemetry({ sessionKey, driverNumber, from, to });
  const samples = sampleCarData(rows, from, to);
  if (!samples.length) throw new MissingLapTrace();
  return samples;
}, ["telemetry-sampled-lap-v1"], { revalidate: 86_400 });

export async function compareLap(session: number, driver: TelemetryDriver, window: Awaited<ReturnType<typeof telemetryLaps>>[number]): Promise<ComparedLap> {
  const { lap, from, to } = window;
  try {
    const samples = await cachedLapTrace(session, driver.number, from, to);
    return { driver, lap, samples, status: "available" };
  } catch (error) {
    const missing = error instanceof MissingLapTrace || error instanceof F1ProviderError && error.code === "unavailable";
    return { driver, lap, samples: [], status: missing ? "missing" : "unavailable" };
  }
}
