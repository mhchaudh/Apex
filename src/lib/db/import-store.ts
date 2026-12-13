import { and, desc, eq, getTableColumns, sql } from "drizzle-orm";
import type { PgColumn, PgDatabase, PgInsertValue, PgQueryResultHKT, PgTable, PgUpdateSetSource } from "drizzle-orm/pg-core";
import * as schema from "./schema.ts";

export type ImportDatabase = PgDatabase<PgQueryResultHKT, typeof schema>;
export type ImportTransaction = Parameters<Parameters<ImportDatabase["transaction"]>[0]>[0];
const history = schema.synchronizationHistory;

export async function upsert<T extends PgTable>(
  db: ImportTransaction, table: T, rows: PgInsertValue<T>[], keys: PgColumn[], update: readonly (keyof T["_"]["columns"])[] = [],
) {
  // Keep statements bounded and avoid PostgreSQL's duplicate conflict-target error.
  const columns = getTableColumns(table);
  const keyFields = keys.map(key => {
    const field = Object.keys(columns).find(field => columns[field] === key);
    if (!field) throw new Error("Conflict key does not belong to the target table");
    return field as keyof PgInsertValue<T>;
  });
  const distinct = new Map(rows.map(row => [JSON.stringify(keyFields.map(key => row[key])), row]));
  const values = Array.from(distinct.values());
  const set = Object.fromEntries(update.map(key =>
    [key, sql`excluded.${sql.identifier(columns[key].name)}`],
  )) as PgUpdateSetSource<T>;
  for (let offset = 0; offset < values.length; offset += 250) {
    const query = db.insert(table).values(values.slice(offset, offset + 250));
    if (update.length) await query.onConflictDoUpdate({ target: keys, set });
    else await query.onConflictDoNothing({ target: keys });
  }
}

async function lockTask(tx: ImportTransaction, taskKey: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${taskKey}, 0))`);
}

export async function claimTask(db: ImportDatabase, taskKey: string, season: number, refreshSince?: string) {
  return db.transaction(async tx => {
    await lockTask(tx, taskKey);
    const [last] = await tx.select().from(history)
      .where(eq(history.taskKey, taskKey)).orderBy(desc(history.startedAt), desc(history.id)).limit(1);
    if (last?.status === "succeeded" && (!refreshSince || !last.finishedAt ||
      Date.parse(last.finishedAt) >= Date.parse(refreshSince))) return { status: "done" } as const;
    if (last?.status === "deferred") {
      const [recent] = await tx.select({ id: history.id }).from(history).where(and(eq(history.id, last.id),
        sql`${history.finishedAt} > clock_timestamp() - interval '15 minutes'`));
      if (recent) return { status: "waiting" } as const;
    }
    if (last?.status === "running") {
      const expired = await tx.update(history).set({
        status: "failed", finishedAt: sql`clock_timestamp()`, errorCode: "lease-expired",
      }).where(and(eq(history.id, last.id), sql`${history.leaseUntil} <= clock_timestamp()`)).returning({ id: history.id });
      if (!expired.length) return { status: "busy" } as const;
    }

    const [attempt] = await tx.insert(history).values({
      taskKey, season, status: "running", startedAt: sql`clock_timestamp()`,
      leaseUntil: sql`clock_timestamp() + interval '10 minutes'`,
    }).returning({ id: history.id });
    return { status: "claimed", id: attempt.id } as const;
  });
}

export async function completeTask(
  db: ImportDatabase, taskKey: string, id: string,
  write: (tx: ImportTransaction) => Promise<"succeeded" | "deferred">,
) {
  return db.transaction(async tx => {
    await lockTask(tx, taskKey);
    const [attempt] = await tx.select({ id: history.id }).from(history).where(and(
      eq(history.id, id), eq(history.taskKey, taskKey), eq(history.status, "running"),
      sql`${history.leaseUntil} > clock_timestamp()`,
    ));
    if (!attempt) return "lease-lost" as const;
    const status = await write(tx);
    await tx.update(history).set({ status, finishedAt: sql`clock_timestamp()` }).where(eq(history.id, id));
    return status;
  });
}

export async function failTask(db: ImportDatabase, taskKey: string, id: string, errorCode: string) {
  await db.transaction(async tx => {
    await lockTask(tx, taskKey);
    await tx.update(history).set({ status: "failed", finishedAt: sql`clock_timestamp()`, errorCode })
      .where(and(eq(history.id, id), eq(history.taskKey, taskKey), eq(history.status, "running")));
  });
}
