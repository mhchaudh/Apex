import type { Race } from "../../data/seasons.ts";

export function normalizeQuestion(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim();
}

export function containsName(question: string, name: string) {
  const normalized = normalizeQuestion(name);
  return normalized.length > 1 && ` ${question} `.includes(` ${normalized} `);
}

const circuitAliases: Record<string, string[]> = {
  "british grand prix": ["Silverstone", "Great Britain", "British GP"],
  "belgian grand prix": ["Spa", "Belgium", "Belgian GP"],
  "italian grand prix": ["Monza", "Italian GP"],
  "japanese grand prix": ["Suzuka", "Japanese GP"],
  "australian grand prix": ["Melbourne", "Australian GP"],
};

export function raceMatches(question: string, races: Race[]) {
  const round = /\b(?:round\s*|r)(\d{1,2})\b/.exec(question);
  if (round) return races.filter(race => race.round === Number(round[1]));
  return races.filter(race => {
    const name = normalizeQuestion(race.name);
    const aliases = circuitAliases[name] ?? [];
    return [race.name, name.replace(/ grand prix$/, ""), race.circuit, race.location, ...aliases]
      .some(value => containsName(question, value));
  });
}

export function racingIntent(question: string) {
  const rules = /\b(?:undercut|overcut|parc ferme|qualifying format|sprint format|tyre compounds?|mandatory pit stops?|fastest lap (?:bonus|points?)|points? (?:for|awarded for) (?:the )?fastest lap)\b/;
  if (rules.test(question) && /\b(?:explain|compare|what|why|how|does|did|was|is|are|can|could|difference)\b/.test(question)) return null;
  if (/^(?:how (?:do|does|is|are|can|should)|what (?:is|are|does|do) (?:a |an |the )?(?:pit stops?|lap times?|standings|podium|fastest lap)\b)/
    .test(question) && !/\b(?:20\d\d|at|round|latest|last)\b/.test(question)) return null;
  if (/\b(?:pit stops?|pit lane|pitstops?|pit times?|pitted|when did .+ pit)\b/.test(question)) return "pits";
  if (/\b(?:fastest laps?|lap times?|quickest laps?)\b/.test(question)) return "laps";
  if (/\b(?:how many points|standings|championship (?:leader|positions?|table|points)|(?:leads?|leading|leader of|won) (?:the )?(?:world |drivers? |constructors? )?(?:championship|wdc|wcc)|(?:drivers?|constructors?) (?:championship|points))\b/.test(question)) return "standings";
  if (asksForGridGains(question)) return "results";
  if (/\b(?:who won|who finished|which driver won|podium|race results?|race winners?|finishing order|(?:did|was) .* win|(?:where|how) did .* finish|finished (?:first|second|third))\b/.test(question)) return "results";
  return null;
}

export function asksForGridGains(question: string) {
  return /\b(?:gained|made up|picked up) (?:the )?most (?:places|positions)\b|\b(?:most|biggest) (?:grid gains?|(?:places|positions) gained)\b/.test(question);
}

export function asksForPodium(question: string) {
  return /\bpodium\b/.test(question);
}

export function bestGridGains<T extends { position: number | null; grid: number | null; classification: string }>(rows: T[]) {
  const gains = rows.flatMap(row => {
    const { position, grid, classification } = row;
    return position !== null && position > 0 && grid !== null && grid > position && /^\d+$/.test(classification)
      ? [{ row, grid, position, gained: grid - position }] : [];
  });
  const best = Math.max(0, ...gains.map(result => result.gained));
  return gains.filter(result => result.gained === best);
}

export function isStrategyReasoning(question: string) {
  const asksWhy = /\bwhy (?:did|was|were)\b/i.test(question);
  const raceDecision = /\b(?:undercut|overcut|pace|pit(?:ted|ting)?|stints?|switch|choose|stay out)\b/i.test(question);
  const alternative = /\b(?:would|could)\b.*\bhave\b|\bwhat if\b.*\b(?:had|pitted|switched)\b|\bcounterfactual\b/i.test(question) &&
    /\b(?:tyres?|compounds?|softs?|mediums?|hards?|undercut|overcut|pit(?:ted|ting)?|stops?|stints?)\b/i.test(question);
  return (asksWhy && raceDecision) || alternative;
}
