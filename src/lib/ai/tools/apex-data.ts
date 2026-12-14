import "server-only";

import { constructorProfileHref, driverProfileHref } from "@/data/seasons";
import { completedRounds } from "@/data/standings";
import { loadSeasonCatalog } from "@/lib/seasons/catalog";
import { loadChampionship } from "@/lib/seasons/championship";
import { loadConstructorProfile } from "@/lib/seasons/constructor-profile";
import { loadDriverProfile } from "@/lib/seasons/driver-profile";
import { loadHistoricalRaceObservations, loadRaceStrategy } from "@/lib/seasons/race-strategy";
import { loadRaceTimeline } from "@/lib/seasons/race-timeline";
import { loadWeekendData } from "@/lib/seasons/weekend-data";
import { lapRows, matchEntry, scheduleRows, stintRows, stopRows, timelineRows } from "./analytics";
import type { ToolRepository, ToolRow } from "./registry";

// Keep this adapter out of the Gemini route until reuse permissions have been established.
export const apexToolRepository: ToolRepository = {
  synthetic: false,
  async read(name, args) {
    const catalog = await loadSeasonCatalog();
    const season = catalog?.seasons.find(option => option.id === String(args.season) && option.source === "f1");
    if (!season) return null;
    const round = args.round ?? completedRounds(season.races)[0]?.round;
    const race = name === "upcoming_race" ? season.races.find(option => option.status === "upcoming")
      : season.races.find(option => option.round === round);
    const raceHref = race ? `/calendar/${season.id}/${encodeURIComponent(race.id)}` : null;
    let dataset = "APEX calendar (Jolpica F1 and OpenF1)";
    let href = raceHref;
    let rows: ToolRow[] = [];

    switch (name) {
      case "strategy_analysis":
        // The real-data strategy evidence adapter is pending reuse permission and position coverage.
        return null;
      case "race_info":
      case "upcoming_race":
        if (race) rows = scheduleRows(race, args.session);
        break;
      case "session_results": {
        if (!race || !args.session) break;
        const data = await loadWeekendData(season, race, "results", args.session);
        const driver = matchEntry(args.driver, data.results.map(row => ({ name: row.driver, id: row.id })));
        rows = data.results.filter(row => !args.driver || row.driver === driver)
          .map(row => ({ Driver: row.driver, Team: row.team, Position: row.position, Classification: row.classification,
            Status: row.status, Time: row.time, Points: row.points }));
        dataset = "APEX session results (Jolpica F1 or OpenF1)";
        href = `${raceHref}?section=results&session=${args.session}`;
        break;
      }
      case "championship_standings": {
        if (!race || race.status !== "completed" || !race.round || !args.kind) break;
        rows = (await loadChampionship(season.id, race.round, args.kind))
          .map(row => ({ Name: row.name, Position: row.position, Points: row.points, Wins: row.wins, Round: race.round }));
        dataset = "Jolpica F1 championship standings";
        href = `/standings?season=${season.id}&round=${race.round}&kind=${args.kind}`;
        break;
      }
      case "driver_stats":
      case "driver_comparison": {
        const first = season.drivers.find(driver => driver.name === matchEntry(args.driver, season.drivers));
        const second = season.drivers.find(driver => driver.name === matchEntry(args.opponent, season.drivers));
        if (!first || (name === "driver_comparison" && (!second || first.id === second.id))) break;
        const profiles = await Promise.all((second ? [first, second] : [first]).map(driver => loadDriverProfile(season, driver)));
        rows = profiles.map(profile => ({
          Driver: profile.name, Team: profile.team?.name ?? null, Position: profile.position,
          Points: profile.points, Wins: profile.wins, Podiums: profile.podiums, "First-place starts": profile.poles,
        }));
        dataset = "APEX driver profiles (Jolpica F1)";
        href = second ? "/grid" : driverProfileHref(season.id, first.id);
        break;
      }
      case "constructor_stats": {
        const constructor = season.teams.find(team => team.name === matchEntry(args.constructor, season.teams));
        if (!constructor) break;
        const profile = await loadConstructorProfile(season, constructor.id);
        if (profile) rows = [{ Constructor: profile.team.name, Position: profile.position ?? null,
          Points: profile.points ?? null, Wins: profile.wins, Podiums: profile.podiums, "First-place starts": profile.poles }];
        dataset = "APEX constructor profiles (Jolpica F1)";
        href = constructorProfileHref(season.id, constructor.id);
        break;
      }
      case "tyre_strategy":
      case "pit_stops": {
        if (!race) break;
        const strategy = await loadRaceStrategy(season, race);
        if (strategy) rows = name === "tyre_strategy" ? stintRows(strategy, args.driver) : stopRows(strategy, args);
        dataset = "OpenF1 race strategy";
        href = `${raceHref}?section=strategy`;
        break;
      }
      case "lap_time_analysis": {
        if (!race) break;
        const observations = await loadHistoricalRaceObservations(season, race);
        if (observations) rows = lapRows(observations.samples.laps ?? [],
          observations.drivers.map(driver => ({ number: driver.number, name: driver.driver })), args);
        dataset = "OpenF1 recorded laps";
        href = `${raceHref}?section=strategy`;
        break;
      }
      case "race_weather":
        if (race) rows = (await loadWeekendData(season, race, "overview", "race")).weather
          .filter(row => !args.session || row.kind === args.session)
          .map(row => ({ Session: row.kind, "Mean air (°C)": row.air, "Mean track (°C)": row.track, "Rain observed": row.rain }));
        dataset = "OpenF1 session weather";
        break;
      case "race_timeline":
        if (race) rows = timelineRows(await loadRaceTimeline(season, race));
        dataset = "OpenF1 race timeline";
        href = `${raceHref}?section=timeline`;
        break;
    }
    return { title: name.replaceAll("_", " "), rows, source: { dataset, href, dataAsOf: season.updatedAt ?? null } };
  },
};
