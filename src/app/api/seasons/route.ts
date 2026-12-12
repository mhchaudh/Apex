import { loadSeasonCatalog } from "@/lib/seasons/catalog";

export async function GET() {
  const catalog = await loadSeasonCatalog();
  return Response.json(catalog, {
    status: catalog ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
