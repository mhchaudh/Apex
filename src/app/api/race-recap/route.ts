import { generateRaceRecap, raceRecapStatus } from "@/lib/race-recap/service";

export const maxDuration = 60;

async function recap(request: Request, generate: boolean) {
  const query = new URL(request.url).searchParams;
  const season = query.get("season") ?? "";
  const race = query.get("race") ?? "";
  const headers = { "Cache-Control": "no-store" };
  const raceId = /^(\d{4})-([1-9]\d?)$/.exec(race);
  if (!raceId || raceId[1] !== season) {
    return Response.json({ error: "Invalid race selection." }, { status: 400, headers });
  }
  const key = { season: Number(season), round: Number(raceId[2]) };
  try {
    const result = generate ? await generateRaceRecap(key, request.signal) : await raceRecapStatus(key);
    return Response.json(result, { headers });
  } catch {
    return Response.json({ error: "The race recap is temporarily unavailable." }, { status: 503, headers });
  }
}

export function GET(request: Request) {
  return recap(request, false);
}

export function POST(request: Request) {
  return recap(request, true);
}
