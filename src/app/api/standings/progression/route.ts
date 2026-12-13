import { buildChampionshipProgression } from "@/data/championship-progression";
import { completedRounds } from "@/data/standings";
import { loadSeasonCatalog } from "@/lib/seasons/catalog";
import { loadProgressionStandings } from "@/lib/seasons/championship-progression";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const year = query.get("season");
  const kind = query.get("kind");
  if (!year || !/^\d{4}$/.test(year) || (kind !== "drivers" && kind !== "constructors")) {
    return Response.json({ error: "Invalid championship selection." }, { status: 400 });
  }

  try {
    const catalog = await loadSeasonCatalog();
    if (!catalog) return Response.json({ error: "Season data is unavailable." }, { status: 503 });
    const season = catalog.seasons.find(view => view.id === year);
    if (!season) return Response.json({ error: "Championship season unavailable." }, { status: 404 });
    const rounds = completedRounds(season.races).map(({ round, name }) => ({ round, name }));
    const rows = rounds.length ? await loadProgressionStandings(Number(year), kind) : [];
    return Response.json(buildChampionshipProgression(rounds, rows));
  } catch {
    return Response.json({ error: "Championship progression is temporarily unavailable." }, { status: 503 });
  }
}
