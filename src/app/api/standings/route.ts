import { completedRounds } from "@/data/standings";
import { loadSeasonCatalog } from "@/lib/seasons/catalog";
import { loadChampionship } from "@/lib/seasons/championship";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const year = query.get("season");
  const round = Number(query.get("round"));
  const kind = query.get("kind");
  if (!year || !/^\d{4}$/.test(year) || !Number.isSafeInteger(round) || round < 1 ||
      (kind !== "drivers" && kind !== "constructors")) {
    return Response.json({ error: "Invalid championship selection." }, { status: 400 });
  }
  const catalog = await loadSeasonCatalog();
  const season = catalog?.seasons.find(view => view.id === year);
  if (!catalog) return Response.json({ error: "Season data is unavailable." }, { status: 503 });
  if (!season || !completedRounds(season.races).some(race => race.round === round)) {
    return Response.json({ error: "This round is outside the available championship." }, { status: 404 });
  }
  try {
    return Response.json(await loadChampionship(year, round, kind));
  } catch {
    return Response.json({ error: "Standings are temporarily unavailable." }, { status: 503 });
  }
}
