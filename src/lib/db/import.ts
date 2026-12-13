import { jolpica } from "../f1/jolpica.ts";
import { openF1 } from "../f1/openf1.ts";
import { F1ProviderError } from "../f1/transport.ts";
import { saveCalendar, saveChampionshipSnapshots, saveClassifications, saveRoster, saveSession, saveWeekend } from "./import-data.ts";
import { matchHistoricalSessions, selectSeasons } from "./import-plan.ts";
import { claimTask, completeTask, failTask, type ImportDatabase, type ImportTransaction } from "./import-store.ts";

type WriteTask = (tx: ImportTransaction) => Promise<"succeeded" | "deferred">;
type ImportTask = { key: string; season: number; fetch: () => Promise<WriteTask> };

type Providers = {
  jolpica: typeof jolpica;
  openF1: typeof openF1;
};

export async function importBatch(
  db: ImportDatabase,
  batchSize: number,
  providers: Providers = { jolpica, openF1 },
  now = new Date(),
  mode: "full" | "standings" = "full",
) {
  if (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 10) {
    throw new Error("Batch size must be an integer from 1 to 10");
  }
  const tasks: ImportTask[] = [];
  const calendars = await selectSeasons(providers.jolpica, now);
  const today = now.toISOString().slice(0, 10);
  for (const calendar of calendars) {
    const { season, races } = calendar;
    const historical = mode === "standings" || season < 2023 ? [] :
      matchHistoricalSessions(races, await providers.openF1.getSessions(season));
    const final = races.at(-1);
    const finalResults = final && final.date <= today
      ? await providers.jolpica.getRaceResults(season, final.round)
      : [];
    await db.transaction(tx => saveCalendar(tx, calendar, historical, finalResults.length ? "completed" : "active"));

    if (mode === "standings") {
      const published = new Set((await providers.jolpica.getRaceWinners(season)).map(result => result.round));
      for (const race of races.filter(race => published.has(race.round))) {
        tasks.push({
          key: `jolpica:standings:${season}:${race.round}`, season,
          async fetch() {
            const drivers = await providers.jolpica.getDriverStandings(season, race.round);
            const constructors = await providers.jolpica.getConstructorStandings(season, race.round);
            return tx => saveChampionshipSnapshots(tx, race, { drivers, constructors }, "fill");
          },
        });
      }
      continue;
    }

    tasks.push({
      key: `jolpica:roster:${season}`, season,
      async fetch() {
        const drivers = await providers.jolpica.getDrivers(season);
        const constructors = await providers.jolpica.getConstructors(season);
        return async tx => {
          if (!drivers.length || !constructors.length) return "deferred";
          await saveRoster(tx, drivers, constructors);
          return "succeeded";
        };
      },
    });

    for (const race of races.filter(race => race.date <= today)) {
      tasks.push({
        key: `jolpica:weekend:${season}:${race.round}`, season,
        async fetch() {
          const results = race.round === final?.round ? finalResults :
            await providers.jolpica.getRaceResults(season, race.round);
          if (!results.length) return async () => "deferred";
          const drivers = await providers.jolpica.getDriverStandings(season, race.round);
          const constructors = await providers.jolpica.getConstructorStandings(season, race.round);
          return tx => saveWeekend(tx, race, { results, drivers, constructors });
        },
      });
    }

    for (const race of races.filter(race => race.sessions.some(event => event.kind === "sprint" && event.date <= today))) {
      tasks.push({
        key: `jolpica:sprint:${season}:${race.round}`, season,
        async fetch() {
          const results = await providers.jolpica.getSprintResults(season, race.round);
          return tx => saveClassifications(tx, race, "sprint", results);
        },
      });
    }

    for (const { id, session } of historical) {
      tasks.push({
        key: `openf1:session:${session.sessionKey}:${id}`, season,
        async fetch() {
          const data = await providers.openF1.getHistoricalSessionData(session.sessionKey);
          if (data.session.meetingKey !== session.meetingKey || data.session.season !== session.season) {
            throw new Error("OpenF1 session identity changed after calendar discovery");
          }
          return tx => saveSession(tx, id, data);
        },
      });
    }
  }

  const summary = { seasons: calendars.map(calendar => calendar.season), succeeded: 0, skipped: 0, deferred: 0, waiting: 0, busy: 0, remaining: 0 };
  for (const [index, task] of tasks.entries()) {
    if (summary.succeeded + summary.deferred >= batchSize) {
      summary.remaining = tasks.length - index;
      break;
    }
    const claim = await claimTask(db, task.key, task.season);
    if (claim.status === "done") {
      summary.skipped++;
      continue;
    }
    if (claim.status === "busy" || claim.status === "waiting") {
      summary[claim.status]++;
      continue;
    }

    try {
      const write = await task.fetch();
      const status = await completeTask(db, task.key, claim.id, write);
      if (status === "lease-lost") throw new Error("Import lease expired before the task could commit");
      summary[status]++;
    } catch (error) {
      const errorCode = error instanceof F1ProviderError ? `${error.provider}:${error.code}` : "import-failed";
      await failTask(db, task.key, claim.id, errorCode).catch(() => {
        // If the connection dropped, the running attempt is recoverable when its lease expires.
      });
      throw error;
    }
  }

  return summary;
}
