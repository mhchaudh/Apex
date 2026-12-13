import "server-only";

import { unstable_cache } from "next/cache";
import type { Race, SeasonView } from "@/data/seasons";
import { buildRaceTimeline, type RaceTimelineEvent } from "@/lib/timeline/race-events";
import { openF1 } from "../f1/openf1";
import { f1DataTag } from "./cache-tag";
import { loadHistoricalRaceObservations } from "./race-strategy";

const raceLeaders = unstable_cache(openF1.getHistoricalRaceLeaders,
  ["timeline-openf1-leaders-v1"], { tags: [f1DataTag], revalidate: 900 });

/** Returns source-attributed events for a single completed Grand Prix, in chronological order. */
export async function loadRaceTimeline(season: SeasonView, race: Race): Promise<RaceTimelineEvent[]> {
  const observations = await loadHistoricalRaceObservations(season, race, true);
  if (!observations) return [];
  const { sessionKey, samples, classification, drivers } = observations;
  const leaders = sessionKey ? await raceLeaders(sessionKey).catch(() => []) : [];
  const podium = classification.filter(row => /^[1-3]$/.test(row.classification));
  const winner = podium.find(row => row.position === 1);
  return buildRaceTimeline({
    control: samples.messages ?? [], laps: samples.laps ?? [], pits: samples.pits ?? [], leaders, drivers,
    podium: podium.map(row => row.number),
    winner: winner ? { number: winner.number, laps: winner.laps ?? null } : undefined,
  });
}
