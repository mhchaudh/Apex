import { and, asc, count, desc, eq, gt, gte, inArray, lte, sql } from "drizzle-orm";
import { createJolpicaClient, type Race } from "../f1/jolpica.ts";
import { createOpenF1Client, openF1SessionKinds } from "../f1/openf1.ts";
import { F1ProviderError } from "../f1/transport.ts";
import { resolveCalendar } from "../seasons/resolve.ts";
import { saveCalendar, saveClassifications, saveSession, saveWeekend } from "./import-data.ts";
import { matchHistoricalSessions, sessionId, type SessionKind } from "./import-plan.ts";
import { claimTask, completeTask, failTask, upsert, type ImportDatabase, type ImportTransaction } from "./import-store.ts";
import * as schema from "./schema.ts";

const dayMs = 86_400_000;
const correctionDays = 14;
const jobKey = "cron:daily-sync";
const date = (value: number) => new Date(value).toISOString().slice(0, 10);
const codeFor = (error: unknown) => error instanceof F1ProviderError ? `${error.provider}:${error.code}` : "sync-failed";

type Providers = {
  jolpica: Pick<ReturnType<typeof createJolpicaClient>, "getCalendar" | "getRaceResults" | "getSprintResults" | "getDriverStandings" | "getConstructorStandings">;
  openF1: Pick<ReturnType<typeof createOpenF1Client>, "getMeetingSchedules" | "getPublishedSessions" | "getSessions" | "getHistoricalSessionData">;
};
type Task = {
  key: string;
  season: number;
  refreshSince?: string;
  run: () => Promise<(tx: ImportTransaction) => Promise<"succeeded" | "deferred">>;
};

export async function runDailySync(db: ImportDatabase, options: {
  now?: Date;
  signal?: AbortSignal;
  maxResults?: number;
  maxSessions?: number;
  providers?: Providers;
} = {}) {
  const now = options.now ?? new Date();
  const year = now.getUTCFullYear();
  const today = date(now.valueOf());
  const midnight = `${today}T00:00:00.000Z`;
  const signal = options.signal ?? AbortSignal.timeout(105_000);
  const providerOptions = { signal, now: () => now.valueOf(), timeoutMs: 6000 };
  const providers = options.providers ?? {
    jolpica: createJolpicaClient(providerOptions),
    openF1: createOpenF1Client(providerOptions),
  };
  const { jolpica, openF1 } = providers;
  const history = schema.synchronizationHistory;
  const summary = { status: "completed" as "completed" | "duplicate" | "partial", succeeded: 0, deferred: 0, failed: 0, remaining: 0 };
  // The lease needs a season FK even if the current calendar has not been published.
  await db.insert(schema.seasons).values({ year, status: "active" }).onConflictDoNothing();
  const invocation = await claimTask(db, jobKey, year, midnight);
  if (invocation.status !== "claimed") return { ...summary, status: "duplicate" as const };

  async function process(task: Task) {
    if (signal.aborted) {
      summary.remaining++;
      return;
    }
    const claim = await claimTask(db, task.key, task.season, task.refreshSince);
    if (claim.status !== "claimed") {
      if (claim.status !== "done") summary.remaining++;
      return;
    }
    try {
      const write = await task.run();
      signal.throwIfAborted();
      const result = await completeTask(db, task.key, claim.id, async tx => {
        await tx.execute(sql`set local statement_timeout = '8s'`);
        return write(tx);
      });
      if (result === "lease-lost") throw new Error("Sync task lease expired");
      summary[result]++;
    } catch (error) {
      await failTask(db, task.key, claim.id, signal.aborted ? "deadline" : codeFor(error));
      summary.failed++;
    }
  }

  try {
    const [first] = await db.select({ startedAt: sql<string>`min(${history.startedAt})::text` })
      .from(history).where(eq(history.taskKey, jobKey));
    const coverage = date(Math.min(now.valueOf(), Date.parse(first?.startedAt ?? midnight)) - correctionDays * dayMs);
    const recent = date(now.valueOf() - correctionDays * dayMs);
    const years = [year, year + 1];
    if (Number(recent.slice(0, 4)) < year || Number(coverage.slice(0, 4)) < year) years.push(year - 1);
    const olderPending = await db.selectDistinct({ year: schema.raceWeekends.season }).from(schema.raceWeekends)
      .innerJoin(schema.sessions, and(eq(schema.sessions.season, schema.raceWeekends.season),
        eq(schema.sessions.round, schema.raceWeekends.round)))
      .where(and(gte(schema.raceWeekends.raceDate, coverage), eq(schema.raceWeekends.cancelled, false),
        eq(schema.sessions.cancelled, false), sql`${schema.sessions.openF1SessionKey} is null`,
        sql`${schema.raceWeekends.season} < ${year - 1}`));
    years.push(...olderPending.map(row => row.year));
    for (const season of years) {
      let fetchedCalendar: Race[] | undefined;
      if (signal.aborted) { summary.remaining++; break; }
      await db.insert(schema.seasons).values({ year: season, status: "active" }).onConflictDoNothing();
      const refreshCalendarSince = season >= year || Number(recent.slice(0, 4)) === season
        ? midnight : `${date(now.valueOf() - 6 * dayMs)}T00:00:00.000Z`;
      await process({
        key: `cron:calendar:${season}`, season, refreshSince: refreshCalendarSince,
        async run() {
          const races = fetchedCalendar = await jolpica.getCalendar(season);
          if (!races.length) return async () => "succeeded";
          const [current] = await db.select({ status: schema.seasons.status }).from(schema.seasons).where(eq(schema.seasons.year, season));
          return async tx => {
            const status = races.some(race => race.date > today) ? "active" : current?.status ?? "active";
            await saveCalendar(tx, { season, races }, [], status);
            return "succeeded";
          };
        },
      });
      const calendarRows = await db.select().from(schema.raceWeekends).where(eq(schema.raceWeekends.season, season));
      const racingSoon = calendarRows.some(race => !race.cancelled && race.raceDate >= recent &&
        race.raceDate <= date(now.valueOf() + 7 * dayMs));
      // Old gaps are still discoverable without polling historical schedules every offseason day.
      if (season < 2023) continue;
      const refreshSince = racingSoon ? midnight : refreshCalendarSince === midnight
        ? `${date(now.valueOf() - 6 * dayMs)}T00:00:00.000Z` : refreshCalendarSince;
      await process({
        key: `cron:openf1-schedule:${season}`, season, refreshSince,
        async run() {
          const meetings = await openF1.getMeetingSchedules(season);
          const races = fetchedCalendar ?? await jolpica.getCalendar(season);
          const persistedRounds = new Set(calendarRows.map(race => race.round));
          const resolved = resolveCalendar({ year: season, races, meetings, completedRounds: new Set() }, now.valueOf());
          const matched = resolved.flatMap(entry => {
            const { round, meetingKey } = entry.race;
            return round !== null && persistedRounds.has(round) && meetingKey !== undefined ? [{ round, meetingKey, status: entry.status }] : [];
          });
          const byMeeting = new Map(races.flatMap(race => {
            const meeting = matched.find(entry => entry.round === race.round)?.meetingKey;
            return meeting === undefined ? [] : [[meeting, race] as const];
          }));
          const eligible = races.filter(race => persistedRounds.has(race.round) && race.date >= coverage && race.date <= date(now.valueOf() + 7 * dayMs));
          const eligibleRounds = new Set(eligible.map(race => race.round));
          const [published, past] = await Promise.all([
            matched.length ? openF1.getPublishedSessions(season) : [],
            eligible.length ? openF1.getSessions(season) : [],
          ]);
          const eligibleMeetings = new Map([...byMeeting].filter(([, race]) => eligibleRounds.has(race.round)));
          const historical = matchHistoricalSessions(eligible, past, eligibleMeetings)
            .filter(row => !matched.some(entry => entry.round === row.race.round && entry.status === "cancelled") &&
              !published.some(event => event.meetingKey === row.session.meetingKey && event.name === row.session.name && event.cancelled));
          return async tx => {
            const publishedMeetings = new Map(historical.map(({ race, session }) =>
              [race.round, { meetingKey: session.meetingKey, cancelled: false }]));
            for (const row of matched) {
              const cancellation = meetings.find(meeting => meeting.key === row.meetingKey)?.cancelled;
              const cancelled = cancellation ?? calendarRows.find(race => race.round === row.round)?.cancelled ?? false;
              publishedMeetings.set(row.round, { meetingKey: row.meetingKey, cancelled });
            }
            await upsert(tx, schema.raceWeekends, races.flatMap(race => {
              const meeting = publishedMeetings.get(race.round);
              return meeting ? [{
                season, round: race.round, circuitId: race.circuit.circuitId, name: race.name, raceDate: race.date,
                openF1MeetingKey: meeting.meetingKey, cancelled: meeting.cancelled,
              }] : [];
            }), [schema.raceWeekends.season, schema.raceWeekends.round], ["openF1MeetingKey", "cancelled"]);
            const scheduled = published.flatMap(row => {
              const race = byMeeting.get(row.meetingKey);
              if (!race || !Object.hasOwn(openF1SessionKinds, row.name)) return [];
              const kind = openF1SessionKinds[row.name] as SessionKind;
              const id = sessionId(season, race.round, kind);
              return [{ id, season, round: race.round, kind, date: row.startsAt?.slice(0, 10) ?? race.date,
                startsAt: row.startsAt, cancelled: row.cancelled === true }];
            });
            const cancelledIds = new Set(scheduled.filter(row => row.cancelled).map(row => row.id));
            const active = Array.from(new Map(scheduled.filter(row => !cancelledIds.has(row.id) && row.startsAt)
              .map(row => [row.id, row])).values());
            if (active.length) {
              await tx.insert(schema.sessions).values(active).onConflictDoUpdate({
                target: schema.sessions.id,
                set: { date: sql`excluded.date`, startsAt: sql`excluded.starts_at`, cancelled: false },
                setWhere: sql`${schema.sessions.openF1SessionKey} is null`,
              });
            }
            if (cancelledIds.size) await tx.update(schema.sessions).set({ cancelled: true })
              .where(inArray(schema.sessions.id, [...cancelledIds]));
            if (historical.length) {
              await upsert(tx, schema.sessions, historical.map(({ id, kind, race, session }) => ({
                id, kind, season, round: race.round, name: session.name, date: session.startsAt.slice(0, 10),
                startsAt: session.startsAt, endsAt: session.endsAt, openF1SessionKey: session.sessionKey, cancelled: false,
              })), [schema.sessions.id], ["name", "date", "startsAt", "endsAt", "openF1SessionKey", "cancelled"]);
            }
            return "succeeded";
          };
        },
      });
    }

    const pending = await db.select({
      id: schema.sessions.id, season: schema.sessions.season, round: schema.sessions.round, kind: schema.sessions.kind,
      day: schema.sessions.date, startsAt: schema.sessions.startsAt, endsAt: schema.sessions.endsAt,
      sessionKey: schema.sessions.openF1SessionKey, meetingKey: schema.raceWeekends.openF1MeetingKey,
    }).from(schema.sessions).innerJoin(schema.raceWeekends, and(eq(schema.raceWeekends.season, schema.sessions.season),
      eq(schema.raceWeekends.round, schema.sessions.round))).where(and(
      gte(schema.raceWeekends.raceDate, coverage), lte(schema.sessions.date, today),
      eq(schema.raceWeekends.cancelled, false), eq(schema.sessions.cancelled, false),
    )).orderBy(asc(schema.sessions.date), asc(schema.sessions.id));

    const resultTasks: Task[] = [];
    const sessionTasks: Task[] = [];
    const cutoff = now.valueOf() - 30 * 60_000;
    for (const row of pending) {
      const { season, round, kind, sessionKey, meetingKey, id } = row;
      const starts = row.startsAt ? Date.parse(row.startsAt) : Date.parse(`${row.day}T23:59:59Z`);
      if ((kind === "race" || kind === "sprint") &&
          (row.endsAt ? Date.parse(row.endsAt) <= cutoff : starts + (kind === "race" ? 3 : 1) * 3_600_000 <= cutoff)) {
        resultTasks.push({
          key: `jolpica:${kind === "race" ? "weekend" : "sprint"}:${season}:${round}`, season,
          refreshSince: row.day >= recent ? midnight : undefined,
          async run() {
            const results = kind === "race" ? await jolpica.getRaceResults(season, round) : await jolpica.getSprintResults(season, round);
            if (!results.length) return async () => "deferred";
            const [drivers, constructors] = kind === "race" ? await Promise.all([
              jolpica.getDriverStandings(season, round), jolpica.getConstructorStandings(season, round),
            ]) : [[], []];
            return async tx => {
              const [existing] = await tx.select({ size: count() }).from(schema.sessionResults).where(eq(schema.sessionResults.sessionId, id));
              if (new Set(results.map(row => row.driver.driverId)).size < existing.size) return "deferred";
              if (kind === "sprint") return saveClassifications(tx, row, kind, results);
              const [driverTotal] = await tx.select({ size: count() }).from(schema.driverStandings)
                .where(and(eq(schema.driverStandings.season, season), eq(schema.driverStandings.round, round)));
              const [constructorTotal] = await tx.select({ size: count() }).from(schema.constructorStandings)
                .where(and(eq(schema.constructorStandings.season, season), eq(schema.constructorStandings.round, round)));
              if (new Set(drivers.map(row => row.driver.driverId)).size < driverTotal.size ||
                new Set(constructors.flatMap(row => row.constructor.constructorId ? [row.constructor.constructorId] : [])).size < constructorTotal.size) return "deferred";
              const saved = await saveWeekend(tx, row, { results, drivers, constructors });
              if (saved === "succeeded") {
                const [later] = await tx.select({ round: schema.raceWeekends.round }).from(schema.raceWeekends)
                  .where(and(eq(schema.raceWeekends.season, season), eq(schema.raceWeekends.cancelled, false),
                    gt(schema.raceWeekends.round, round))).limit(1);
                if (!later) await tx.update(schema.seasons).set({ status: "completed" }).where(eq(schema.seasons.year, season));
              }
              return saved;
            };
          },
        });
      }
      if (sessionKey !== null && row.endsAt && Date.parse(row.endsAt) <= cutoff) {
        sessionTasks.push({
          key: `openf1:session:${sessionKey}:${id}`, season,
          async run() {
            const data = await openF1.getHistoricalSessionData(sessionKey);
            if (data.session.season !== season || data.session.meetingKey !== meetingKey || data.session.sessionKey !== sessionKey) {
              throw new Error("Historical session no longer matches the schedule");
            }
            return async tx => {
              await saveSession(tx, id, data, true);
              return data.laps.length && data.stints.length && data.conditions.length ? "succeeded" : "deferred";
            };
          },
        });
      }
    }

    const work = [...resultTasks, ...sessionTasks];
    const attempts = work.length ? await db.selectDistinctOn([history.taskKey], {
      key: history.taskKey, status: history.status, startedAt: history.startedAt, finishedAt: history.finishedAt,
    }).from(history).where(inArray(history.taskKey, work.map(task => task.key)))
      .orderBy(history.taskKey, desc(history.startedAt), desc(history.id)) : [];
    const previous = new Map(attempts.map(row => [row.key, row]));
    async function drain(tasks: Task[], limit: number) {
      const due = tasks.filter(task => {
        const last = previous.get(task.key);
        return last?.status !== "succeeded" || (task.refreshSince !== undefined &&
          Date.parse(last.finishedAt ?? "") < Date.parse(task.refreshSince));
      }).sort((a, b) => (Date.parse(previous.get(a.key)?.startedAt ?? "") || 0) -
        (Date.parse(previous.get(b.key)?.startedAt ?? "") || 0));
      summary.remaining += Math.max(0, due.length - limit);
      for (const task of due.slice(0, limit)) await process(task);
    }
    await drain(resultTasks, options.maxResults ?? 12);
    await drain(sessionTasks, options.maxSessions ?? 4);
    summary.status = summary.remaining || summary.failed || summary.deferred ? "partial" : "completed";
    if (summary.failed) await failTask(db, jobKey, invocation.id, "batch-partial");
    else await completeTask(db, jobKey, invocation.id, async () => summary.status === "completed" ? "succeeded" : "deferred");
    return summary;
  } catch (error) {
    await failTask(db, jobKey, invocation.id, codeFor(error)).catch(() => undefined);
    throw error;
  }
}
