import type { PageContext } from "../../shared/protocol";
import { extractPdfContext, isPdfDocument } from "./pdf";
import { extractWebpageFromDocument } from "./webpage";
import { extractYouTubeContext, isYouTubeWatchPage } from "./youtube";

export function extractCurrentPageContext(
  doc: Document = document,
  url: string = window.location.href
): PageContext {
  if (isPdfDocument(doc, url)) {
    return extractPdfContext(doc, url);
  }
  if (isYouTubeWatchPage(url)) {
    return extractYouTubeContext(doc, url);
  }
  return extractWebpageFromDocument(doc, url);
}
