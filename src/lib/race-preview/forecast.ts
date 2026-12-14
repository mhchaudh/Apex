import type { ScheduledSession } from "../../data/seasons.ts";

const hour = 3600_000;
const day = hour * 24;

export function planForecast(sessions: ScheduledSession[], now: number) {
  const starts = sessions.flatMap(session => {
    const time = Date.parse(session.startsAt ?? "");
    if (session.cancelled || session.kind === "weekend" || !Number.isFinite(time) || time < now) return [];
    return [{ kind: session.kind, hour: Math.floor(time / hour) * hour }];
  });
  const end = (Math.floor(now / day) + 16) * day;
  const eligible = starts.filter(session => session.hour < end).sort((a, b) => a.hour - b.hour);
  return {
    eligible, starts: starts.length,
    days: eligible.length ? Math.floor(eligible[eligible.length - 1].hour / day) - Math.floor(now / day) + 1 : 0,
  };
}

export type SessionForecast = { kind: string; hour: string; temperature: number | null; precipitation: number | null };
export type RaceForecast = {
  status: "available" | "outside-range" | "no-times" | "no-location" | "unavailable";
  sessions: SessionForecast[];
  partial?: boolean;
  checkedAt?: string;
};

export function readForecast(payload: unknown, eligible: ReturnType<typeof planForecast>["eligible"]): SessionForecast[] {
  if (!payload || typeof payload !== "object" || !("hourly" in payload) || !payload.hourly || typeof payload.hourly !== "object") return [];
  const fields = Object.fromEntries(Object.entries(payload.hourly));
  if (!Array.isArray(fields.time) || fields.time.length > 384 ||
      !Array.isArray(fields.temperature_2m) || !Array.isArray(fields.precipitation_probability)) return [];
  const times = new Map(fields.time.flatMap((value: unknown, index: number) =>
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? [[Date.parse(value + "Z"), index] as const] : []));
  const valid = (value: unknown, min: number, max: number) =>
    typeof value === "number" && Number.isFinite(value) && value >= min && value <= max ? value : null;
  return eligible.flatMap(({ kind, hour }) => {
    const index = times.get(hour);
    if (index === undefined) return [];
    const temperature = valid(fields.temperature_2m[index], -100, 70);
    const precipitation = valid(fields.precipitation_probability[index], 0, 100);
    return temperature !== null || precipitation !== null ? [{ kind, hour: new Date(hour).toISOString(), temperature, precipitation }] : [];
  });
}
