type Principal = { name: string; role?: string };

// Season-end appointments. Alpine's executive advisor covered team principal duties.
const common = {
  alpine: {
    name: "Flavio Briatore",
    role: "Executive advisor · Team principal duties",
  },
  ferrari: {
    name: "Frédéric Vasseur",
  },
  haas: {
    name: "Ayao Komatsu",
  },
  mclaren: {
    name: "Andrea Stella",
  },
  mercedes: {
    name: "Toto Wolff",
  },
  rb: {
    name: "Alan Permane",
  },
  red_bull: {
    name: "Laurent Mekies",
  },
  williams: {
    name: "James Vowles",
  },
};

const bySeason: Readonly<Record<string, Readonly<Record<string, Principal>>>> = {
  "2025": {
    ...common,
    aston_martin: {
      name: "Andy Cowell",
    },
    sauber: {
      name: "Jonathan Wheatley",
    },
  },
  "2026": {
    ...common,
    aston_martin: {
      name: "Adrian Newey",
    },
    audi: {
      name: "Mattia Binotto",
    },
    cadillac: {
      name: "Marcin Budkowski",
    },
  },
};

export function teamPrincipal(season: string, constructorId: string) {
  const roster = Object.hasOwn(bySeason, season) ? bySeason[season] : undefined;
  if (!roster || !Object.hasOwn(roster, constructorId)) return undefined;
  const { name, role } = roster[constructorId];
  return {
    name,
    role: role ?? "Team principal",
  };
}
