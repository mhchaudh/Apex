"use client";

import { ArrowRight, ArrowUp, RotateCcw, Square } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useSeason } from "@/components/preview/season-provider";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { isChatMessage, maxPromptLength, recentContext, type ChatEvent, type ChatMessage } from "@/lib/ai/conversation";

const storageKey = "apex-intelligence-conversation-v1";
const maxStoredMessages = 100;
const suggestions = [
  "How does an undercut work?",
  "What changes during a virtual safety car?",
  "What can speed and throttle traces tell me about a lap?",
  "Who won the latest Grand Prix?",
];
const subscribe = () => () => {};

function loadHistory(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw || raw.length > 1_000_000) return [];
    const history: unknown = JSON.parse(raw);
    if (!Array.isArray(history) || !history.every((message, index) =>
      isChatMessage(message) && message.role === (index % 2 ? "assistant" : "user"))) return [];
    return history;
  } catch {
    return [];
  }
}

async function responseError(response: Response) {
  const payload: unknown = await response.json().catch(() => null);
  return payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
    ? payload.error : "Intelligence could not complete the request. Try again.";
}

async function readAnswer(response: Response, update: (answer: string) => void) {
  if (!response.ok || !response.body) throw new Error(await responseError(response));
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let answer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line) continue;
        const event: ChatEvent = JSON.parse(line);
        if (event.type === "error") throw new Error(event.message);
        if (event.type === "done" && answer.trim()) return { content: answer, ...(event.grounded ? { grounded: true as const } : {}) };
        if (event.type === "text") {
          answer += event.text;
          update(answer);
        }
      }
    }
    throw new Error("The response ended early. Try again.");
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export function IntelligenceChat() {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  if (!ready) return <p role="status" className="py-6 text-sm text-muted-foreground">Loading conversation…</p>;
  return <Conversation />;
}

function Conversation() {
  const { season } = useSeason();
  const [history, setHistory] = useState(loadHistory);
  const [input, setInput] = useState("");
  const [partial, setPartial] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const request = useRef<AbortController | null>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const composer = useRef<HTMLTextAreaElement>(null);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    const list = transcript.current;
    if (list && follow.current) list.scrollTop = list.scrollHeight;
  }, [history, partial, pending]);

  function store(next: ChatMessage[]) {
    const retained = next.slice(Math.max(0, Math.ceil((next.length - maxStoredMessages) / 2) * 2));
    setHistory(retained);
    try {
      if (retained.length) localStorage.setItem(storageKey, JSON.stringify(retained));
      else localStorage.removeItem(storageKey);
    } catch {
      // The current conversation is still available if storage is blocked.
    }
  }

  function stop() {
    request.current?.abort();
    request.current = null;
    setPending(false);
    setPartial("");
  }

  function reset() {
    stop();
    store([]);
    setInput("");
    setError("");
    composer.current?.focus();
  }

  async function send(question: string) {
    const content = question.trim();
    if (!content || content.length > maxPromptLength || request.current) return;
    const earlier = history.at(-1)?.role === "user" ? history.slice(0, -1) : history;
    const next: ChatMessage[] = [...earlier, { role: "user", content }];
    const controller = new AbortController();
    request.current = controller;
    follow.current = true;
    setInput("");
    setError("");
    setPartial("");
    setPending(true);
    store(next);

    try {
      const response = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: recentContext(next), season: season.id }),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      const answer = await readAnswer(response, text => {
        if (!controller.signal.aborted) setPartial(text);
      });
      if (!controller.signal.aborted) {
        store([...next, { role: "assistant", ...answer }]);
        setPartial("");
      }
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Intelligence could not respond.");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  }

  const last = history.at(-1);
  const empty = history.length === 0;
  const messageForm = (
    <form className={empty ? "min-w-0 md:col-start-1 md:row-start-1" : "border-t pt-4"} onSubmit={event => {
      event.preventDefault();
      void send(input);
    }}>
      <label htmlFor="intelligence-message" className={empty ? "mb-3 block font-display text-2xl leading-none font-semibold" : "sr-only"}>
        {empty ? "Ask a question" : "Message"}
      </label>
      <div className="flex items-end gap-2 rounded-sm border bg-card p-2 focus-within:border-muted-foreground">
        <textarea id="intelligence-message" ref={composer} value={input} rows={empty ? 4 : 2} maxLength={maxPromptLength}
          placeholder={empty ? "Ask about F1 rules, race strategy, or telemetry…" : "Ask a follow-up…"}
          onChange={event => setInput(event.target.value)}
          onKeyDown={event => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              if (!pending) void send(input);
            }
          }}
          className="min-w-0 flex-1 resize-y bg-transparent px-2 py-1.5 text-sm outline-none" />
        {pending ? (
          <button type="button" onClick={stop} aria-label="Stop response" className="grid size-9 shrink-0 place-items-center rounded-sm border hover:bg-muted">
            <Square aria-hidden="true" className="size-4" />
          </button>
        ) : (
          <button type="submit" disabled={!input.trim()} aria-label="Send message"
            className="grid size-9 shrink-0 place-items-center rounded-sm bg-primary text-primary-foreground disabled:opacity-50">
            <ArrowUp aria-hidden="true" className="size-4" />
          </button>
        )}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">History is saved in this browser. Questions are sent to Gemini.</p>
    </form>
  );

  return (
    <div className={empty ? "grid gap-7 border-t pt-5 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] md:gap-10 md:pt-7" : "space-y-4"}>
      {!empty && (
        <>
          <div className="flex justify-end border-y py-1">
            <button type="button" onClick={reset}
              className="inline-flex min-h-9 items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
              <RotateCcw aria-hidden="true" className="size-3.5" /> New conversation
            </button>
          </div>
          <div ref={transcript} role="log" aria-label="Conversation" aria-live="off" tabIndex={0}
            onScroll={event => {
              const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
              follow.current = scrollHeight - clientHeight - scrollTop < 64;
            }}
            className="max-h-[54vh] space-y-5 overflow-y-auto pr-2 sm:max-h-[62vh]">
            {history.map((message, index) => <Message key={index} message={message} />)}
            {partial && <Message message={{ role: "assistant", content: partial }} />}
            {pending && !partial && <p role="status" className="py-2 text-sm text-muted-foreground">Waiting for Gemini…</p>}
          </div>
        </>
      )}
      {error && <p role="alert" className="border-t pt-3 text-sm text-primary">{error}</p>}
      {!pending && last?.role === "user" && (
        <button type="button" onClick={() => void send(last.content)} className="text-sm font-medium underline underline-offset-4">
          Retry last question
        </button>
      )}
      {messageForm}
      {empty && (
        <div className="min-w-0 md:col-start-2 md:row-start-1">
          <h2 className="font-display text-2xl leading-none font-semibold">Suggested questions</h2>
          <ul className="mt-3 divide-y border-y">
            {suggestions.map(question => (
              <li key={question}>
                <button type="button" onClick={() => void send(question)}
                  className="group flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left text-sm hover:text-primary">
                  {question} <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Message({ message }: { message: ChatMessage }) {
  const user = message.role === "user";
  return (
    <article aria-label={user ? "You" : "APEX Intelligence"} className={user
      ? "ml-auto max-w-[86%] border-l-2 border-primary/50 bg-card px-3 py-2"
      : "border-b pb-4"}>
      <p className="mb-1.5 text-xs font-semibold text-muted-foreground">{user ? "You" : "APEX Intelligence"}</p>
      {user ? <p className="text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">{message.content}</p> : (
        <div className="space-y-2 overflow-x-auto text-sm leading-relaxed wrap-anywhere [&_a]:underline [&_blockquote]:border-l [&_blockquote]:pl-3 [&_code]:font-mono [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold [&_li]:ml-5 [&_ol]:list-decimal [&_pre]:overflow-x-auto [&_pre]:bg-card [&_pre]:p-3 [&_table]:min-w-full [&_td]:border [&_td]:px-2 [&_th]:border [&_th]:px-2 [&_ul]:list-disc">
          <Markdown remarkPlugins={[remarkGfm]} skipHtml disallowedElements={["img"]}>{message.content}</Markdown>
        </div>
      )}
    </article>
  );
}
