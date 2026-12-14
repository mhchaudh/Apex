import { createHash } from "node:crypto";
import type { ScheduledSession } from "../../data/seasons.ts";
import type { RacePreviewData } from "./data";

export function racePreviewVersion(seasonId: string, raceId: string, schedule: ScheduledSession[], data: RacePreviewData) {
  const { status, sessions, partial } = data.forecast;
  return createHash("sha256").update(JSON.stringify({
    seasonId, raceId,
    schedule: schedule.map(({ kind, startsAt, date, cancelled }) => [kind, startsAt, date ?? null, cancelled ?? false])
      .sort((left, right) => String(left[0]).localeCompare(String(right[0]))),
    ...data, forecast: { status, sessions, partial },
  })).digest("hex");
}
