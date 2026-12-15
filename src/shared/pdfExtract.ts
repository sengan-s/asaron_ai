import * as pdfjsLib from "pdfjs-dist";

let workerConfigured = false;

function ensurePdfWorker(): void {
  if (workerConfigured) return;
  if (typeof chrome !== "undefined" && chrome.runtime?.getURL) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL("pdf.worker.min.mjs");
  }
  workerConfigured = true;
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function extractPdfTextFromBytes(
  data: Uint8Array,
  maxChars = 28_000
): Promise<{ text: string; pageCount: number; truncated: boolean }> {
  ensurePdfWorker();
  const loadingTask = pdfjsLib.getDocument({ data });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;
  const parts: string[] = [];
  let total = 0;
  let truncated = false;

  for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();

    if (pageText) {
      const formatted = `[Page ${pageNum}]\n${pageText}`;
      parts.push(formatted);
      total += formatted.length;
      if (total >= maxChars) {
        truncated = pageNum < pageCount;
        break;
      }
    }
  }

  const combined = parts.join("\n\n");
  return {
    text: combined.slice(0, maxChars),
    pageCount,
    truncated: truncated || combined.length > maxChars
  };
}
