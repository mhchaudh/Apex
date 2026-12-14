export type RecapSource = { label: string; href: string };
export type RaceRecap = {
  overview: string;
  moments: string[];
  performances: string[];
  strategy: string[];
  championship: string[];
  interpretation: string | null;
  sources: RecapSource[];
};
export type RecapResponse = {
  status: "waiting" | "ready" | "current" | "outdated" | "unavailable" | "busy";
  recap?: RaceRecap;
  generatedAt?: string | null;
  syncedAt?: string;
};
