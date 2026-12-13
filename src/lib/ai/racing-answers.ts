import "server-only";

import type { Race, SeasonView } from "@/data/seasons";
import { completedRounds } from "@/data/standings";
import { getRoundResults, loadSeasonCatalog } from "@/lib/seasons/catalog";
import { loadChampionship } from "@/lib/seasons/championship";
import { loadHistoricalRaceObservations } from "@/lib/seasons/race-strategy";
import { loadImportedResults } from "@/lib/seasons/weekend-data";
import { paceLabel } from "@/lib/strategy/stints";
import { containsName, normalizeQuestion, raceMatches, racingIntent } from "./racing-question";

function namedDriver<T extends { name: string }>(question: string, drivers: T[]) {
  const full = drivers.find(driver => containsName(question, driver.name));
  if (full) return full;
  const surnames = drivers.filter(driver => containsName(question, driver.name.split(" ").at(-1) ?? ""));
  return surnames.length === 1 ? surnames[0] : undefined;
}

const sources = {
  "Jolpica F1": "https://github.com/jolpica/jolpica-f1/blob/main/TERMS.md",
  OpenF1: "https://openf1.org/docs/",
};

function cite(text: string, season: SeasonView, race: Race, section: string, provider: "Jolpica F1" | "OpenF1") {
  return `${text}\n\n[Open ${race.name} in APEX](/calendar/${season.id}/${encodeURIComponent(race.id)}?section=${section}) · [${provider}](${sources[provider]})`;
}

function raceName(season: SeasonView, race: Race) {
  return `${season.id} ${race.name}`;
}

export async function racingAnswer(prompt: string, selectedSeason?: string) {
  const question = normalizeQuestion(prompt);
  const intent = racingIntent(question);
  if (!intent) return null;

  const catalog = await loadSeasonCatalog();
  if (!catalog) return "APEX’s race data is temporarily unavailable. Try again shortly.";

  const explicitYear = /\b(?:19|20)\d{2}\b/.exec(question)?.[0];
  const season = catalog.seasons.find(item => item.id === (explicitYear ?? selectedSeason))
    ?? (!explicitYear ? catalog.seasons.find(item => item.id === catalog.primaryId) : undefined);
  if (!season) return `APEX has data for ${catalog.seasons.map(item => item.id).join(", ")}. Try a question about one of those seasons.`;

  const races = completedRounds(season.races);
  const matches = raceMatches(question, season.races);
  if (matches.length > 1) return `Which Grand Prix did you mean? ${matches.map(race => race.name).join(", ")}.`;
  const latest = /\b(?:latest|last race|most recent|last grand prix)\b/.test(question);
  const explicitRace = /\b(?:at|in the|after|round|grand prix|gp)\b/.test(question);
  const useLatest = (!explicitRace && intent === "standings") || (latest && !/\b(?:at|round)\b/.test(question));
  const race = matches[0] ?? (useLatest ? races[0] : undefined);
  if (!race) return "Which Grand Prix should I look up? Give me the race name or round number and, if relevant, the season.";
  if (race.status !== "completed" || race.round === null) return `APEX has no completed race data for the ${raceName(season, race)}.`;

  if (intent === "standings") {
    const kind = /\b(?:constructors?|teams?|wcc)\b/.test(question) ? "constructors" : "drivers";
    const rows = await loadChampionship(season.id, race.round, kind);
    const requested = namedDriver(question, rows);
    const shown = requested ? [requested] : rows.slice(0, 3);
    if (!shown.length) return `APEX has no ${kind} standings after the ${raceName(season, race)}.`;
    const table = shown.map(row => `- **${row.name}** · ${row.position === null ? "Unclassified" : `P${row.position}`} · ${row.points} pts`).join("\n");
    return `**${kind === "drivers" ? "Driver" : "Constructor"} standings after the ${raceName(season, race)}**\n\n${table}\n\n[Open standings in APEX](/standings?season=${season.id}&round=${race.round}&kind=${kind}) · [Jolpica F1](${sources["Jolpica F1"]})`;
  }

  if (intent === "results") {
    const imported = process.env.DATABASE_URL
      ? await loadImportedResults(Number(season.id), race.round, "race").catch(() => []) : [];
    const results = imported.length
      ? imported.map(({ driver, team, position, classification, status }) => ({ name: driver, team, position, classification, status }))
      : (await getRoundResults(Number(season.id), race.round))
        .filter(row => row.season === Number(season.id) && row.round === race.round)
        .map(({ driver, constructor, position, classification, status }) => ({
          name: `${driver.givenName} ${driver.familyName}`, team: constructor?.name ?? null, position, classification, status: status ?? null,
        }));
    const requested = namedDriver(question, results);
    const podium = results.filter(row => row.position !== null && row.position >= 1 && row.position <= 3 && /^\d+$/.test(row.classification))
      .sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity));
    const place = /\b(?:won|winner|finished first)\b/.test(question) ? 1
      : /\bfinished second\b/.test(question) ? 2 : /\bfinished third\b/.test(question) ? 3 : null;
    const shown = requested ? [requested] : place ? podium.filter(row => row.position === place) : podium;
    if (!shown.length) return `APEX has no matching race classification for the ${raceName(season, race)}.`;
    const description = shown.map(row => `- **${row.name}**${row.team ? ` (${row.team})` : ""} · ${row.position !== null && /^\d+$/.test(row.classification) ? `P${row.position}` : row.status ?? row.classification}`).join("\n");
    return cite(`**${raceName(season, race)}**\n\n${description}`, season, race, "results", "Jolpica F1");
  }

  const observations = await loadHistoricalRaceObservations(season, race);
  if (!observations) return `APEX has no OpenF1 race data for the ${raceName(season, race)}.`;
  const names = new Map(observations.drivers.map(driver => [driver.number, driver.driver]));
  const requested = namedDriver(question, [...names].map(([number, name]) => ({ number, name })));
  const matchesDriver = (number: number) => !requested || number === requested.number;
  const lapNumber = /\blap (\d{1,3})\b/.exec(question)?.[1];

  if (intent === "laps") {
    const rows = (observations.samples.laps ?? []).flatMap(row => {
      const { durationSeconds } = row;
      return matchesDriver(row.driverNumber) && (!lapNumber || row.lapNumber === Number(lapNumber)) && durationSeconds !== null && durationSeconds > 0
        ? [{ ...row, durationSeconds }] : [];
    });
    const fastest = rows.sort((first, second) => first.durationSeconds - second.durationSeconds)[0];
    if (!fastest?.durationSeconds) return `APEX has no matching recorded lap time for the ${raceName(season, race)}.`;
    const driver = names.get(fastest.driverNumber) ?? `Car #${fastest.driverNumber}`;
    const label = lapNumber && requested ? "Recorded lap time" : "Quickest matching recorded lap";
    return cite(`**${label} · ${raceName(season, race)}**\n\n${driver} recorded **${paceLabel(fastest.durationSeconds)}** on lap ${fastest.lapNumber}.`, season, race, "strategy", "OpenF1");
  }

  const stops = (observations.samples.pits ?? []).filter(stop => matchesDriver(stop.driverNumber) &&
    (!lapNumber || stop.lapNumber === Number(lapNumber)));
  if (!stops.length) return `APEX has no matching recorded pit stops for the ${raceName(season, race)}.`;
  if (/\b(?:how many|number of|total)\b/.test(question)) {
    const who = requested ? ` for ${requested.name}` : "";
    return cite(`OpenF1 recorded **${stops.length}** pit stops${who} at the ${raceName(season, race)}.`, season, race, "strategy", "OpenF1");
  }
  const ranked = /\b(?:fastest|quickest|shortest)\b/.test(question);
  const lane = /\bpit lane\b/.test(question);
  const duration = (stop: typeof stops[number]) => lane ? stop.laneDurationSeconds : stop.stopDurationSeconds;
  const shown = ranked ? stops.filter(stop => (duration(stop) ?? 0) > 0)
    .sort((a, b) => (duration(a) ?? Infinity) - (duration(b) ?? Infinity)).slice(0, 3)
    : stops.sort((a, b) => a.lapNumber - b.lapNumber).slice(0, 8);
  const time = (seconds?: number | null) => seconds != null && seconds > 0 ? `${seconds.toFixed(3)} s` : "unavailable";
  if (!shown.length) return `OpenF1 recorded stops for the ${raceName(season, race)}, but the requested duration is unavailable.`;
  const details = shown.map(stop => `- **${names.get(stop.driverNumber) ?? `Car #${stop.driverNumber}`}** · Lap ${stop.lapNumber} · Stationary ${time(stop.stopDurationSeconds)} · Pit lane ${time(stop.laneDurationSeconds)}`).join("\n");
  return cite(`**${ranked ? "Fastest recorded" : "Recorded"} pit stops · ${raceName(season, race)}**\n\n${details}${shown.length < stops.length && !ranked ? `\n\nShowing ${shown.length} of ${stops.length} stops.` : ""}`, season, race, "strategy", "OpenF1");
}
