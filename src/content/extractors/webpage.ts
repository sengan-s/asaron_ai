import { Readability } from "@mozilla/readability";
import TurndownService from "turndown";
import type { PageContext } from "../../shared/protocol";

const MAX_CONTENT_CHARS = 24_000;

export function extractWebpageFromDocument(doc: Document, url: string): PageContext {
  const cloned = doc.cloneNode(true) as Document;
  const article = new Readability(cloned).parse();

  let markdown = "";
  if (article?.content) {
    const turndown = new TurndownService({
      headingStyle: "atx",
      codeBlockStyle: "fenced"
    });
    markdown = turndown.turndown(article.content).trim();
  }

  if (!markdown) {
    markdown = (doc.body?.innerText || doc.body?.textContent || "").trim();
  }

  const truncated = markdown.length > MAX_CONTENT_CHARS;
  const content = truncated ? markdown.slice(0, MAX_CONTENT_CHARS) : markdown;

  return {
    kind: "webpage",
    title: article?.title || doc.title || url,
    url,
    content,
    excerpt: article?.excerpt || undefined,
    truncated
  };
}
