import type { Race, Team } from "./seasons";

export type Championship = "drivers" | "constructors";

export type ChampionshipRow = {
  id: string;
  name: string;
  position: number | null;
  classification: string;
  points: number;
  wins: number;
  team: Team | null;
  number?: number;
  numberArtwork?: string;
};

export function completedRounds(races: Race[]) {
  return races.filter((race): race is Race & { round: number } => race.status === "completed" && race.round !== null)
    .sort((a, b) => b.round - a.round);
}
