import { circuitMedia, resolveCircuitId, driverNumberMedia, teamMedia } from "../../data/motorsport-media.ts";
import type { Driver, Race, SeasonView, Team } from "../../data/seasons.ts";
import type { ConstructorStanding, DriverStanding, RaceResult } from "../f1/jolpica.ts";
import { circuitLengthKm } from "../../data/circuit-lengths.ts";
import type { resolveCalendar } from "./resolve.ts";

const dateLabel = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });
function formatDates(start: number, end: string) {
  const first = dateLabel.format(new Date(start));
  const last = dateLabel.format(new Date(end));
  const [firstDay, firstMonth] = first.split(" ");
  const [lastDay, lastMonth] = last.split(" ");
  if (first === last) return { days: lastDay, month: lastMonth };
  if (firstMonth === lastMonth) return { days: `${firstDay}–${lastDay}`, month: lastMonth };
  return { days: `${firstDay} ${firstMonth}`, month: `– ${lastDay} ${lastMonth}` };
}

export function presentCalendar(
  calendar: { year: number; races: ReturnType<typeof resolveCalendar> }, phase: SeasonView["phase"],
): SeasonView {
  const races = calendar.races.map(({ race, status, startsAt, endsAt }): Race => ({
    id: race.round === null ? `meeting-${race.meetingKey}` : `${race.season}-${race.round}`,
    name: race.name,
    circuit: race.circuit.name,
    circuitId: resolveCircuitId(race.circuit.circuitId, race.circuitKey),
    coordinates: race.circuit.latitude !== null && race.circuit.longitude !== null
      ? { latitude: race.circuit.latitude, longitude: race.circuit.longitude } : undefined,
    circuitLengthKm: circuitLengthKm(resolveCircuitId(race.circuit.circuitId, race.circuitKey), race.season),
    location: [race.circuit.locality, race.circuit.country].filter(Boolean).join(", "),
    round: race.round,
    country: race.circuit.country,
    meetingKey: race.meetingKey,
    ...formatDates(Math.min(startsAt, Date.parse(race.date)), race.date),
    status,
    endsAt,
    sessions: [
      ...race.sessions,
      ...(race.source === "jolpica" ? [{ ...race, kind: "race" }] : []),
      ...(race.meetingStartsAt && !race.sessions.some(session => session.startsAt &&
        Date.parse(session.startsAt) <= Date.parse(race.meetingStartsAt ?? "")) ?
        [{ kind: "weekend", startsAt: race.meetingStartsAt }] : []),
    ].map(event => ({ kind: event.kind, startsAt: event.startsAt, date: "date" in event ? event.date : undefined })),
    ...circuitMedia(race.circuit.circuitId, race.circuitKey),
  }));
  return {
    id: String(calendar.year),
    label: phase === "upcoming" ? `${calendar.year} · Calendar` : String(calendar.year),
    source: "f1",
    phase,
    races,
    drivers: [],
    teams: [],
  };
}

export function addChampionship(
  view: SeasonView, drivers: DriverStanding[], constructors: ConstructorStanding[], results: RaceResult[],
) {
  const teams = new Map<string, Team>();
  for (const row of constructors) {
    const { constructorId, name } = row.constructor;
    if (constructorId) teams.set(constructorId, { id: constructorId, name, points: row.points, position: row.position, ...teamMedia(view.id, constructorId) });
  }

  const classified = new Map(results.map(row => [row.driver.driverId, row]));
  const standings = new Map(drivers.map(row => [row.driver.driverId, row]));
  const roster = new Map(results.map(row => [row.driver.driverId, row.driver]));
  for (const row of drivers) roster.set(row.driver.driverId, row.driver);

  const grid = Array.from(roster.values(), (driver): Driver => {
    const standing = standings.get(driver.driverId);
    const result = classified.get(driver.driverId);
    const team = result?.constructor ?? (standing?.constructors.length === 1 ? standing.constructors[0] : null);
    const teamId = team?.constructorId;
    const number = result?.carNumber ?? null;
    if (teamId && !teams.has(teamId)) teams.set(teamId, { id: teamId, name: team.name, ...teamMedia(view.id, teamId) });
    const driverTeam = teamId ? teams.get(teamId) ?? null : null;
    return {
      id: driver.driverId,
      name: `${driver.givenName} ${driver.familyName}`,
      nationality: driver.nationality,
      number,
      numberArtwork: driverNumberMedia(view.id, driver.driverId, number, driverTeam?.color),
      team: driverTeam,
      points: standing?.points ?? null,
      position: standing?.position ?? null,
    };
  });
  return { ...view, drivers: grid, teams: Array.from(teams.values()) };
}
