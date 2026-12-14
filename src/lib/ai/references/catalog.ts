import { normalizeQuestion } from "../racing-question.ts";

export type Reference = {
  publisher: string;
  title: string;
  url: string;
  published: string;
  summary?: string;
};

type CuratedReference = Reference & {
  topic: RegExp;
  seasons?: readonly string[];
  kind: "regulation" | "history" | "statement" | "news";
  interpretation?: string;
};

const references: CuratedReference[] = [
  {
    publisher: "FIA", title: "World Motor Sport Council decision on 2030 power units",
    url: "https://www.fia.com/news/rally-super-licences-and-new-era-v8s-formula-1-confirmed-final-fia-world-motor-sport-council",
    published: "2026-12-10", topic: /\b(?:v8s?|2030 power units?)\b/, seasons: ["2026", "2030"], kind: "news",
    summary: "The FIA confirmed a 2030 power-unit framework based on a turbocharged V8 with hybrid assistance. Its December announcement approves the framework and says detailed regulations will be submitted for approval in June 2027.",
  },
  {
    publisher: "FIA", title: "2026 F1 Sporting Regulations, issue 09",
    url: "https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_b_sporting_-_iss_09_-_2026-10-01.pdf#page=31",
    published: "2026-10-19", topic: /\bparc ferme\b/, seasons: ["2026"], kind: "regulation",
    summary: "In this 2026 issue, parc fermé limits setup changes and parts replacement through separate pre-Sprint and pre-race periods. Specified work and work approved by the Technical Delegate can be allowed. For a particular incident, check the issue and event instructions in force at that round.",
  },
  {
    publisher: "FIA", title: "FIA Insights on parc fermé",
    url: "https://www.fia.com/news/fia-insights-parc-life-how-fias-parc-ferme-regulations-make-sure-car-qualifies-one-races",
    published: "2024-10-23", topic: /\bparc ferme\b/, seasons: ["2024"], kind: "regulation",
    summary: "In its 2024 explainer, the FIA says parc fermé restricts how teams can change the car between qualifying and the race while allowing specified supervised work, including some maintenance and safety repairs.",
  },
  {
    publisher: "Formula 1", title: "FIA decision to remove the fastest-lap point",
    url: "https://www.formula1.com/en/latest/article/fastest-lap-point-to-be-scrapped-in-2025-after-latest-fia-world-motor-sport.4pUjDzWnGRN7KVWENLc1BY",
    published: "2024-10-17", topic: /\b(?:fastest lap (?:bonus|points?)|points? (?:for|awarded for) (?:the )?fastest lap)\b/,
    seasons: ["2024", "2025"], kind: "regulation",
    summary: "The fastest-lap bonus was removed for 2025. In 2024, the driver who set the Grand Prix's fastest lap could earn one point if they finished in the top ten.",
  },
  {
    publisher: "FIA", title: "FIA’s 2026 Formula 1 regulation overview",
    url: "https://www.fia.com/news/f1s-new-era-everything-you-need-to-know-about-how-fia-making-formula-1-more-competitive-more",
    published: "2025-12-17", topic: /\b(?:drs|overtake mode|active aero(?:dynamics)?)\b|\b2026 (?:f1 )?(?:rules|regulations)\b/, seasons: ["2025", "2026"], kind: "regulation",
    summary: "For the 2026 rules, the FIA distinguishes active aerodynamics, which reduce drag on straights, from Overtake Mode, which uses additional electrical energy to help a qualifying following car pass. The overview explains the design change. Check the applicable issue and event directives for activation conditions.",
  },
  {
    publisher: "Formula 1", title: "The first World Championship race at Silverstone",
    url: "https://www.formula1.com/en/latest/article/ten-fascinating-facts-about-the-very-first-f1-race-held-at-silverstone-on.31fH6fHiwjnE5eFpPERxwd",
    published: "2025-05-13", topic: /\b(?:first (?:ever )?(?:world championship|f1|formula 1) race|inaugural .{0,25}(?:race|championship))\b|\b(?:1950.*(?:silverstone|british)|(?:silverstone|british).*1950)\b/, seasons: ["1950"], kind: "history",
    summary: "The first race of the Formula 1 World Championship took place at Silverstone on 13 May 1950. Giuseppe Farina won in an Alfa Romeo.",
  },
  {
    publisher: "Formula 1", title: "How the World Championship began",
    url: "https://www.formula1.com/en/latest/article/why-is-it-called-formula-1-and-12-other-questions-about-the-championships.1GHeel6u4jga6hMpX2eFs1.1GHeel6u4jga6hMpX2eFs1",
    published: "2020-05-13", topic: /\b(?:origins|how did (?:f1|formula 1) (?:start|begin)|before the (?:f1 |formula 1 )?world championship)\b/, kind: "history",
    summary: "International Grand Prix racing came before the World Championship. After the war, the FIA's sporting commission worked on a new Grand Prix formula. The World Championship was announced in 1949 for a first season in 1950.",
  },
  {
    publisher: "McLaren Racing", title: "McLaren’s 2025 Qatar Grand Prix race report",
    url: "https://www.mclaren.com/racing/formula-1/2025/qatar-grand-prix/race-report/",
    published: "2025-11-30", topic: /\b(?:mclaren|stella)\b.*\b(?:qatar|lusail)\b|\b(?:qatar|lusail)\b.*\b(?:mclaren|stella)\b/,
    seasons: ["2025"], kind: "statement",
    summary: "In McLaren’s post-race report, team principal Andrea Stella attributed the missed opportunity to a mistake in judgement during the Safety Car period. The report records that both McLarens stayed out when the Safety Car was deployed.",
    interpretation: "That documents McLaren’s retrospective explanation. It leaves the team’s private forecasts, tyre inventory, and the result of an alternative strategy unverified.",
  },
];

export function questionYears(question: string) {
  return [...new Set(question.match(/\b(?:19|20)\d{2}\b/g) ?? [])];
}

export function referenceIntent(prompt: string) {
  const question = normalizeQuestion(prompt);
  if (/\b(?:what did (?:the )?fia (?:announce|publish)|(?:v8s?|2030 power units?)\b.*\b(?:confirmed|coming|announced|return))\b/.test(question)) return "news";
  if (/\blatest on\b/.test(question) || (/\b(?:latest|recent|today s|current|breaking|this week|today)\b/.test(question) &&
      /\b(?:news|developments?|headlines?|announcements?|updates?|announced)\b/.test(question))) return "news";
  if (/\b(?:what did .+ say|team statements?|documented explanation|press conference|race report|public comments?)\b/.test(question) ||
      /\bwhy did\b.*\b(?:pit|stay out|tyres?|strategy)\b/.test(question)) return "statement";
  if (/\b(?:regulations?|rule changes?|rulebook|article number|fastest lap (?:points?|bonus)|points? (?:for|awarded for) (?:the )?fastest lap)\b/.test(question) ||
      (questionYears(question).length > 0 && /\b(?:parc ferme|drs|overtake mode|active aero(?:dynamics)?)\b/.test(question))) return "regulation";
  if (/\b(?:history|origins|how did (?:f1|formula 1) (?:start|begin)|first ever|first (?:world championship|f1) race|inaugural)\b/.test(question) ||
      /\b1950\b.*\b(?:silverstone|british|world championship)\b|\b(?:silverstone|british)\b.*\b1950\b/.test(question)) return "history";
  return null;
}

export function curatedReferences(prompt: string, kind: ReturnType<typeof referenceIntent>, defaultYear?: string, now = Date.now()) {
  const question = normalizeQuestion(prompt);
  const years = questionYears(question);
  if (!years.length && defaultYear && (kind === "statement" || kind === "regulation")) years.push(defaultYear);
  return references.filter(reference => reference.kind === kind && reference.topic.test(question) &&
    (reference.kind !== "news" || (Date.parse(reference.published) <= now && now - Date.parse(reference.published) <= 45 * 86_400_000)) &&
    (kind === "statement" ? years.length === 1 && Boolean(reference.seasons?.includes(years[0]))
      : !years.length || years.every(year => reference.seasons?.includes(year))))
    .slice(0, 3);
}

const dates = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

function safeMarkdown(text: string) {
  return text.replace(/[\\`*_{}\[\]()<>#+.!|~]/g, "\\$&").replace(/[\r\n]+/g, " ");
}

export function referenceCitation(reference: Reference) {
  const date = dates.format(new Date(reference.published));
  return `[${safeMarkdown(reference.publisher)} · ${safeMarkdown(reference.title)}](<${reference.url}>) · Published ${date}`;
}

export function renderCuratedReferences(matches: ReturnType<typeof curatedReferences>) {
  return matches.map(reference => [
    reference.kind === "statement" ? "**Documented team account**" : "**Verified reference**",
    reference.summary,
    reference.interpretation ? `**Limits of that account**\n\n${reference.interpretation}` : undefined,
    referenceCitation(reference),
  ].filter(Boolean).join("\n\n")).join("\n\n");
}
