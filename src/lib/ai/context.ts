import type { Race, SeasonCatalog, SeasonView } from "../../data/seasons.ts";
import { completedRounds } from "../../data/standings.ts";
import { containsName, isStrategyReasoning, normalizeQuestion, raceMatches, racingIntent } from "./racing-question.ts";

export type ContextIntent = NonNullable<ReturnType<typeof racingIntent>> | "schedule" | "profile" | "season" | "timeline" | "weather" | "tyres" | "race-detail" | "strategy";
export type AiContext = {
  season?: string;
  race?: string;
  driver?: string;
  constructorId?: string;
  intent?: ContextIntent;
  session?: string;
  championship?: "drivers" | "constructors" | "both";
  championshipChange?: boolean;
  clarification?: string;
};

const sessionKinds = new Set(["race", "qualifying", "sprint", "sprintQualifying", "practice1", "practice2", "practice3"]);
const intents = new Set(["results", "standings", "laps", "pits", "timeline", "schedule", "profile", "season", "weather", "tyres", "race-detail", "strategy"]);

export function parseAiContext(value: unknown): AiContext | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const fields = Object.fromEntries(Object.entries(value));
  const id = (item: unknown) => typeof item === "string" && /^[a-z0-9_-]{1,80}$/i.test(item) ? item : undefined;
  const season = id(fields.season);
  const race = id(fields.race);
  const driver = id(fields.driver);
  const constructorId = id(fields.constructorId);
  const intent = typeof fields.intent === "string" && intents.has(fields.intent) ? fields.intent as ContextIntent : undefined;
  const championship = fields.championship === "drivers" || fields.championship === "constructors" || fields.championship === "both" ? fields.championship : undefined;
  const session = typeof fields.session === "string" && sessionKinds.has(fields.session) ? fields.session : undefined;
  const clarification = typeof fields.clarification === "string" && fields.clarification.length <= 500 ? fields.clarification : undefined;
  return {
    season: season && /^\d{4}$/.test(season) ? season : undefined, race, driver, constructorId, intent, session, championship, championshipChange: fields.championshipChange === true || undefined, clarification,
  };
}

export function intelligenceHref(context: AiContext) {
  const query = new URLSearchParams();
  for (const key of ["season", "race", "driver", "constructorId"] as const) {
    const value = context[key];
    if (value) query.set(key, value);
  }
  return `/ai?${query}`;
}

export function intelligenceHrefFromPage(pathname: string) {
  const parts = pathname.split("/");
  const [, section, season, entry, constructor] = parts;
  if (!season || !/^\d{4}$/.test(season)) return "/ai";
  const context = parseAiContext({
    season,
    race: parts.length === 4 && section === "calendar" ? entry : undefined,
    driver: parts.length === 4 && section === "grid" ? entry : undefined,
    constructorId: parts.length === 5 && section === "standings" && entry === "constructors" ? constructor : undefined,
  });
  return context && (context.race || context.driver || context.constructorId) ? intelligenceHref(context) : "/ai";
}

const aliases: Record<string, readonly string[]> = {
  max_verstappen: ["Max", "VER", "Verstappen"],
  norris: ["Lando", "NOR", "Norris"],
  hamilton: ["Lewis", "HAM", "Hamilton"],
  leclerc: ["Charles", "LEC", "Leclerc"],
  piastri: ["Oscar", "PIA", "Piastri"],
  russell: ["George", "RUS", "Russell"],
  antonelli: ["Kimi", "ANT", "Antonelli"],
  alonso: ["Fernando", "ALO", "Alonso"],
  sainz: ["Carlos", "SAI", "Sainz"],
};

function driverAliases(question: string, id: string) {
  return aliases[id]?.some(alias => containsName(question, alias) &&
    (alias !== "Max" || !/\bmax (?:speed|speedtrap|power|throttle)\b/.test(question)));
}

export function matchDriverNames<T extends { name: string; id?: string }>(question: string, drivers: T[]) {
  const full = drivers.filter(driver => containsName(question, driver.name));
  const remaining = full.reduce((text, driver) => text.replace(` ${normalizeQuestion(driver.name)} `, " "), ` ${question} `);
  const short = drivers.filter(driver => {
    if (full.includes(driver)) return false;
    const surname = driver.name.split(" ").at(-1) ?? "";
    const knownId = driver.id ?? Object.keys(aliases).find(id =>
      aliases[id].some(alias => alias.length > 3 && normalizeQuestion(alias) === normalizeQuestion(surname)));
    return containsName(remaining, surname) || Boolean(knownId && driverAliases(remaining, knownId));
  });
  return [...full, ...short];
}

const latestRace = /\b(?:latest (?:completed )?(?:race|grand prix|gp)|last (?:completed )?(?:race|grand prix|gp)|most recent (?:completed )?(?:race|grand prix|gp))\b/;
const nextRace = /\b(?:upcoming|next) (?:race|grand prix|gp|weekend)\b/;
const ongoing = /\b(?:ongoing|current|this) (?:race|grand prix|gp|weekend|session)\b|\b(?:live (?:results|timing)|right now|happening now)\b/;
const currentSeason = /\b(?:this|current|active) (?:season|championship)\b/;
const previousSeason = /\b(?:last|previous) (?:season|championship|year)\b/;

const timelineQuestion = /\b(?:turning points?|key (?:moments?|events?)|race timeline|race highlights|safety car|red flags?|restarts?|penalt(?:y|ies)|lead changes?|took the lead|was .* penalized|what happened)\b/;
const weatherQuestion = /\b(?:weather|rain(?:ed|ing|fall)?|track temperature|air temperature|wet or dry)\b/;
const tyreQuestion = /\b(?:tyre strategy|stints?|(?:tyres?|compounds?) (?:did|were|used)|(?:start|finish|run|pit) on (?:what|which|the|softs?|mediums?|hards?))\b/;
const generalQuestion = /^(?:and )?(?:what (?:is|are) (?:a |an |the |f1 )|what does .+ mean|how (?:do|does) |why do )/;
const driverChampionship = /\b(?:drivers?|wdc)\b/;
const constructorChampionship = /\b(?:con(?:s)?tructors?|teams?|wcc)\b/;
const gapQuestion = /\b(?:gaps?|lead (?:change|grew|shrank)|(?:change|changed|affect|affected|impact) .*championship)\b/;
const raceReference = /\b(?:(?:19|20)\d{2}|race|grand prix|gp|weekend|round)\b/;

export function latestAiContext(messages: readonly { context?: unknown }[]) {
  for (let index = messages.length - 1; index >= 0; index--) {
    const context = parseAiContext(messages[index].context);
    if (context && (context.season || context.race || context.driver || context.constructorId || context.clarification)) return context;
  }
}

function referencesPrior(question: string) {
  return /^(?:and|what about|how about|instead)\b|\b(?:there|that (?:race|weekend|season|driver|team)|same (?:race|weekend|season|driver|team)|he|she|him|her|his|they|them|their)\b/.test(question)
    || /^(?:19|20)\d{2}$/.test(question);
}

export function contextIntent(prompt: string, page?: AiContext, prior?: AiContext): ContextIntent | null {
  const question = normalizeQuestion(prompt);
  if (/^(?:what (?:is|was) |which (?:year|season) (?:is|was) )?(?:the )?(?:current|last|previous|this) (?:season|championship)$/.test(question)) return "season";
  const scoped = Boolean(page?.race || prior?.race || raceReference.test(question));
  if (prior?.intent === "standings" && (driverChampionship.test(question) || constructorChampionship.test(question)) &&
      /^(?:i (?:said|meant|asked)|(?:show |include )?both|(?:the )?drivers? and|(?:the )?constructors? and)\b/.test(question)) return "standings";
  if (/\bchampionship\b/.test(question) && gapQuestion.test(question)) return "standings";
  if (scoped && isStrategyReasoning(prompt)) return "strategy";
  if (generalQuestion.test(question) && !ongoing.test(question) && !nextRace.test(question) && !latestRace.test(question) &&
      !(scoped && weatherQuestion.test(question)) && !/\b(?:here|there|this (?:race|weekend)|that (?:race|weekend)|(?:19|20)\d{2})\b/.test(question)
      && !/\b(?:fastest|quickest|results?|standings)\b/.test(question)) return null;
  if (scoped && weatherQuestion.test(question)) return "weather";
  if (scoped && timelineQuestion.test(question)) return "timeline";
  if (scoped && tyreQuestion.test(question)) return "tyres";
  const direct = racingIntent(question);
  if (direct) return direct;
  if (scoped && /\b(?:qualif(?:y|ied|ying)|sprint|fp[123]|practice [123])\b/.test(question) &&
      !/\b(?:when|schedule|what time|format)\b/.test(question)) return "results";
  if (/\b(?:who s|who is|who) (?:leading|leads) (?:this|the current) season\b/.test(question)) return "standings";
  if (/\b(?:how|where) did .+ (?:do|place|qualify)\b/.test(question)) return "results";
  if (/\b(?:when (?:is|does)|what time|schedule)\b/.test(question) && /\b(?:grand prix|gp|round|qualifying|sprint|practice)\b/.test(question)) return "schedule";
  if (nextRace.test(question) || latestRace.test(question) || ongoing.test(question) &&
      (!(page?.race || prior?.race) || !/\bthis (?:race|grand prix|gp|weekend)\b/.test(question))) return "schedule";
  if (/\b(?:stats|statistics|wins|poles|podiums|championship points)\b/.test(question) &&
      (page?.driver || page?.constructorId || prior?.driver || prior?.constructorId ||
        /\b(?:19|20)\d{2}\b/.test(question) || Object.keys(aliases).some(id => driverAliases(question, id)))) return "profile";
  if (scoped && /\b(?:describe|summari[sz]e|recap|overview)\b/.test(question) && raceReference.test(question)) return "timeline";
  if (scoped && /\b(?:this|that|same) (?:race|weekend)\b|\b(?:happened|did|was|were) (?:it |they )?.+ (?:there|on lap \d+)\b/.test(question)) return "race-detail";
  const shortFollowUp = /^(?:what about|how about|and|instead) [a-z0-9 ]{1,40}$/.test(question) &&
    !/\b(?:who|what|when|where|why|how|did|does|was|were|is|are)\b/.test(question.replace(/^(?:what|how) about /, ""));
  if (prior?.intent && (prior.clarification && question.split(" ").length <= 4 ||
      /^(?:19|20)\d{2}$/.test(question) || shortFollowUp)) return prior.intent;
  if (scoped && referencesPrior(question)) return "race-detail";
  if ((page?.driver || page?.constructorId) && /\b(?:tell me about|how (?:is|are|did)|team|driver)\b/.test(question)) return "profile";
  if (page?.race && /\b(?:who won|schedule|when|this race|this weekend|sessions?)\b/.test(question)) return "schedule";
  return null;
}

type Resolved = { season: SeasonView; race?: Race; context: AiContext; question: string };
type Clarify = { message: string; context: AiContext };

export function resolveAiContext(catalog: SeasonCatalog, prompt: string, intent: ContextIntent, options: {
  page?: AiContext;
  prior?: AiContext;
  selected?: string;
} = {}): Resolved | Clarify {
  const fragment = normalizeQuestion(prompt);
  const { page, prior } = options;
  const followUp = referencesPrior(fragment) || Boolean(prior?.clarification && fragment.split(" ").length <= 4)
    || Boolean(prior?.race && !/\b(?:season|year|(?:19|20)\d{2})\b/.test(fragment)
      && !latestRace.test(fragment) && !nextRace.test(fragment) && (!ongoing.test(fragment) || /\bthis (?:race|grand prix|gp|weekend)\b/.test(fragment)));
  const question = followUp && prior?.clarification ? `${fragment} ${prior.clarification}` : fragment;
  const inherited = followUp ? prior : undefined;
  const seasons = catalog.seasons.filter(item => item.source === "f1").toSorted((a, b) => Number(b.id) - Number(a.id));
  const primary = seasons.find(item => item.id === catalog.primaryId);
  const seasonById = (id?: string) => seasons.find(item => item.id === id);
  const year = /\b(?:19|20)\d{2}\b/.exec(question)?.[0];
  const relative = previousSeason.test(question) ? seasons.find(item => primary && Number(item.id) < Number(primary.id) && item.phase !== "upcoming")
    : currentSeason.test(question) ? primary : undefined;
  const explicit = Boolean(year || currentSeason.test(question) || previousSeason.test(question));
  const temporal = nextRace.test(question) ? "next" : ongoing.test(question) ? "ongoing" : latestRace.test(question) ? "latest" : null;
  const baseSeason = year ? seasonById(year) : relative ?? seasonById(inherited?.season) ?? seasonById(page?.season);
  const driversRequested = driverChampionship.test(question);
  const constructorsRequested = constructorChampionship.test(question);
  const championship = driversRequested && constructorsRequested || /\bboth\b/.test(question) && prior?.intent === "standings" ? "both"
    : constructorsRequested ? "constructors" : driversRequested ? "drivers" : inherited?.championship;
  const championshipChange = intent === "standings" && (gapQuestion.test(question) ||
    inherited?.intent === "standings" && inherited.championshipChange) || undefined;
  const pending = (message: string, context: AiContext = {}): Clarify => ({
    message, context: { intent, championship, championshipChange, ...context, clarification: question.slice(0, 500) },
  });

  if (explicit && (year ? !baseSeason : !relative)) {
    return pending(`APEX doesn’t have that season’s data. Available seasons: ${seasons.map(item => item.id).join(", ")}.`);
  }

  const namedRaces = (baseSeason ? [baseSeason] : seasons).flatMap(season =>
    raceMatches(question, season.races).map(race => ({ season, race })));
  if (namedRaces.length > 1) {
    return pending(`Which Grand Prix did you mean? ${namedRaces.slice(0, 6).map(({ season, race }) => `${season.id} ${race.name}`).join(" or ")}?`);
  }

  let race: Race | undefined = namedRaces[0]?.race;
  let season = namedRaces[0]?.season ?? baseSeason ?? seasonById(options.selected) ?? primary;
  if (!race && temporal === "ongoing" && /\bthis (?:race|grand prix|gp|weekend)\b/.test(fragment) && baseSeason) {
    race = baseSeason.races.find(item => item.id === (inherited?.race ?? page?.race));
  }
  if (!race && temporal) {
    const scope = explicit && season ? [season] : seasons;
    const ordered = temporal === "next" ? [...scope].reverse() : scope;
    for (const candidate of ordered) {
      const match = temporal === "latest" ? completedRounds(candidate.races)[0]
        : candidate.races.find(item => item.status === (temporal === "next" ? "upcoming" : "in-progress"));
      if (match) {
        season = candidate;
        race = match;
        break;
      }
    }
    if (!race) {
      return pending(temporal === "ongoing" ? "There’s no ongoing Grand Prix weekend in the available calendar. APEX has no live timing."
        : temporal === "next" ? "APEX has no published upcoming Grand Prix in that calendar."
          : "APEX has no completed Grand Prix in that season yet.");
    }
  }
  if (!season) return pending("Which season should I use?");
  if (!race && !/\b(?:round \d+|at (?!the (?:start|end)|(?:lap|turn|corner) \d+|the time))/.test(fragment)) {
    const raceId = inherited?.race ?? page?.race;
    race = season.races.find(item => item.id === raceId);
    const lastVenue = explicit && prior?.race ? seasonById(prior.season)?.races.find(item => item.id === prior.race) : undefined;
    if (!race && lastVenue) {
      const sameVenue = season.races.filter(item => normalizeQuestion(item.name) === normalizeQuestion(lastVenue.name));
      if (sameVenue.length === 1) race = sameVenue[0];
    }
    if (!race && intent === "standings") race = completedRounds(season.races)[0];
  }

  const directory = Array.from(new Map(seasons.flatMap(item => item.drivers).map(driver => [driver.id, driver])).values());
  const driverMatches = matchDriverNames(fragment, directory);
  if (driverMatches.length > 1) return pending(`Which driver did you mean? ${driverMatches.map(item => item.name).join(" or ")}?`, { season: season.id, race: race?.id });
  const requestedDriver = driverMatches[0]?.id ?? (followUp && !/^(?:who|which driver)\b/.test(fragment) ? inherited?.driver : undefined)
    ?? (!/\b(?:who|podium|all drivers|constructors)\b/.test(fragment) ? page?.driver : undefined);
  const driver = season.drivers.find(item => item.id === requestedDriver) ?? directory.find(item => item.id === requestedDriver);
  const constructorMatches = season.teams.filter(item => containsName(fragment, item.name));
  const constructorId = constructorMatches.length === 1 ? constructorMatches[0].id
    : (followUp ? inherited?.constructorId : undefined) ?? page?.constructorId;
  const practice = /\b(?:fp|practice )(1|2|3)\b/.exec(fragment)?.[1];
  const session = /\bsprint qualifying\b/.test(fragment) ? "sprintQualifying" : /\bqualif(?:y|ied|ying)\b/.test(fragment) ? "qualifying"
    : /\bsprint\b/.test(fragment) ? "sprint" : practice ? `practice${practice}`
      : /\b(?:main race|grand prix itself|the race instead)\b/.test(fragment) ? "race" : inherited?.session;
  const context: AiContext = { season: season.id, race: race?.id, driver: driver?.id, constructorId, intent, session, championship, championshipChange };
  const namedQuery = /\b(?:did|does) .+ (?:finish|win|pit|do|place)\b|\b\w+ s (?:lap time|fastest lap|pit stop)\b/.test(fragment);
  const unrecognizedFollowUp = !["timeline", "weather", "tyres", "race-detail"].includes(intent) && !namedRaces.length && !year && /^(?:what about|how about|and) [a-z][a-z -]{1,35}$/.test(fragment) &&
    !/\b(?:race|weekend|season|time|lap|pit|podium|standings|results?|wins|points|there|qualifying|sprint|practice|constructors|drivers)\b/.test(fragment);
  if ((namedQuery || unrecognizedFollowUp) && !driverMatches.length && !constructorMatches.length &&
      (unrecognizedFollowUp || !/\b(?:he|she|they|his|her|their|team|driver)\b/.test(fragment)) && !page?.driver) {
    return pending("Which driver or constructor did you mean?", { ...context, driver: undefined, constructorId: undefined });
  }
  if (intent !== "profile" && intent !== "season" && !race) {
    return pending("Which Grand Prix should I look up? Give me its name or round number and season.", context);
  }
  if ((intent === "profile" || /\b(?:did|does) .+ (?:finish|win|pit)\b/.test(fragment)) && !driver && !constructorId) {
    return pending("Which driver or constructor did you mean?", context);
  }
  return { season, race, context, question };
}
