import type { PageContext } from "../../shared/protocol";

export function isPdfDocument(doc: Document, url: string): boolean {
  const embed = doc.body?.querySelector('embed[type="application/pdf"]');
  if (embed) return true;
  if (doc.contentType === "application/pdf") return true;
  try {
    return new URL(url).pathname.toLowerCase().endsWith(".pdf");
  } catch {
    return false;
  }
}

export function extractPdfContext(doc: Document, url: string): PageContext {
  return {
    kind: "pdf",
    title: doc.title || url.split("/").pop() || "PDF Document",
    url,
    content: [
      `PDF URL: ${url}`,
      "Browser PDF embeds render inside Chrome's built-in viewer; attach a text selection or upload/capture a region for OCR if the PDF is scanned."
    ].join("\n\n")
  };
}
