import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

const owner = "apex";
const privateResponse = { "Cache-Control": "private, no-store" };
const digest = (value: string) => createHash("sha256").update(value).digest();

export function proxy(request: NextRequest) {
  // Vercel Cron uses its own bearer secret, independent of browser credentials.
  if (request.nextUrl.pathname === "/api/cron/sync") return NextResponse.next();

  const password = process.env.APEX_OWNER_PASSWORD;
  if (!password && process.env.NODE_ENV === "development" && !process.env.VERCEL) {
    return NextResponse.next();
  }
  if (!password || password.length < 32 || password !== password.trim()) {
    return new NextResponse("Owner access is not configured.", { status: 503, headers: privateResponse });
  }

  const presented = /^Basic +([A-Za-z0-9+/]+={0,2})$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  const expected = Buffer.from(`${owner}:${password}`, "utf8").toString("base64");
  if (!presented || !timingSafeEqual(digest(presented), digest(expected))) {
    return new NextResponse("Owner sign-in required.", {
      status: 401,
      headers: { ...privateResponse, "WWW-Authenticate": 'Basic realm="APEX", charset="UTF-8"' },
    });
  }

  const headers = new Headers(request.headers);
  headers.delete("authorization");
  return NextResponse.next({ request: { headers }, headers: privateResponse });
}

// Compiled public assets are needed before and after the browser credential prompt.
export const config = { matcher: ["/((?!_next/static/).*)"] };
