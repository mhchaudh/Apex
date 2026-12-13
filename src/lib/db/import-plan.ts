import type { Race, HistoricalSession } from "../f1/index.ts";

export type SeasonCalendar = { season: number; races: Race[] };
export type SessionKind = "race" | Race["sessions"][number]["kind"] | `openf1:${number}`;

export function sessionId(season: number, round: number, kind: SessionKind) {
  return `${season}:${round}:${kind}`;
}

export async function selectSeasons(
  provider: { getSeasons(): Promise<number[]>; getCalendar(year: number): Promise<Race[]> },
  now = new Date(),
) {
  const today = now.toISOString().slice(0, 10);
  const selected: SeasonCalendar[] = [];
  const years = Array.from(new Set(await provider.getSeasons())).sort((left, right) => right - left);
  for (const season of years) {
    if (season > now.getUTCFullYear()) continue;
    const races = await provider.getCalendar(season);
    if (races.some(race => [race, ...race.sessions].some(event =>
      event.startsAt === null ? event.date < today : Date.parse(event.startsAt) <= now.valueOf(),
    ))) {
      selected.push({ season, races: races.sort((left, right) => left.round - right.round) });
    }
    if (selected.length === 2) break;
  }
  if (selected.length !== 2) throw new Error("Jolpica did not return two seasons that have started");
  return selected;
}

const kinds = {
  "Practice 1": "practice1",
  "Practice 2": "practice2",
  "Practice 3": "practice3",
  Qualifying: "qualifying",
  Sprint: "sprint",
  "Sprint Shootout": "sprintShootout",
  "Sprint Qualifying": "sprintQualifying",
  Race: "race",
} as const;

function scheduledKind(race: Race, session: HistoricalSession): SessionKind {
  const kind = Object.hasOwn(kinds, session.name) ? kinds[session.name as keyof typeof kinds] : undefined;
  if (kind === "sprintQualifying" && race.sessions.some(session => session.kind === "sprintShootout")) {
    return "sprintShootout";
  }
  return kind ?? `openf1:${session.sessionKey}`;
}

export function matchHistoricalSessions(races: Race[], sessions: HistoricalSession[], racesByMeeting?: ReadonlyMap<number, Race>) {
  const occupied = new Set<string>();
  const meetings = new Map<number, HistoricalSession[]>();
  for (const session of sessions) {
    const meeting = meetings.get(session.meetingKey) ?? [];
    meeting.push(session);
    meetings.set(session.meetingKey, meeting);
  }

  // Use the historical Race session date as the anchor. Only match unique dates on both sides.
  return Array.from(meetings, ([meetingKey, meeting]) => {
    const known = racesByMeeting?.get(meetingKey);
    const raceSessions = meeting.filter(session => session.name === "Race");
    if (!known && raceSessions.length !== 1) return [];
    const anchor = raceSessions[0];
    const day = anchor?.startsAt.slice(0, 10);
    const candidates = races.filter(race => race.season === anchor.season && race.date === day);
    const sameDay = sessions.filter(session => session.name === "Race" && session.season === anchor?.season &&
      session.startsAt.slice(0, 10) === day);
    if (!known && (candidates.length !== 1 || sameDay.length !== 1)) return [];
    const race = known ?? candidates[0];

    return meeting.map(session => {
      const expectedKind = scheduledKind(race, session);
      const expectedId = sessionId(race.season, race.round, expectedKind);
      const kind = occupied.has(expectedId) ? `openf1:${session.sessionKey}` as const : expectedKind;
      const id = sessionId(race.season, race.round, kind);
      occupied.add(id);
      return { race, session, kind, id };
    });
  }).flat();
}
