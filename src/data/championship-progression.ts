export type ProgressionStanding = {
  id: string;
  name: string;
  round: number;
  points: number;
  position: number | null;
};

export type ProgressionRound = { round: number; name: string };

export function buildChampionshipProgression(rounds: ProgressionRound[], standings: ProgressionStanding[]) {
  const snapshots = new Map<number, Map<string, ProgressionStanding>>();
  for (const row of standings) {
    let snapshot = snapshots.get(row.round);
    if (!snapshot) {
      snapshot = new Map();
      snapshots.set(row.round, snapshot);
    }
    snapshot.set(row.id, row);
  }

  const entries = new Map<string, ProgressionStanding>();
  const orderedRounds = [...rounds].sort((a, b) => a.round - b.round);
  for (const { round } of orderedRounds) {
    for (const row of snapshots.get(round)?.values() ?? []) entries.set(row.id, row);
  }

  return {
    rounds: orderedRounds,
    series: [...entries.values()]
      .sort((a, b) => b.round - a.round || (a.position ?? Infinity) - (b.position ?? Infinity) || a.name.localeCompare(b.name))
      .map(({ id, name }) => ({
        id, name,
        samples: orderedRounds.map(({ round }, index) => {
          const snapshot = snapshots.get(round);
          const row = snapshot?.get(id);
          if (!snapshot || !row) return null;
          const previousRound = orderedRounds[index - 1]?.round;
          const previous = previousRound === round - 1 ? snapshots.get(previousRound)?.get(id) : undefined;
          const leader = [...snapshot.values()].find(entry => entry.position === 1);
          return {
            points: row.points,
            position: row.position,
            gained: previous ? row.points - previous.points : round === 1 ? row.points : null,
            gap: leader ? leader.points - row.points : null,
          };
        }),
      })),
  };
}

export type ChampionshipProgression = ReturnType<typeof buildChampionshipProgression>;
