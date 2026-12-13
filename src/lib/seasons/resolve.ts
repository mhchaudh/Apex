import type { RaceStatus } from "../../data/seasons.ts";
import type { Race } from "../f1/jolpica.ts";

export type MeetingSchedule = {
  name: string;
  key: number;
  circuitKey?: number | null;
  circuit: string | null;
  locality: string | null;
  country: string | null;
  startsAt: string | null;
  endsAt: string | null;
  cancelled: boolean | null;
};

export type SeasonSchedule = {
  year: number;
  races: Race[];
  completedRounds: ReadonlySet<number>;
  meetings: MeetingSchedule[];
};

const dayMs = 86_400_000;
const refreshInterval = 10 * 60_000;
const startOfDay = (day: string) => Date.parse(`${day}T00:00:00Z`);

function isGrandPrix(meeting: MeetingSchedule) {
  return /grand\s+prix/i.test(meeting.name);
}

function meetingName(name: string) {
  return name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

type CalendarRace = Omit<Race, "round" | "source"> & {
  source: "jolpica" | "openf1";
  round: number | null;
  meetingKey?: number;
  circuitKey?: number | null;
  meetingStartsAt?: string | null;
};

export function resolveCalendar(season: SeasonSchedule, now: number) {
  const included = new Set<number>();
  const dated = season.races.map((race: CalendarRace): { race: CalendarRace; startsAt: number; endsAt: number; status: RaceStatus } => {
    const calendarStarts = [race, ...race.sessions].map(
      event => event.startsAt ? Date.parse(event.startsAt) : startOfDay(event.date),
    );
    const candidates = season.meetings.filter(meeting =>
      meetingName(meeting.name) === meetingName(race.name));
    const datedMatches = candidates.length ? candidates : season.meetings.filter(meeting =>
      meeting.startsAt && meeting.endsAt && race.date >= meeting.startsAt.slice(0, 10) &&
      race.date <= meeting.endsAt.slice(0, 10) && meeting.circuit &&
      [race.circuit.name, race.circuit.locality].some(place => place && meetingName(place) === meetingName(meeting.circuit ?? "")));
    const meeting = datedMatches.length === 1 ? datedMatches[0] : undefined;
    if (meeting) included.add(meeting.key);
    const startsAt = meeting?.startsAt ? Date.parse(meeting.startsAt) : Math.min(...calendarStarts);
    const endsAt = meeting?.endsAt ? Date.parse(meeting.endsAt) : startOfDay(race.date) + dayMs;
    let status: RaceStatus;
    if (race.round !== null && season.completedRounds.has(race.round)) status = "completed";
    else if (meeting?.cancelled) status = "cancelled";
    else if (startsAt > now) status = "upcoming";
    else if (endsAt > now) status = "in-progress";
    else status = "results-unavailable";
    return { race: { ...race, circuitKey: meeting?.circuitKey, meetingKey: meeting?.key, meetingStartsAt: meeting?.startsAt }, startsAt, endsAt, status };
  });

  // OpenF1 publishes some calendars or cancellations before they appear in Jolpica.
  // Meeting keys identify these rows without guessing a championship round.
  for (const meeting of season.meetings) {
    if (included.has(meeting.key) || !isGrandPrix(meeting) ||
        !meeting.startsAt || (!meeting.cancelled && season.races.length)) continue;
    const startsAt = Date.parse(meeting.startsAt);
    const date = (meeting.endsAt ?? meeting.startsAt).slice(0, 10);
    const endsAt = meeting.endsAt ? Date.parse(meeting.endsAt) : startOfDay(date) + dayMs;
    const status = meeting.cancelled ? "cancelled" :
      startsAt > now ? "upcoming" : endsAt > now ? "in-progress" : "results-unavailable";
    const race: CalendarRace = {
      source: "openf1", season: season.year, round: null, meetingKey: meeting.key, name: meeting.name, date,
      startsAt: meeting.startsAt, sessions: [], circuitKey: meeting.circuitKey, meetingStartsAt: meeting.startsAt,
      circuit: {
        circuitId: "", name: meeting.circuit ?? "", locality: meeting.locality,
        country: meeting.country, latitude: null, longitude: null,
      },
    };
    dated.push({ race, startsAt, endsAt, status });
  }

  return dated.sort((left, right) => left.startsAt - right.startsAt || (left.race.round ?? 0) - (right.race.round ?? 0));
}

export function resolveSeasons(schedules: SeasonSchedule[], now: number) {
  const calendars = schedules.map(schedule => ({
    year: schedule.year,
    races: resolveCalendar(schedule, now),
    meetings: schedule.meetings.filter(isGrandPrix),
  })).filter(calendar => calendar.races.length);

  const started = calendars.filter(calendar => calendar.races.some(
    ({ status }) => status !== "upcoming" && status !== "cancelled",
  ) || calendar.meetings.some(({ cancelled, startsAt }) => !cancelled && startsAt && Date.parse(startsAt) <= now))
    .sort((left, right) => right.year - left.year);
  const [primary, previous] = started;
  if (!primary) return null;

  const unfinishedMeeting = primary.meetings.some(({ cancelled, startsAt, endsAt }) =>
    !cancelled && ((startsAt && Date.parse(startsAt) > now) || (endsAt && Date.parse(endsAt) > now)),
  );
  const offseason = !unfinishedMeeting &&
    primary.races.every(({ status }) => status !== "upcoming" && status !== "in-progress");
  const next = calendars.find(calendar => calendar.year === primary.year + 1 &&
    calendar.races.some(({ status }) => status === "upcoming"));
  const boundaries = [primary, next].flatMap(calendar => calendar?.races.flatMap(({ status, startsAt, endsAt }) => {
    if (status === "upcoming") return [startsAt];
    return status === "in-progress" ? [endsAt] : [];
  }) ?? []).filter(boundary => boundary > now);

  return {
    primary,
    previous,
    offseason,
    upcoming: offseason ? next : undefined,
    refreshAt: Math.min(now + refreshInterval, ...boundaries),
  };
}
