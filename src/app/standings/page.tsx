import type { Metadata } from "next";
import { PageHeading } from "@/components/preview/page-heading";
import { ChampionshipStandings } from "@/components/motorsport/championship-standings";

export const metadata: Metadata = { title: "Standings" };

export default async function StandingsPage({ searchParams }: {
  searchParams: Promise<{ season?: string; round?: string; kind?: string }>;
}) {
  const query = await searchParams;
  const kind = query.kind === "constructors" ? "constructors" : "drivers";
  return (
    <>
      <PageHeading title="Standings" />
      <ChampionshipStandings key={`${query.season}-${query.round}-${query.kind}`}
        initialKind={kind} initialSeason={query.season} initialRound={Number(query.round)} />
    </>
  );
}
