import { loadSeasonCatalog } from "@/lib/seasons/catalog";
import { loadRacePreviewData } from "@/lib/race-preview/data";
import { generateRacePreview } from "@/lib/race-preview/generation";

export const maxDuration = 60;

export async function POST(request: Request) {
  const query = new URL(request.url).searchParams;
  const year = query.get("season") ?? "";
  const raceId = query.get("race") ?? "";
  const headers = { "Cache-Control": "no-store" };
  if (!/^\d{4}$/.test(year) || !/^(?:\d{4}-\d{1,3}|meeting-\d{1,10})$/.test(raceId)) {
    return Response.json({ error: "Invalid race preview selection." }, { status: 400, headers });
  }
  try {
    const now = new Date();
    const catalog = await loadSeasonCatalog(now);
    if (!catalog) return Response.json({ error: "The season calendar is temporarily unavailable." }, { status: 503, headers });
    const season = catalog.seasons.find(item => item.id === year && item.source === "f1");
    const race = season?.races.find(item => item.id === raceId && item.status === "upcoming");
    if (!season || !race) {
      return Response.json({ error: "Previews are available for upcoming Grand Prix weekends." }, { status: 404, headers });
    }
    const data = await loadRacePreviewData(catalog, season, race, now.valueOf());
    const analysis = await generateRacePreview(season.id, race.id, race.sessions ?? [], data);
    return Response.json({ data, analysis }, { headers });
  } catch {
    return Response.json({ error: "The weekend preview is temporarily unavailable. Try again shortly." }, { status: 503, headers });
  }
}
