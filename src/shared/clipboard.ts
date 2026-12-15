import type { AssistantMode, ClipboardActionId } from "./models";

export function buildClipboardPrompt(
  action: ClipboardActionId,
  copiedText: string,
  targetLanguage = "English"
): { mode: AssistantMode; prompt: string } {
  switch (action) {
    case "answer":
      return {
        mode: "chat",
        prompt: `Give a concise, direct answer (2 to 4 short lines or final result + brief steps) for this copied text:\n\n${copiedText}`
      };
    case "explain":
      return {
        mode: "chat",
        prompt: `Explain this clearly in simple terms:\n\n${copiedText}`
      };
    case "summarize":
      return {
        mode: "summarize",
        prompt: `Summarize this concisely:\n\n${copiedText}`
      };
    case "translate":
      return {
        mode: "translate",
        prompt: copiedText
      };
    case "write":
      return {
        mode: "write",
        prompt: `Fix grammar and polish clarity. Return only the improved text:\n\n${copiedText}`
      };
  }
}

export function extractCopiedTextFromEvent(ev: ClipboardEvent, doc: Document): string {
  const fromSelection = doc.getSelection()?.toString().trim() ?? "";
  if (fromSelection) return fromSelection;

  const active = doc.activeElement as
    | (Element & { value?: string; selectionStart?: number | null; selectionEnd?: number | null })
    | null;
  if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA") && typeof active.value === "string") {
    const start = active.selectionStart ?? 0;
    const end = active.selectionEnd ?? 0;
    if (end > start) {
      return active.value.slice(start, end).trim();
    }
  }

  return ev.clipboardData?.getData("text/plain")?.trim() ?? "";
}
