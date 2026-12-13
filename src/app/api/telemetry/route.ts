import type { TelemetryComparison } from "@/data/telemetry";
import { loadSeasonCatalog } from "@/lib/seasons/catalog";
import { compareLap, telemetryDrivers, telemetryLaps, telemetrySessions } from "@/lib/telemetry/historical";

export const maxDuration = 60;

function positiveInt(value: string | null, max = 999_999) {
  if (!value || !/^[1-9]\d{0,5}$/.test(value)) return null;
  const number = Number(value);
  return number <= max ? number : null;
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const year = positiveInt(query.get("season"), 9999);
  const meeting = positiveInt(query.get("meeting"));
  const stage = query.get("stage");
  const session = positiveInt(query.get("session"));
  const driver = positiveInt(query.get("driver"), 999);
  const opponent = positiveInt(query.get("opponent"), 999);
  const firstLap = positiveInt(query.get("lap"), 999);
  const secondLap = positiveInt(query.get("opponentLap"), 999);
  if (!year || year < 2023 || !meeting ||
      !(stage === "sessions" || session && (stage === "drivers" || driver && (
        stage === "laps" || stage === "comparison" && opponent && opponent !== driver && firstLap && secondLap
      )))) {
    return Response.json({ error: "Invalid telemetry selection." }, { status: 400 });
  }

  try {
    const catalog = await loadSeasonCatalog();
    if (!catalog) return Response.json({ error: "The season schedule is temporarily unavailable." }, { status: 503 });
    const race = catalog.seasons.find(season => season.id === String(year))?.races
      .find(race => race.meetingKey === meeting && race.status !== "upcoming" && race.status !== "cancelled");
    if (!race) return Response.json({ error: "This weekend is outside the available historical schedule." }, { status: 404 });

    const sessions = await telemetrySessions(year, meeting);
    if (stage === "sessions") return Response.json(sessions);
    if (!session || !sessions.some(option => option.key === session)) {
      return Response.json({ error: "This session is outside the historical weekend." }, { status: 404 });
    }

    const drivers = await telemetryDrivers(session);
    if (stage === "drivers") return Response.json(drivers);
    const selected = drivers.find(option => option.number === driver);
    if (!selected) return Response.json({ error: "This driver is outside the session lineup." }, { status: 404 });
    if (stage === "laps") {
      const laps = await telemetryLaps(session, selected.number);
      return Response.json(laps.map(({ lap }) => lap));
    }

    const other = drivers.find(option => option.number === opponent);
    if (!other) return Response.json({ error: "This driver is outside the session lineup." }, { status: 404 });
    const [first, second] = await Promise.all([telemetryLaps(session, selected.number), telemetryLaps(session, other.number)]);
    const left = first.find(({ lap }) => lap.number === firstLap);
    const right = second.find(({ lap }) => lap.number === secondLap);
    if (!left || !right) return Response.json({ error: "Both laps must have published timing and a start timestamp." }, { status: 404 });

    const laps = await Promise.all([compareLap(session, selected, left), compareLap(session, other, right)]);
    return Response.json({ laps } satisfies TelemetryComparison);
  } catch {
    return Response.json({ error: "OpenF1 historical data is temporarily unavailable. Try again shortly." }, { status: 503 });
  }
}
