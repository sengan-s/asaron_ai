import { describe, expect, it } from "vitest";
import { JSDOM } from "jsdom";
import { buildClipboardPrompt, extractCopiedTextFromEvent } from "../src/shared/clipboard";

describe("AI Clipboard helpers", () => {
  it("builds prompts for answer, explain, summarize, translate, and write actions", () => {
    const ans = buildClipboardPrompt("answer", "What is MV3?");
    expect(ans.mode).toBe("chat");
    expect(ans.prompt).toContain("What is MV3?");

    const tr = buildClipboardPrompt("translate", "Good morning", "Japanese");
    expect(tr.mode).toBe("translate");
    expect(tr.prompt).toBe("Good morning");

    const wr = buildClipboardPrompt("write", "teh quick fox");
    expect(wr.mode).toBe("write");
    expect(wr.prompt).toContain("teh quick fox");
  });

  it("extracts copied text from document selection or textarea selection", () => {
    const dom = new JSDOM(`<html><body><textarea id="ta">Hello clipboard world</textarea></body></html>`);
    const ta = dom.window.document.getElementById("ta") as HTMLTextAreaElement;
    ta.focus();
    ta.setSelectionRange(6, 15);

    const fakeEvent = {} as ClipboardEvent;
    expect(extractCopiedTextFromEvent(fakeEvent, dom.window.document)).toBe("clipboard");
  });
});
