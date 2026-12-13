export const maxPromptLength = 3000;
export const maxMessages = 15;
export const maxContextLength = 12_000;
export const maxReplyLength = 8000;

export type ChatMessage = { role: "user" | "assistant"; content: string };
export type ChatEvent = { type: "text"; text: string }
  | { type: "done" }
  | { type: "error"; message: string };

export function isChatMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== "object" || !("role" in value) || !("content" in value)) return false;
  const { role, content } = value;
  return (role === "user" || role === "assistant") && typeof content === "string" && content.trim().length > 0
    && content.length <= (role === "user" ? maxPromptLength : maxReplyLength);
}

export function validConversation(value: unknown): value is ChatMessage[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > maxMessages || value.length % 2 === 0) return false;
  return value.every((message, index) => isChatMessage(message) && message.role === (index % 2 ? "assistant" : "user"))
    && value.reduce((size, message) => size + message.content.length, 0) <= maxContextLength;
}

export function recentContext(messages: ChatMessage[]) {
  let context = messages.slice(-maxMessages);
  while (context.reduce((size, message) => size + message.content.length, 0) > maxContextLength) {
    context = context.slice(2);
  }
  return context;
}
