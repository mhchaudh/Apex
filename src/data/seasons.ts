export type RaceStatus = "upcoming" | "in-progress" | "completed" | "results-unavailable" | "cancelled";

export type Race = {
  id: string;
  name: string;
  circuit: string;
  circuitLengthKm?: number;
  circuitId?: string;
  coordinates?: { latitude: number; longitude: number };
  location: string;
  country?: string | null;
  meetingKey?: number;
  round: number | null;
  days: string;
  month: string;
  status: RaceStatus;
  endsAt?: number;
  sessions?: ScheduledSession[];
  traceArtwork?: string;
  coverArtwork?: string;
};

export type Team = {
  id: string;
  name: string;
  color?: string;
  carArtwork?: string;
  logoArtwork?: string;
  points?: number;
  position?: number | null;
};

export type Driver = {
  id: string;
  name: string;
  number: number | null;
  nationality?: string | null;
  numberArtwork?: string;
  team: Team | null;
  points: number | null;
  position?: number | null;
};

export type ScheduledSession = { kind: string; startsAt: string | null; date?: string; cancelled?: boolean };
export type PodiumPlace = { position: number; driver: string; team: string | null };

export type SeasonView = {
  id: string;
  label: string;
  source: "f1" | "demo";
  phase: "active" | "offseason" | "upcoming";
  races: Race[];
  podium?: { raceId: string; places: PodiumPlace[] };
  updatedAt?: string;
  drivers: Driver[];
  teams: Team[];
};

export type SeasonCatalog = {
  primaryId: string;
  seasons: SeasonView[];
  refreshAt: number;
  evaluatedAt: number;
};

export function driverProfileHref(seasonId: string, driverId: string) {
  return `/grid/${encodeURIComponent(seasonId)}/${encodeURIComponent(driverId)}`;
}

export function constructorProfileHref(seasonId: string, constructorId: string) {
  return `/standings/${encodeURIComponent(seasonId)}/constructors/${encodeURIComponent(constructorId)}`;
}
