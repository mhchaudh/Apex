import { createHash, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { withDatabase } from "@/lib/db";
import { runDailySync } from "@/lib/db/daily-sync";
import { f1DataTag } from "@/lib/seasons/cache-tag";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const headers = { "Cache-Control": "no-store" };
const digest = (value: string) => createHash("sha256").update(value).digest();

export function HEAD() {
  return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");
  if (!secret?.trim() || !authorization ||
      !timingSafeEqual(digest(authorization), digest(`Bearer ${secret}`))) {
    return Response.json({ error: "Unauthorized" }, { status: 401, headers });
  }
  if (!process.env.DATABASE_URL) {
    return Response.json({ error: "Synchronization unavailable" }, { status: 503, headers });
  }
  try {
    const result = await withDatabase(db => runDailySync(db, {
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(105_000)]),
    }));
    if (result.succeeded || result.deferred) revalidateTag(f1DataTag, { expire: 0 });
    return Response.json(result, { status: result.failed ? 503 : 200, headers });
  } catch {
    // A later task can fail after earlier transactions have committed.
    revalidateTag(f1DataTag, { expire: 0 });
    console.error("Daily F1 synchronization failed");
    return Response.json({ error: "Synchronization failed" }, { status: 503, headers });
  }
}
