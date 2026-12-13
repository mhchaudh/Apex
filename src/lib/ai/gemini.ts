import "server-only";

import { ApiError, GoogleGenAI } from "@google/genai";
import { maxReplyLength, type ChatEvent, type ChatMessage } from "./conversation";

const defaultModel = "gemini-3.5-flash-lite";
const freeModels = new Set([defaultModel, "gemini-3.1-flash-lite"]);
const systemInstruction = [
  "You are APEX Intelligence, a concise Formula 1 assistant.",
  "Help with F1 rules, strategy, terminology, and historical context. Use clear Markdown when helpful.",
  "You have no live data, browsing, database access, or tools. Explain that limitation when it matters.",
  "Do not invent results, sources, race data, or telemetry. Acknowledge uncertainty about recent facts.",
].join(" ");

export function geminiConfig() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || defaultModel;
  return apiKey && freeModels.has(model) ? { apiKey, model } : null;
}

export function geminiError(error: unknown, timedOut: boolean) {
  if (timedOut) return { status: 504, message: "Gemini took too long to respond. Try again." };
  if (error instanceof ApiError && error.status === 429) {
    return { status: 429, message: "Gemini’s free quota has been reached. Try again after the limit resets." };
  }
  if (error instanceof ApiError && [400, 401, 403, 404].includes(error.status)) {
    return { status: 503, message: "Gemini rejected the request. Check the API key, model, and Free-tier project in Google AI Studio." };
  }
  return { status: 502, message: "Gemini is temporarily unavailable. Try again." };
}

export async function streamGemini(config: NonNullable<ReturnType<typeof geminiConfig>>, messages: ChatMessage[], signal: AbortSignal) {
  const client = new GoogleGenAI({ apiKey: config.apiKey, vertexai: false, httpOptions: { retryOptions: { attempts: 1 } } });
  return client.models.generateContentStream({
    model: config.model,
    contents: messages.map(({ role, content }) => ({ role: role === "assistant" ? "model" : "user", parts: [{ text: content }] })),
    config: { systemInstruction, maxOutputTokens: 1536, abortSignal: signal },
  });
}

export async function* chatEvents(
  chunks: AsyncIterable<{ text?: string; candidates?: { finishReason?: string }[] }>,
): AsyncGenerator<ChatEvent> {
  let length = 0;
  let finish: string | undefined;
  for await (const chunk of chunks) {
    finish = chunk.candidates?.[0]?.finishReason ?? finish;
    const text = chunk.text?.slice(0, maxReplyLength - length);
    if (text) {
      length += text.length;
      yield { type: "text", text };
      if (length >= maxReplyLength) break;
    }
  }
  if (!length || finish && finish !== "STOP" && finish !== "MAX_TOKENS") {
    yield { type: "error", message: "Gemini couldn’t provide a complete response. Try rephrasing your question." };
    return;
  }
  yield { type: "done" };
}
