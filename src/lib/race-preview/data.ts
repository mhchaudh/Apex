import "server-only";

import { unstable_cache } from "next/cache";
import type { Race, SeasonCatalog, SeasonView } from "@/data/seasons";
import { completedRounds } from "@/data/standings";
import { resultsForSession } from "@/lib/seasons/weekend-data";
import { planForecast, readForecast, type RaceForecast } from "./forecast";

const circuitNotes: Record<string, { detail: string; angle: string; source: string }> = {
  albert_park: { detail: "A fast parkland layout with quick changes of direction.", angle: "balance in fast direction changes",
    source: "https://www.formula1.com/en/latest/article/circuit-guide-2026-australian-grand-prix-albert-park.19zPlhKhMbTaVNFIPKAAMa" },
  silverstone: { detail: "Linked high-speed corners put a premium on stability through sustained direction changes.", angle: "fast corner sequences and tyre management",
    source: "https://www.formula1.com/en/latest/article/circuit-guide-everything-you-need-to-know-about-silverstone-2026.5Sl0O8g393enBWVIkjRzOr" },
  monaco: { detail: "Tight corners and narrow streets limit passing opportunities.", angle: "track position on a narrow street circuit",
    source: "https://www.formula1.com/en/latest/article/circuit-guide-everything-you-need-to-know-about-the-circuit-de-monaco.vFsmfGHr6RWyLFtxi58wi" },
  suzuka: { detail: "Fast linked bends in the opening sector contrast with slower corners later in the lap.", angle: "balance between fast linked bends and slow corners",
    source: "https://www.formula1.com/en/latest/article/circuit-guide-everything-you-need-to-know-about-the-suzuka-circuit.2BbgsRdkeux78UBGbmYiZV" },
  monza: { detail: "High-speed stretches lead into heavy braking zones and tight chicanes.", angle: "straight-line speed, braking, and chicane exits",
    source: "https://www.formula1.com/en/latest/article/circuit-guide-everything-you-need-to-know-about-the-autodromo-nazionale-monza.51PKqBRlxNs0fzLWQzsnd0" },
};

const loadWeather = unstable_cache(async (latitude: number, longitude: number, days: number, utcDate: string) => {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: String(latitude), longitude: String(longitude), timezone: "UTC",
    hourly: "temperature_2m,precipitation_probability", temperature_unit: "celsius",
    start_date: utcDate, end_date: new Date(Date.parse(utcDate) + (days - 1) * 86_400_000).toISOString().slice(0, 10),
  }).toString();
  const response = await fetch(url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error("Forecast unavailable");
  return { payload: await response.json() as unknown, checkedAt: new Date().toISOString() };
}, ["race-preview-weather-v1"], { revalidate: 3600 });

async function forecastForRace(race: Race, now: number): Promise<RaceForecast> {
  const plan = planForecast(race.sessions ?? [], now);
  if (!plan.starts) return { status: "no-times", sessions: [] };
  if (!plan.days) return { status: "outside-range", sessions: [] };
  const { latitude, longitude } = race.coordinates ?? {};
  if (latitude === undefined || longitude === undefined ||
      !Number.isFinite(latitude) || Math.abs(latitude) > 90 || !Number.isFinite(longitude) || Math.abs(longitude) > 180) {
    return { status: "no-location", sessions: [] };
  }
  try {
    const forecast = await loadWeather(latitude, longitude, plan.days, new Date(now).toISOString().slice(0, 10));
    const sessions = readForecast(forecast.payload, plan.eligible);
    return sessions.length ? { status: "available", sessions, partial: sessions.length < plan.starts, checkedAt: forecast.checkedAt }
      : { status: "unavailable", sessions: [] };
  } catch {
    return { status: "unavailable", sessions: [] };
  }
}

export async function loadRacePreviewData(catalog: SeasonCatalog, season: SeasonView, race: Race, now: number) {
  const completed = catalog.seasons.filter(view => view.source === "f1" && Number(view.id) <= Number(season.id))
    .sort((a, b) => Number(b.id) - Number(a.id))
    .flatMap(view => completedRounds(view.races).map(event => ({ season: view, race: event })));
  const recent = completed.slice(0, 3);
  const previous = completed.find(({ race: event }) => race.circuitId ? event.circuitId === race.circuitId
    : race.circuit && event.circuit === race.circuit);
  const readPodium = async ({ season, race }: typeof recent[number]) => {
    const rows = await resultsForSession(season, race, "race").catch(() => []);
    return {
      name: race.name, season: season.id, href: `/calendar/${season.id}/${race.id}?section=results`,
      places: rows.flatMap(row => row.position !== null && row.position >= 1 && row.position <= 3 && /^\d+$/.test(row.classification)
        ? [{ position: row.position, driver: row.driver, team: row.team }] : []),
    };
  };
  const sameAsRecent = recent.findIndex(entry => entry.race.id === previous?.race.id);
  const [recentResults, otherHistory, forecast] = await Promise.all([
    Promise.all(recent.map(readPodium)),
    previous && sameAsRecent < 0 ? readPodium(previous) : null,
    forecastForRace(race, now),
  ]);
  const lastHere = sameAsRecent >= 0 ? recentResults[sameAsRecent] : otherHistory;
  const sample = recentResults.filter(result => result.places.length > 0);
  const tally = (kind: "driver" | "team") => {
    const totals = new Map<string, number>();
    for (const result of sample) {
      for (const place of result.places) {
        const name = place[kind];
        if (name) totals.set(name, (totals.get(name) ?? 0) + 1);
      }
    }
    return [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3);
  };
  const sourceSeason = catalog.seasons.find(view => view.id === season.id && view.drivers.length) ??
    completed[0]?.season;
  const standing = <T extends { name: string; position?: number | null; points?: number | null }>(items: T[]) => items
    .filter(item => item.position != null && item.points != null).sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity))
    .slice(0, 3).map(({ name, position, points }) => ({ name, position, points }));
  const details = race.circuitId && Object.hasOwn(circuitNotes, race.circuitId) ? circuitNotes[race.circuitId] : null;
  return {
    circuit: { name: race.circuit, length: race.circuitLengthKm ?? null, detail: details?.detail ?? null, source: details?.source ?? null },
    angle: details?.angle ?? null,
    sprint: Boolean(race.sessions?.some(session => session.kind === "sprint" && !session.cancelled)),
    standings: sourceSeason ? {
      season: sourceSeason.id, drivers: standing(sourceSeason.drivers), constructors: standing(sourceSeason.teams),
    } : null,
    form: { races: sample.map(({ name, href, season }) => ({ name, href, season })), drivers: tally("driver"), constructors: tally("team") },
    history: lastHere?.places.length ? lastHere : null,
    forecast,
  };
}

export type RacePreviewData = Awaited<ReturnType<typeof loadRacePreviewData>>;
