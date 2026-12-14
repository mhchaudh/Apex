import "server-only";

import { unstable_cache } from "next/cache";
import { curatedReferences, referenceCitation, referenceIntent, renderCuratedReferences } from "./catalog";
import { findNewsReferences, parseFiaFeed } from "./fia-feed";

const feeds = ["https://www.fia.com/rss/news", "https://www.fia.com/rss/press-release"] as const;
const maxFeedBytes = 384 * 1024;

async function readFeed(response: Response) {
  if (!response.body || Number(response.headers.get("content-length")) > maxFeedBytes) {
    throw new Error("FIA feed unavailable or too large");
  }
  let size = 0;
  const decoder = new TextDecoder();
  const reader = response.body.getReader();
  let xml = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return xml + decoder.decode();
      size += value.byteLength;
      if (size > maxFeedBytes) throw new Error("FIA feed too large");
      xml += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

const loadFeedMetadata = unstable_cache(async (feed: typeof feeds[number]) => {
  const response = await fetch(feed, {
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(4500),
    headers: { Accept: "application/rss+xml, application/xml, text/xml", "User-Agent": "APEX/0.1 (public FIA RSS reader)" },
  });
  if (!response.ok || !/\b(?:application\/(?:rss\+xml|xml)|text\/xml)\b/i.test(response.headers.get("content-type") ?? "")) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error("FIA feed unavailable");
  }
  return parseFiaFeed(await readFeed(response));
}, ["apex-fia-rss-metadata-v1"], { revalidate: 900 });

export async function retrieveReferences(prompt: string, options: { year?: string; context?: string }) {
  const kind = referenceIntent(prompt);
  const matches = curatedReferences(options.context ? `${prompt} ${options.context}` : prompt, kind, options.year);
  if (matches.length) return renderCuratedReferences(matches);

  if (kind === "news") {
    const results = await Promise.allSettled(feeds.map(feed => loadFeedMetadata(feed)));
    const available = results.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
    if (!available.length) {
      return "The FIA’s free feeds are temporarily unavailable, so APEX can’t verify recent F1 updates right now. [FIA Media Centre](https://www.fia.com/media-center/press-release)";
    }
    const articles = findNewsReferences(prompt, available.flat());
    if (!articles.length) {
      return "I found no matching recent item in the available FIA feeds. APEX’s coverage is limited to approved references. [FIA Media Centre](https://www.fia.com/media-center/press-release)";
    }
    return `**Recent FIA publications**\n\n${articles.map(article => `- ${referenceCitation(article)}`).join("\n")}\n\nThese are the FIA’s published headlines. Open a source for the full announcement.`;
  }
  if (kind === "regulation") {
    return "I couldn’t verify that rule in APEX’s dated references. The applicable season, regulation issue, and any event instructions matter. [FIA Formula 1 regulations index](https://www.fia.com/regulation/category/110)";
  }
  if (kind === "statement" && /\b(?:say|statements?|explanation|conference|report|comments?)\b/i.test(prompt)) {
    return "I couldn’t verify a public team statement in APEX’s approved references. APEX can report recorded race events, but those events don’t establish a team’s private reasoning.";
  }
  return null;
}
