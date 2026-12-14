import { geminiConversation, validConversation, type ChatEvent } from "@/lib/ai/conversation";
import { chatEvents, geminiConfig, geminiError, streamGemini } from "@/lib/ai/gemini";

import { latestAiContext, parseAiContext, type AiContext } from "@/lib/ai/context";
import { racingAnswer } from "@/lib/ai/racing-answers";
import { referenceIntent } from "@/lib/ai/references/catalog";
import { retrieveReferences } from "@/lib/ai/references/retrieval";
import { loadSeasonCatalog } from "@/lib/seasons/catalog";

export const maxDuration = 60;
const maxRequestBytes = 80 * 1024;
const responseHeaders = { "Cache-Control": "no-store" };
const streamHeaders = { ...responseHeaders, "Content-Type": "application/x-ndjson; charset=utf-8", "X-Content-Type-Options": "nosniff" };

function lookupResponse(text: string, context?: AiContext) {
  const events: ChatEvent[] = [{ type: "text", text }, { type: "done", grounded: true, context }];
  return new Response(events.map(event => JSON.stringify(event)).join("\n") + "\n", { headers: streamHeaders });
}

function errorResponse(error: string, status: number) {
  return Response.json({ error }, { status, headers: responseHeaders });
}

async function readRequest(request: Request) {
  if (!request.body || Number(request.headers.get("content-length")) > maxRequestBytes) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let json = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxRequestBytes) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      json += decoder.decode(value, { stream: true });
    }
    return JSON.parse(json + decoder.decode()) as unknown;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return errorResponse("Send a JSON conversation.", 415);
  }
  const body = await readRequest(request);
  if (!body || typeof body !== "object" || !("messages" in body) || !validConversation(body.messages)) {
    return errorResponse("The conversation is invalid or exceeds the input limit.", 400);
  }

  const selectedSeason = "season" in body && typeof body.season === "string" && /^\d{4}$/.test(body.season) ? body.season : undefined;
  const question = body.messages[body.messages.length - 1].content;
  const postedPage = "pageContext" in body ? parseAiContext(body.pageContext) : undefined;
  const page = postedPage?.season ? {
    season: postedPage.season, race: postedPage.race, driver: postedPage.driver, constructorId: postedPage.constructorId,
  } : undefined;
  const prior = latestAiContext(body.messages) ?? ("threadContext" in body ? parseAiContext(body.threadContext) : undefined);

  const reference = referenceIntent(question);
  if (reference) {
    try {
      const currentContext = prior ?? page;
      const refersToRace = /\b(?:here|there|this (?:race|weekend)|that (?:race|weekend))\b/i.test(question) || Boolean(prior?.race);
      const refersToTeam = /\b(?:the team|this team|that team)\b/i.test(question);
      let context = "";
      if (reference === "statement" && currentContext?.season &&
          (refersToRace && currentContext.race || refersToTeam && currentContext.constructorId)) {
        const catalog = await loadSeasonCatalog().catch(() => null);
        const season = catalog?.seasons.find(option => option.id === currentContext.season);
        const race = refersToRace ? season?.races.find(option => option.id === currentContext.race)?.name : undefined;
        const team = refersToTeam ? season?.teams.find(option => option.id === currentContext.constructorId)?.name : undefined;
        context = [race, team].filter(Boolean).join(" ");
      }
      const answer = await retrieveReferences(question, { year: currentContext?.season, context });
      if (answer) return lookupResponse(answer, currentContext);
    } catch {
      return lookupResponse("APEX couldn’t check the approved external references right now. Try again shortly.");
    }
  }
  try {
    const answer = await racingAnswer(question, { page, prior, selected: selectedSeason });
    if (answer) return lookupResponse(answer.text, answer.context);
    if (reference === "history") return lookupResponse("I couldn’t verify that in APEX’s approved historical references. External lookup covers selected sources, so I don’t have a reliable citation for this question.");
  } catch {
    return lookupResponse("APEX couldn’t load the race data for that question. Try again shortly.");
  }

  const config = geminiConfig();
  if (!config) return errorResponse("Gemini’s API key or free-tier model is not configured.", 503);

  const stop = new AbortController();
  const deadline = AbortSignal.timeout(50_000);
  const signal = AbortSignal.any([request.signal, deadline, stop.signal]);
  try {
    const events = chatEvents(await streamGemini(config, geminiConversation(body.messages), signal));
    const encoder = new TextEncoder();
    const encode = (event: ChatEvent) => encoder.encode(`${JSON.stringify(event)}\n`);
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          const { done, value } = await events.next();
          if (done) controller.close();
          else controller.enqueue(encode(value));
        } catch (error) {
          controller.enqueue(encode({ type: "error", message: geminiError(error, deadline.aborted).message }));
          controller.close();
        }
      },
      async cancel() {
        stop.abort();
        await events.return(undefined).catch(() => undefined);
      },
    });
    return new Response(stream, { headers: streamHeaders });
  } catch (error) {
    const failure = geminiError(error, deadline.aborted);
    return errorResponse(failure.message, failure.status);
  }
}
