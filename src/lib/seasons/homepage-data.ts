import "server-only";
import { unstable_cache } from "next/cache";
import { f1DataTag } from "./cache-tag";
import { and, asc, between, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type { SeasonView } from "../../data/seasons.ts";
import { withDatabase, sessions, sessionResults, seasonEntries, drivers, constructors, synchronizationHistory } from "../db/index.ts";

const load = unstable_cache(async (years: number[]) => withDatabase(async db => {
  const [schedule, results, updates] = await Promise.all([
    db.select({ season: sessions.season, round: sessions.round, kind: sessions.kind, date: sessions.date, startsAt: sessions.startsAt })
      .from(sessions).where(inArray(sessions.season, years)),
    db.select({ season: sessions.season, round: sessions.round, position: sessionResults.position,
      givenName: drivers.givenName, familyName: drivers.familyName, team: constructors.name })
      .from(sessionResults).innerJoin(sessions, eq(sessions.id, sessionResults.sessionId))
      .innerJoin(seasonEntries, eq(seasonEntries.id, sessionResults.entryId))
      .innerJoin(drivers, eq(drivers.id, seasonEntries.driverId))
      .leftJoin(constructors, eq(constructors.id, seasonEntries.constructorId))
      .where(and(inArray(sessions.season, years), eq(sessions.kind, "race"), between(sessionResults.position, 1, 3),
        sql`${sessionResults.classification} ~ '^[0-9]+$'`))
      .orderBy(desc(sessions.round), asc(sessionResults.position)),
    db.select({ season: synchronizationHistory.season, finishedAt: sql<string>`max(${synchronizationHistory.finishedAt})::text` })
      .from(synchronizationHistory).where(and(inArray(synchronizationHistory.season, years),
        eq(synchronizationHistory.status, "succeeded"), sql`${synchronizationHistory.taskKey} not like 'cron:%'`, isNotNull(synchronizationHistory.finishedAt)))
      .groupBy(synchronizationHistory.season),
  ]);
  return { schedule, results, updates };
}), ["homepage-imported-data-v1"], { tags: [f1DataTag], revalidate: 60 });

export async function enrichHomepage(views: SeasonView[]): Promise<SeasonView[]> {
  if (!process.env.DATABASE_URL || !views.length) return views;
  const data = await load(views.map(view => Number(view.id))).catch(() => null);
  if (!data) return views;

  return views.map(view => {
    const year = Number(view.id);
    const available = data.results.filter(row => row.season === year &&
      view.races.some(race => race.round === row.round && race.status !== "cancelled"));
    const updated = data.updates.find(row => row.season === year)?.finishedAt;
    const races = view.races.map(race => {
      const planned = new Map(race.sessions?.map(session => [session.kind, session]));
      for (const session of data.schedule) {
        if (session.season === year && session.round === race.round && (!planned.has(session.kind) || (!planned.get(session.kind)?.cancelled && !planned.get(session.kind)?.startsAt && session.startsAt && planned.get(session.kind)?.date === session.date))) {
          planned.set(session.kind, { kind: session.kind, date: session.date, startsAt: session.startsAt ? new Date(session.startsAt).toISOString() : null });
        }
      }
      if ([...planned.values()].some(session => session.kind !== "weekend" &&
        session.startsAt && Date.parse(session.startsAt) <= Date.parse(planned.get("weekend")?.startsAt ?? ""))) planned.delete("weekend");
      const completed = available.some(row => row.round === race.round && row.position === 1);
      return { ...race, sessions: [...planned.values()], status: completed ? "completed" as const : race.status };
    });
    const latest = races.findLast(race => race.status === "completed");
    const places = available.filter(row => row.round === latest?.round).map(row => ({
      position: row.position, driver: `${row.givenName} ${row.familyName}`, team: row.team,
    }));
    return {
      ...view, races,
      podium: latest && places.length >= (view.podium?.raceId === latest.id ? view.podium.places.length : 1)
        ? { raceId: latest.id, places } : view.podium,
      updatedAt: updated ? new Date(updated).toISOString() : undefined,
    };
  });
}
