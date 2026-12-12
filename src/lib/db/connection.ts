import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema.ts";

export async function withDatabase<T>(work: (db: ReturnType<typeof drizzle<typeof schema>>) => Promise<T>) {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required for database operations");
  const pool = new Pool({ connectionString, max: 1, connectionTimeoutMillis: 10_000 });
  try {
    return await work(drizzle(pool, { schema }));
  } finally {
    await pool.end();
  }
}
