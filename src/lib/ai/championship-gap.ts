type Entry = { id: string; name: string; position: number | null; points: number };

function leaders(rows: Entry[]) {
  const leader = rows.find(row => row.position === 1);
  const second = rows.find(row => row.position === 2);
  return leader && second ? { leader, second, gap: leader.points - second.points } : undefined;
}

export function describeGapChange(after: Entry[], before: Entry[], previousRace?: string) {
  const current = leaders(after);
  if (!current) return "The published standings are missing one or both of the top two positions.";
  const earlier = leaders(before);
  const lead = `${current.leader.name} leads ${current.second.name} by **${current.gap} points**.`;
  if (!earlier) return `${lead} APEX has no earlier snapshot to compare with this round.`;
  const comparison = `After the ${previousRace ?? "previous race"}, ${earlier.leader.name} led ${earlier.second.name} by ${earlier.gap} points.`;
  if (earlier.leader.id !== current.leader.id) return `${lead} ${comparison} The championship lead changed hands.`;
  const delta = current.gap - earlier.gap;
  const change = delta === 0 ? "The lead stayed the same." : `The lead ${delta > 0 ? "grew" : "shrank"} by ${Math.abs(delta)} points.`;
  return `${lead} ${comparison} ${change}`;
}
