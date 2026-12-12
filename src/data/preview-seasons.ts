import type { Driver, Race, SeasonView, Team } from "./seasons.ts";

// Fictional examples for the interface preview.
const aurora: Team = {
  id: "aurora",
  carArtwork: "/images/cars/aurora-studio.webp",
  name: "Aurora Racing",
  color: "#25836e",
};

const veloce: Team = {
  id: "veloce",
  carArtwork: "/images/cars/veloce-studio.webp",
  name: "Veloce GP",
  color: "#d85c48",
};

const meridian: Team = {
  id: "meridian",
  carArtwork: "/images/cars/meridian-studio.webp",
  name: "Meridian Motorsport",
  color: "#4e79c5",
};

const teams = [aurora, veloce, meridian];

const drivers: Driver[] = [
  { id: "chen", name: "Maya Chen", number: 17, team: aurora, points: 86 },
  { id: "moretti", name: "Luca Moretti", number: 27, team: veloce, points: 74 },
  { id: "lind", name: "Nora Lind", number: 44, team: meridian, points: 62 },
  { id: "okafor", name: "Ellis Okafor", number: 31, team: aurora, points: 47 },
  { id: "marin", name: "Sofia Marin", number: 8, team: veloce, points: 39 },
  { id: "watanabe", name: "Kai Watanabe", number: 19, team: meridian, points: 34 },
];

const races = ([
  { id: "summit", name: "Summit Grand Prix", circuit: "Summit Circuit", location: "Northcrest", round: 1, days: "14–16", month: "Mar", status: "completed" },
  { id: "canyon", name: "Red Canyon Grand Prix", circuit: "Canyon Raceway", location: "Redstone", round: 2, days: "28–30", month: "Mar", status: "completed" },
  { id: "lakeside", name: "Lakeside Grand Prix", circuit: "Lake Circuit", location: "Lakehaven", round: 3, days: "11–13", month: "Apr", status: "completed" },
  {
    id: "harbour",
    name: "Harbour Grand Prix",
    circuit: "Harbour Circuit",
    location: "Port Ember",
    round: 4,
    days: "02–04",
    month: "May",
    status: "upcoming",
    coverArtwork: "/images/circuits/harbour-race.webp",
  },
  { id: "highland", name: "Highland Grand Prix", circuit: "Highland Ring", location: "Alpine Vale", round: 5, days: "16–18", month: "May", status: "upcoming" },
  { id: "coastal", name: "Coastal Grand Prix", circuit: "Coastal Circuit", location: "Côte de Brise", round: 6, days: "23–25", month: "May", status: "upcoming" },
] satisfies Race[]).map(race => ({ ...race, traceArtwork: `/images/circuits/${race.id}.png` }));

export const previewSeasons: [SeasonView, ...SeasonView[]] = [
  { id: "a", source: "demo", phase: "active", label: "Demo season A", races, drivers, teams },
  {
    id: "b",
    source: "demo",
    phase: "offseason",
    label: "Demo season B",
    races: races.slice(0, 3),
    drivers: [
      { ...drivers[1], points: 72 },
      { ...drivers[0], points: 65 },
      { ...drivers[2], points: 55 },
      { ...drivers[4], points: 38 },
      { ...drivers[3], points: 31 },
      { ...drivers[5], points: 24 },
    ],
    teams,
  },
];
