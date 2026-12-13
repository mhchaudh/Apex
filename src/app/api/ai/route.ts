import { validConversation, type ChatEvent } from "@/lib/ai/conversation";
import { chatEvents, geminiConfig, geminiError, streamGemini } from "@/lib/ai/gemini";

export const maxDuration = 60;
const maxRequestBytes = 80 * 1024;
const responseHeaders = { "Cache-Control": "no-store" };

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
  const config = geminiConfig();
  if (!config) return errorResponse("Gemini’s API key or free-tier model is not configured.", 503);

  const body = await readRequest(request);
  if (!body || typeof body !== "object" || !("messages" in body) || !validConversation(body.messages)) {
    return errorResponse("The conversation is invalid or exceeds the input limit.", 400);
  }

  const stop = new AbortController();
  const deadline = AbortSignal.timeout(50_000);
  const signal = AbortSignal.any([request.signal, deadline, stop.signal]);
  try {
    const events = chatEvents(await streamGemini(config, body.messages, signal));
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
    return new Response(stream, {
      headers: { ...responseHeaders, "Content-Type": "application/x-ndjson; charset=utf-8", "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    const failure = geminiError(error, deadline.aborted);
    return errorResponse(failure.message, failure.status);
  }
}
