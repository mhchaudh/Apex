import "server-only";

import type { ScheduledSession } from "@/data/seasons";
import { GoogleGenAI } from "@google/genai";
import { unstable_cache } from "next/cache";
import { geminiConfig } from "@/lib/ai/gemini";
import type { RacePreviewData } from "./data";
import { racePreviewVersion } from "./version";

type PreviewAnalysis = { overview: string; strategy: string };
type Signals = {
  circuitAngle: string | null;
  sprint: boolean;
  recentForm: "unavailable" | "repeat contender in the podium sample" | "podiums spread across drivers";
  priorVenuePodiumAvailable: boolean;
  championshipContextAvailable: boolean;
  watchRainContingency: boolean;
};

const schema = {
  type: "object", properties: { overview: { type: "string" }, strategy: { type: "string" } },
  required: ["overview", "strategy"], additionalProperties: false,
};

function isAnalysis(value: unknown): value is PreviewAnalysis {
  if (!value || typeof value !== "object" || !("overview" in value) || !("strategy" in value)) return false;
  return [value.overview, value.strategy].every(text => typeof text === "string" && text.trim().length >= 10 &&
    text.length <= 650 && !/[\d<>\[\]]|https?:/i.test(text));
}

const cachedAnalysis = unstable_cache(async (_version: string, model: string, signals: Signals) => {
  const config = geminiConfig();
  if (!config || model !== config.model) throw new Error("Gemini unavailable");
  const sdk = new GoogleGenAI({ apiKey: config.apiKey, vertexai: false, httpOptions: { retryOptions: { attempts: 1 } } });
  const reply = await sdk.models.generateContent({
    model,
    contents: JSON.stringify(signals),
    config: {
      systemInstruction: [
        "Write an original Formula 1 pre-race briefing using only the provided editorial signals.",
        "Return two short paragraphs as JSON: overview and strategy. Explain what to watch and one or two plausible trade-offs.",
        "Signals describe which supporting data will be displayed separately. If a recent form pattern is supplied, use it as a question to watch, without identifying a contender or asserting a trend will continue. Never invent or name a circuit, team, driver, statistic, forecast, tyre allocation, rule, or incident.",
        "A true rain contingency flag means discuss how rain could affect decisions, without stating that rain will occur.",
        "Use conditional language for all outcomes. No numbers, citations, URLs, Markdown or headings.",
      ].join(" "),
      responseMimeType: "application/json", responseJsonSchema: schema,
      maxOutputTokens: 650, abortSignal: AbortSignal.timeout(20_000),
    },
  });
  const analysis: unknown = JSON.parse(reply.text ?? "");
  if (!isAnalysis(analysis)) throw new Error("Invalid strategy preview");
  return { ...analysis, generatedAt: new Date().toISOString() };
}, ["race-preview-analysis-v1"]);

const inFlight = new Map<string, ReturnType<typeof cachedAnalysis>>();

export async function generateRacePreview(seasonId: string, raceId: string, schedule: ScheduledSession[], data: RacePreviewData) {
  const config = geminiConfig();
  if (!config) return null;
  const version = racePreviewVersion(seasonId, raceId, schedule, data);
  const key = `${config.model}:${version}`;
  const existing = inFlight.get(key);
  if (existing) return existing.catch(() => null);

  // Only these editorial signals leave APEX. Raw provider records stay in the factual panel.
  const signals: Signals = {
    circuitAngle: data.angle,
    sprint: data.sprint,
    recentForm: !data.form.races.length ? "unavailable"
      : data.form.drivers.some(([, count]) => count > 1) ? "repeat contender in the podium sample" : "podiums spread across drivers",
    priorVenuePodiumAvailable: data.history !== null,
    championshipContextAvailable: Boolean(data.standings?.drivers.length || data.standings?.constructors.length),
    watchRainContingency: data.forecast.sessions.some(session => (session.precipitation ?? 0) >= 40),
  };
  const pending = cachedAnalysis(version, config.model, signals);
  inFlight.set(key, pending);
  try {
    return await pending;
  } catch {
    return null;
  } finally {
    inFlight.delete(key);
  }
}

export type RacePreviewAnalysis = NonNullable<Awaited<ReturnType<typeof generateRacePreview>>>;
