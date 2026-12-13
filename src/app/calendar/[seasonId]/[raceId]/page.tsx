import { WeekendOverview } from "@/components/motorsport/race-calendar";

export default async function RaceWeekendPage({ params }: { params: Promise<{ seasonId: string; raceId: string }> }) {
  const { seasonId, raceId } = await params;
  return <WeekendOverview seasonId={seasonId} raceId={raceId} />;
}
