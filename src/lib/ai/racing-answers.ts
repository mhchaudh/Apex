import "server-only";

import { constructorProfileHref, driverProfileHref, type Race, type SeasonView } from "@/data/seasons";
import { getRoundResults, loadSeasonCatalog } from "@/lib/seasons/catalog";
import { loadChampionship } from "@/lib/seasons/championship";
import { loadRaceTimeline } from "@/lib/seasons/race-timeline";
import { loadHistoricalRaceObservations, loadRaceStrategy } from "@/lib/seasons/race-strategy";
import { loadConstructorProfile } from "@/lib/seasons/constructor-profile";
import { loadDriverProfile } from "@/lib/seasons/driver-profile";
import { loadImportedResults, loadRaceWeather, resultsForSession } from "@/lib/seasons/weekend-data";
import { completedRounds } from "@/data/standings";
import { describeGapChange } from "./championship-gap";
import { paceLabel } from "@/lib/strategy/stints";
import { contextIntent, matchDriverNames, resolveAiContext, type AiContext, type ContextIntent } from "./context";

import { asksForGridGains, asksForPodium, bestGridGains } from "./racing-question";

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

export async function racingAnswer(prompt: string, options: { page?: AiContext; prior?: AiContext; selected?: string }) {
  const intent = contextIntent(prompt, options.page, options.prior);
  if (!intent) return null;
  const catalog = await loadSeasonCatalog();
  if (!catalog) return { text: "APEX’s race data is temporarily unavailable. Try again shortly." };
  const resolved = resolveAiContext(catalog, prompt, intent, options);
  if ("message" in resolved) return { text: resolved.message, context: resolved.context };

  const { season, race, context, question } = resolved;
  const text = await answerResolved(season, race, context, question, intent);
  return { text, context };
}

async function answerResolved(season: SeasonView, race: Race | undefined, context: AiContext, question: string, intent: ContextIntent): Promise<string> {
  if (intent === "season") {
    return `**${season.id} Formula 1 season**\n\n${season.phase === "upcoming" ? "The calendar is announced." : season.phase === "offseason" ? "The season is in its offseason." : "The season is active."}`;
  }
  const driver = season.drivers.find(item => item.id === context.driver);
  const team = season.teams.find(item => item.id === context.constructorId);
  if (intent === "profile") {
    if (driver) {
      const profile = await loadDriverProfile(season, driver);
      return `**${profile.name} · ${season.id}**\n\n${profile.points ?? "—"} points · ${profile.wins ?? "—"} wins · ${profile.podiums ?? "—"} podiums\n\n[Open driver profile](${driverProfileHref(season.id, driver.id)}) · [Jolpica F1](${sources["Jolpica F1"]})`;
    }
    const profile = team ? await loadConstructorProfile(season, team.id) : null;
    if (team && profile) {
      return `**${team.name} · ${season.id}**\n\n${profile.points ?? "—"} points · ${profile.wins ?? "—"} wins · ${profile.podiums ?? "—"} podiums\n\n[Open constructor profile](${constructorProfileHref(season.id, team.id)}) · [Jolpica F1](${sources["Jolpica F1"]})`;
    }
    return `APEX has no matching driver or constructor profile for ${season.id}.`;
  }
  if (!race) return "Which Grand Prix should I look up?";
  if (intent === "schedule") {
    const sessions = race.sessions?.filter(item => item.kind !== "weekend" && !item.cancelled && (!context.session || context.session === item.kind)) ?? [];
    const schedule = sessions.filter(item => item.startsAt).slice(0, 8)
      .map(item => `- ${item.kind.replace(/([a-z])([A-Z0-9])/g, "$1 $2")} · ${item.startsAt}`).join("\n");
    const path = `/calendar/${season.id}/${encodeURIComponent(race.id)}`;
    const status = race.status === "in-progress"
      ? "The weekend is underway. APEX has no live timing. Session results become available through daily historical synchronization after the provider publishes them."
      : race.status === "upcoming" ? "This weekend is upcoming." : race.status === "cancelled" ? "This weekend was cancelled."
        : race.status === "completed" ? "This weekend is complete." : "The weekend has passed. Results may still be awaiting daily historical synchronization.";
    return `**${raceName(season, race)}** · ${race.days} ${race.month}\n\n${status}\n\n${schedule ? `Published session starts (UTC)\n\n${schedule}\n\n` : ""}[Open race weekend](${path})`;
  }
  if (race.status === "in-progress") return `The ${raceName(season, race)} is underway. APEX has no live timing. Session results become available through daily historical synchronization after the provider publishes them.`;
  if (race.status === "results-unavailable") return `Results for the ${raceName(season, race)} are unavailable. They can appear through daily historical synchronization after the provider publishes them.`;
  if (race.status !== "completed" || race.round === null) return `APEX has no completed race data for the ${raceName(season, race)}.`;

  if (intent === "race-detail") {
    return `I’m using the **${raceName(season, race)}** for this follow-up. APEX has no verified answer for that detail. I can look up recorded results, pit stops, weather, tyre stints, lap times or timeline events for this weekend.`;
  }

  if (intent === "weather") {
    const kind = context.session ?? "race";
    const conditions = (await loadRaceWeather(Number(season.id), race.round)).find(row => row.kind === kind);
    const readings = conditions ? [
      conditions.air === null ? null : `Mean air temperature **${conditions.air} °C**`,
      conditions.track === null ? null : `Mean track temperature **${conditions.track} °C**`,
      conditions.rain === null ? null : conditions.rain ? "Rain was recorded" : "No rain was recorded in the available samples",
    ].filter(Boolean) : [];
    return cite(readings.length
      ? `**Recorded weather · ${raceName(season, race)} · ${kind}**\n\n${readings.join(" · ")}.`
      : `APEX has no recorded weather for the ${kind} session at the ${raceName(season, race)}.`, season, race, "overview", "OpenF1");
  }

  if (intent === "timeline") {
    const events = await loadRaceTimeline(season, race);
    const lap = /\bon lap (\d{1,3})\b/.exec(question)?.[1];
    const requestedKind = /\bvirtual safety car\b/.test(question) ? "virtual-safety-car"
      : /\bsafety car\b/.test(question) ? "safety-car"
        : /\bred flags?\b/.test(question) ? "red-flag"
          : /\bpenalt(?:y|ies)\b/.test(question) ? "penalty" : undefined;
    const keyEvents = events.filter(event => event.category !== "race" &&
      (!requestedKind || event.kind === requestedKind) && (!lap || event.lap === Number(lap)));
    if (!keyEvents.length) {
      return cite(`APEX has no matching events in the timeline for the ${raceName(season, race)}.`, season, race, "timeline", "OpenF1");
    }
    const lines = keyEvents.slice(0, 12).map(event => {
      const when = event.lap === null ? `${new Date(event.timestamp).toISOString().slice(11, 19)} UTC` : `Lap ${event.lap}`;
      const decision = event.kind === "penalty" ? event.messages?.[0]?.slice(0, 180) : undefined;
      const detail = decision?.replace(/[\r\n]+/g, " ").replace(/[\\`*_{}\[\]<>]/g, "\\$&");
      return `- **${when}** · ${event.title}${detail ? ` · ${detail}` : ""}`;
    });
    return cite(`**Recorded turning points · ${raceName(season, race)}**\n\n${lines.join("\n")}${keyEvents.length > lines.length ? "\n\nThe full timeline includes more events." : ""}`, season, race, "timeline", "OpenF1");
  }

  if (intent === "standings") {
    const round = race.round;
    const previous = completedRounds(season.races).find(item => item.round !== null && item.round < round);
    const requested = context.championship ?? (team ? "constructors" : "drivers");
    const kinds = requested === "both" ? ["drivers", "constructors"] as const : [requested];
    const sections = await Promise.all(kinds.map(async kind => {
      const [rows, before] = await Promise.all([
        loadChampionship(season.id, round, kind).catch(() => []),
        context.championshipChange && previous?.round
          ? loadChampionship(season.id, previous.round, kind).catch(() => []) : Promise.resolve([]),
      ]);
      const label = kind === "drivers" ? "Drivers’ championship" : "Constructors’ championship";
      const link = `[Open ${kind} standings in APEX](/standings?season=${season.id}&round=${round}&kind=${kind})`;
      if (context.championshipChange) {
        const detail = describeGapChange(rows, before, previous?.name);
        return `**${label}**\n\n${detail}\n\n${link}`;
      }
      const id = kind === "drivers" ? context.driver : context.constructorId;
      const shown = id && requested !== "both" ? rows.filter(row => row.id === id) : rows.slice(0, 3);
      const detail = shown.map(row => `- **${row.name}** · ${row.position === null ? "Unclassified" : `P${row.position}`} · ${row.points} pts`).join("\n");
      return `**${label}**\n\n${detail || "No matching published standings."}\n\n${link}`;
    }));
    return `**${raceName(season, race)}**\n\n${sections.join("\n\n")}\n\n[Jolpica F1](${sources["Jolpica F1"]})`;
  }

  if (intent === "strategy") {
    const rows = await resultsForSession(season, race, "race");
    const named = rows.find(row => row.id === context.driver);
    const place = /\b(?:runner up|second place|finished second)\b/.test(question) ? 2
      : /\b(?:race winner|the winner)\b/.test(question) ? 1 : null;
    const subject = place ? rows.find(row => row.position === place && /^\d+$/.test(row.classification)) : named;
    const winner = rows.find(row => row.position === 1 && /^\d+$/.test(row.classification));
    if (!subject) {
      const teamStops = team ? (await loadRaceStrategy(season, race))?.pitStops?.filter(stop => rows.some(row =>
        row.teamId === team.id && row.number === stop.driverNumber)).slice(0, 6) : undefined;
      if (teamStops?.length) {
        return cite(`For the **${raceName(season, race)}**, ${teamStops.map(stop => `${stop.driver} stopped on lap ${stop.lap}`).join(", ")}. Those stops establish the timing. Team reasoning and the outcome of alternative stops remain unverified.`, season, race, "strategy", "OpenF1");
      }
      return `For the **${raceName(season, race)}**, which driver or team’s strategy should I look up?`;
    }
    context.driver = subject.id;
    const analysis = await loadRaceStrategy(season, race);
    const stops = analysis?.pitStops?.filter(stop => stop.driverNumber === subject.number) ?? [];
    const rivals = winner && winner.number !== subject.number
      ? analysis?.pitStops?.filter(stop => stop.driverNumber === winner.number) ?? [] : [];
    const stopLine = (name: string, items: typeof stops) => items.length
      ? `**${name}** stopped on ${items.length === 1 ? "lap" : "laps"} ${items.map(stop => stop.lap).join(", ")}.`
      : `APEX has no recorded pit stops for **${name}**.`;
    const delta = stops.find(stop => stop.before.seconds != null && stop.after.seconds != null);
    const pace = delta?.before.seconds != null && delta.after.seconds != null
      ? ` Around the stop on lap ${delta.lap}, their recorded clean-lap averages were ${paceLabel(delta.before.seconds)} before and ${paceLabel(delta.after.seconds)} after.` : "";
    const hypothetical = /\b(?:would|could|what if)\b/.test(question);
    const conclusion = hypothetical
      ? "An earlier stop could help if the fresh-tyre out-lap was fast enough and they rejoined in clear air. The alternative out-lap, traffic and rival response are unknown, so the recorded data cannot establish that it would have changed the winner."
      : "The timing and pace show what happened. The team’s reason for choosing that strategy would require a documented explanation.";
    return cite(`**${raceName(season, race)}**\n\n${hypothetical ? `It’s uncertain whether a different stop would have changed ${subject.driver}’s result.\n\n` : ""}${stopLine(subject.driver, stops)}${winner && rivals.length ? ` ${stopLine(winner.driver, rivals)}` : ""}${pace}\n\n${conclusion}`, season, race, "strategy", "OpenF1");
  }

  if (intent === "results") {
    if (context.session && context.session !== "race") {
      const kind = context.session === "sprintQualifying" && race.sessions?.some(item => item.kind === "sprintShootout")
        ? "sprintShootout" : context.session;
      const rows = await resultsForSession(season, race, kind);
      const selected = rows.filter(row => (!context.driver || row.id === context.driver) && (!context.constructorId || row.teamId === context.constructorId));
      const place = /\b(?:won|winner|finished first)\b/.test(question) ? 1
        : /\bfinished second\b/.test(question) ? 2 : /\bfinished third\b/.test(question) ? 3 : null;
      const shown = context.driver || !place ? selected.slice(0, 3)
        : selected.filter(row => row.position === place && /^\d+$/.test(row.classification));
      if (!shown.length) return `APEX has no matching ${kind} classification for the ${raceName(season, race)}.`;
      const detail = shown.map(row => `- **${row.driver}** · ${row.position == null ? "Unclassified" : `P${row.position}`}`).join("\n");
      return `**${raceName(season, race)} · ${kind}**\n\n${detail}\n\n[Open session results](/calendar/${season.id}/${encodeURIComponent(race.id)}?section=results&session=${kind})`;
    }
    const imported = process.env.DATABASE_URL
      ? await loadImportedResults(Number(season.id), race.round, "race").catch(() => []) : [];
    const results = imported.length
      ? imported.map(({ id, driver, team, constructorId, position, grid, classification, status }) => ({ id, name: driver, team, constructorId, position, grid, classification, status }))
      : (await getRoundResults(Number(season.id), race.round))
        .filter(row => row.season === Number(season.id) && row.round === race.round)
        .map(({ driver, constructor, position, gridPosition, classification, status }) => ({
          id: driver.driverId, name: `${driver.givenName} ${driver.familyName}`, team: constructor?.name ?? null, constructorId: constructor?.constructorId ?? null, position, grid: gridPosition, classification, status: status ?? null,
        }));
    const matches = matchDriverNames(question, results);
    if (matches.length > 1 && !context.driver) return `Which driver did you mean? ${matches.map(row => row.name).join(" or ")}?`;
    const requested = context.driver ? results.find(row => row.id === context.driver) : matches[0];
    if (context.driver && !requested) return `That driver has no published classification for the ${raceName(season, race)}.`;
    const podium = results.filter(row => row.position !== null && row.position >= 1 && row.position <= 3 && /^\d+$/.test(row.classification))
      .sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity));
    const place = /\b(?:won|winner|finished first)\b/.test(question) ? 1
      : /\bfinished second\b/.test(question) ? 2 : /\bfinished third\b/.test(question) ? 3 : null;
    const includePodium = asksForPodium(question);
    const includeGains = asksForGridGains(question);
    const shown = includePodium ? podium : requested ? [requested]
      : context.constructorId ? results.filter(row => row.constructorId === context.constructorId).slice(0, 4)
        : place ? podium.filter(row => row.position === place) : includeGains ? [] : podium;
    const description = shown.map(row => `- **${row.name}**${row.team ? ` (${row.team})` : ""} · ${row.position !== null && /^\d+$/.test(row.classification) ? `P${row.position}` : row.status ?? row.classification}`).join("\n");
    const gains = includeGains ? bestGridGains(results) : [];
    const gainSummary = includeGains ? gains.length
      ? `**Most places gained from the published grid**\n\n${gains.map(({ row, grid, position, gained }) => `- **${row.name}** · +${gained} (P${grid} → P${position})`).join("\n")}`
      : "APEX found no positive gains among classified finishers with published grid positions." : "";
    const classification = description
      ? `${includePodium ? "**Podium**\n\n" : ""}${description}`
      : includePodium || place ? "APEX has no matching published classification." : "";
    if (!includePodium && place === 1 && shown.length === 1 && !context.constructorId) context.driver = shown[0].id;
    const sections = [classification, gainSummary].filter(Boolean);
    if (!sections.length) return `APEX has no matching race classification for the ${raceName(season, race)}.`;
    return cite(`**${raceName(season, race)}**\n\n${sections.join("\n\n")}`, season, race, "results", "Jolpica F1");
  }

  const observations = await loadHistoricalRaceObservations(season, race);
  if (!observations) return `APEX has no OpenF1 race data for the ${raceName(season, race)}.`;
  const names = new Map(observations.drivers.map(driver => [driver.number, driver.driver]));
  const roster = [...names].map(([number, name]) => ({ number, name }));
  const classifiedDriver = context.driver ? observations.classification.find(row => row.id === context.driver) : undefined;
  const seasonDriver = classifiedDriver?.driver ?? driver?.name;
  const matching = matchDriverNames(question, roster);
  if (matching.length > 1 && !context.driver) return `Which driver did you mean? ${matching.map(row => row.name).join(" or ")}?`;
  const requested = context.driver ? roster.find(row => row.number === classifiedDriver?.number || row.name.toLowerCase() === seasonDriver?.toLowerCase()) : matching[0];
  if (context.driver && !requested) return `That driver has no matching OpenF1 entry for the ${raceName(season, race)}.`;
  const teamDrivers = team ? new Set(observations.classification.filter(row => row.teamId === team.id).map(row => row.number)) : null;
  const matchesDriver = (number: number) => requested ? number === requested.number : !teamDrivers || teamDrivers.has(number);
  const lapNumber = /\blap (\d{1,3})\b/.exec(question)?.[1];

  if (intent === "tyres") {
    const rows = observations.samples.stints.filter(stint => matchesDriver(stint.driverNumber) &&
      (!lapNumber || stint.firstLap !== null && stint.lastLap !== null &&
        Number(lapNumber) >= stint.firstLap && Number(lapNumber) <= stint.lastLap))
      .sort((a, b) => a.driverNumber - b.driverNumber || (a.firstLap ?? Infinity) - (b.firstLap ?? Infinity));
    if (!rows.length) return cite(`APEX has no matching recorded tyre stints for the ${raceName(season, race)}.`, season, race, "strategy", "OpenF1");
    const lines = rows.slice(0, 12).map(stint =>
      `- **${names.get(stint.driverNumber) ?? `Car #${stint.driverNumber}`}** · ${stint.compound ?? "Unknown compound"}${stint.firstLap !== null && stint.lastLap !== null ? ` · Laps ${stint.firstLap}–${stint.lastLap}` : ""}`);
    return cite(`**Recorded tyre stints · ${raceName(season, race)}**\n\n${lines.join("\n")}${rows.length > lines.length ? "\n\nThe Strategy page includes more stints." : ""}`, season, race, "strategy", "OpenF1");
  }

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
