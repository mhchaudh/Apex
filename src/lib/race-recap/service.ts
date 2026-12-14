import "server-only";

import { GoogleGenAI } from "@google/genai";
import { geminiConfig } from "@/lib/ai/gemini";
import { withDatabase } from "@/lib/db/connection";
import { claimRecap, finishRecap, readCachedRecap, readRecapEvidence, recapSyncState, recapVersion } from "./store";
import { buildRaceRecap } from "./summary";
import type { RecapResponse } from "./types";

type Key = { season: number; round: number };

function isSerializationFailure(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if ("code" in error && error.code === "40001") return true;
  return error.cause instanceof Error && "code" in error.cause && error.cause.code === "40001";
}

export async function raceRecapStatus(key: Key): Promise<RecapResponse> {
  if (!process.env.DATABASE_URL) return { status: "unavailable" };
  return withDatabase(async db => {
    const state = await recapSyncState(db, key);
    if (!state) return { status: "waiting" };
    const saved = await readCachedRecap(db, key);
    if (!saved?.body) return { status: "ready", syncedAt: state.syncedAt };
    const version = await recapVersion(db, key, state.sessionId);
    return {
      status: version === saved.dataVersion ? "current" : "outdated",
      recap: saved.body, generatedAt: saved.generatedAt, syncedAt: state.syncedAt,
    };
  });
}

async function interpretation(signals: NonNullable<ReturnType<typeof buildRaceRecap>>["signals"], signal: AbortSignal) {
  const config = geminiConfig();
  if (!config) return null;
  // Provider records stay in APEX. Gemini receives only the editorial signals.
  const client = new GoogleGenAI({ apiKey: config.apiKey, vertexai: false, httpOptions: { retryOptions: { attempts: 1 } } });
  const response = await client.models.generateContent({
    model: config.model, contents: JSON.stringify(signals),
    config: {
      systemInstruction: "Write two concise sentences of Formula 1 strategy interpretation based on the editorial signals. Use conditional language and discuss only those signals that are true. If none are true, say there is insufficient evidence to infer a strategy advantage. No names, numbers, invented events, private team reasoning, source claims, formatting, or URLs. The verified facts are presented separately.",
      maxOutputTokens: 300, abortSignal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
    },
  });
  const text = response.text?.trim();
  return text && text.length <= 550 && !/[\d<>\[\]]|https?:/i.test(text) ? text : null;
}

export async function generateRaceRecap(key: Key, signal: AbortSignal): Promise<RecapResponse> {
  if (!process.env.DATABASE_URL) return { status: "unavailable" };
  const preparation = await withDatabase(db => db.transaction(async tx => {
    const state = await recapSyncState(tx, key);
    if (!state) return { response: { status: "waiting" } as RecapResponse };
    const version = await recapVersion(tx, key, state.sessionId);
    if (!version) return { response: { status: "waiting" } as RecapResponse };
    const saved = await readCachedRecap(tx, key);
    if (saved?.body && saved.dataVersion === version) {
      return { response: { status: "current", recap: saved.body, generatedAt: saved.generatedAt, syncedAt: state.syncedAt } as RecapResponse };
    }
    const lease = await claimRecap(tx, key, version);
    if (!lease) return { response: { status: "busy" } as RecapResponse };
    const evidence = await readRecapEvidence(tx, key, state.sessionId);
    return { state, version, lease, evidence };
  }, { isolationLevel: "repeatable read" })).catch((error: unknown) => {
    if (isSerializationFailure(error)) return { response: { status: "busy" } as RecapResponse };
    throw error;
  });

  if (preparation.response) return preparation.response;
  const { state, version, lease, evidence } = preparation;
  try {
    const built = buildRaceRecap(evidence, key.season, key.round, state.name);
    if (!built) return { status: "waiting" };
    const analysis = await interpretation(built.signals, signal).catch(() => null);
    if (!analysis) return { status: "unavailable", recap: built.recap, syncedAt: state.syncedAt };
    const recap = { ...built.recap, interpretation: analysis };
    return await withDatabase(async db => {
      const latest = await recapVersion(db, key, state.sessionId);
      if (latest !== version) return { status: "outdated", recap, syncedAt: state.syncedAt };
      const saved = await finishRecap(db, key, lease, { version, recap });
      return saved ? { status: "current", recap, generatedAt: saved.generatedAt, syncedAt: state.syncedAt } : { status: "busy" };
    });
  } finally {
    await withDatabase(db => finishRecap(db, key, lease)).catch(() => undefined);
  }
}
