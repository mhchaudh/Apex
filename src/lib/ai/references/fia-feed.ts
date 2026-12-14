import { SaxesParser } from "saxes";
import { normalizeQuestion } from "../racing-question.ts";
import type { Reference } from "./catalog.ts";

function approvedNewsUrl(raw: string) {
  try {
    const url = new URL(raw);
    if (url.origin !== "https://www.fia.com" || url.username || url.password ||
      !/^\/news\/[a-z0-9-]+\/?$/i.test(url.pathname)) return null;
    return `${url.origin}${url.pathname}`;
  } catch {
    return null;
  }
}

const fields = new Set(["title", "link", "pubDate"]);

export function parseFiaFeed(xml: string, now = Date.now()): Reference[] {
  const articles: Reference[] = [];
  const parser = new SaxesParser();
  const stack: string[] = [];
  let item: Record<string, string> = {};
  const collect = (text: string) => {
    const key = stack.at(-1);
    if (key && stack.length === 4 && stack[2] === "item" && fields.has(key)) {
      item[key] = ((item[key] ?? "") + text).slice(0, 500);
    }
  };
  parser.on("doctype", () => { throw new Error("Unexpected document type in FIA feed"); });
  parser.on("opentag", tag => {
    stack.push(tag.name);
    if (stack.join("/") === "rss/channel/item") item = {};
  });
  parser.on("text", collect);
  parser.on("cdata", collect);
  parser.on("closetag", () => {
    if (stack.join("/") === "rss/channel/item" && articles.length < 30) {
      const url = approvedNewsUrl(item.link?.trim() ?? "");
      const publication = Date.parse(item.pubDate ?? "");
      const title = item.title?.replace(/\s+/g, " ").trim();
      // Headline metadata identifies F1 items. Other FIA competition headlines are omitted.
      if (url && title && /\b(?:formula\s+(?:1|one)|f1)\b/i.test(title) &&
          Number.isFinite(publication) && publication <= now) {
        articles.push({ publisher: "FIA", title: title.slice(0, 240), url, published: new Date(publication).toISOString() });
      }
    }
    stack.pop();
  });
  parser.write(xml).close();
  return articles;
}

const stopWords = new Set("what whats s is are was the a an any for of in on at by from about with and who has have which to me tell show give latest recent current breaking today news developments development headlines headline announcements announcement announced updates update week right now happening since this f1 fia formula one 1 please".split(" "));

function tokens(value: string) {
  return normalizeQuestion(value).split(" ").filter(word => word.length > 1 && !stopWords.has(word))
    .map(word => word.length > 2 ? word.replace(/(?<!s)s$/, "") : word);
}

export function findNewsReferences(prompt: string, feeds: Reference[], now = Date.now()) {
  const keywords = [...new Set(tokens(prompt))].slice(0, 12);
  const recent = feeds.filter(article => {
    const age = now - Date.parse(article.published);
    return age >= 0 && age <= 45 * 86_400_000;
  });
  const articles = [...new Map(recent.map(article => [article.url, article])).values()];
  const matches = articles.flatMap(article => {
    const headline = new Set(tokens(article.title));
    const score = keywords.filter(word => headline.has(word)).length;
    return score >= Math.ceil(keywords.length / 2) ? [{ article, score }] : [];
  });
  return matches.sort((a, b) => b.score - a.score || Date.parse(b.article.published) - Date.parse(a.article.published))
    .slice(0, 5).map(({ article }) => article);
}
