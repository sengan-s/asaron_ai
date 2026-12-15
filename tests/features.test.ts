import { describe, expect, it } from "vitest";
import { JSDOM } from "jsdom";
import { renderPromptTemplate } from "../src/shared/prompts";
import { extractPreviewableBlock } from "../src/components/MessageBubble";
import { detectSerpSite, isUsableRightColumn } from "../src/content/serpCard";
import { escapeHtml, renderFormattedText } from "../src/content/formatText";
import { classifyExtensionError, upsertCardHistoryList, type CardHistoryItem } from "../src/content/answerCard";

describe("Prompt Library, Artifacts & SERP detection", () => {
  it("interpolates {{text}} and {{lang}} in prompt templates", () => {
    const out = renderPromptTemplate("Reply in {{lang}} to:\n{{text}}", {
      text: "Hello team",
      lang: "Spanish"
    });
    expect(out).toBe("Reply in Spanish to:\nHello team");
  });

  it("extracts HTML and SVG fenced blocks for sandboxed artifact preview", () => {
    const md = "Here is a card:\n```html\n<div>Hello</div>\n```";
    expect(extractPreviewableBlock(md)).toEqual({
      language: "html",
      code: "<div>Hello</div>"
    });

    const svgMd = "```svg\n<svg><circle r='10'/></svg>\n```";
    expect(extractPreviewableBlock(svgMd)?.language).toBe("svg");
  });

  it("detects Google and Bing search containers for SERP AI Card", () => {
    const googleDom = new JSDOM(`<html><body><div id="rhs"></div></body></html>`, {
      url: "https://www.google.com/search?q=chrome+mv3+sidepanel"
    });
    const g = detectSerpSite(googleDom.window.document, "https://www.google.com/search?q=chrome+mv3+sidepanel");
    expect(g?.query).toBe("chrome mv3 sidepanel");
    expect(g?.rhsCandidate?.id).toBe("rhs");

    const googleNoRhs = new JSDOM(`<html><body><div id="rcnt"><div id="center_col"></div></div></body></html>`, {
      url: "https://www.google.com/search?q=aptitude+question"
    });
    const gCenter = detectSerpSite(googleNoRhs.window.document, "https://www.google.com/search?q=aptitude+question");
    expect(gCenter?.rhsCandidate).toBeNull();

    expect(isUsableRightColumn({ width: 320, left: 880 })).toBe(true);
    expect(isUsableRightColumn({ width: 120, left: 0 })).toBe(false);

    const bingDom = new JSDOM(`<html><body><div id="b_context"></div></body></html>`, {
      url: "https://www.bing.com/search?q=typescript+ast"
    });
    const b = detectSerpSite(bingDom.window.document, "https://www.bing.com/search?q=typescript+ast");
    expect(b?.query).toBe("typescript ast");
    expect(b?.rhsCandidate?.id).toBe("b_context");
  });

  it("renders headings, lists, **bold**, `code` safely and escapes HTML", () => {
    const dom = new JSDOM(`<html><body><div id="out"></div></body></html>`);
    const prevDoc = globalThis.document;
    globalThis.document = dom.window.document;
    try {
      const container = dom.window.document.getElementById("out")!;
      renderFormattedText(
        container,
        "# Result\n- **33.33%** using `100 / 3`\n- <script>alert(1)</script>"
      );
      expect(container.querySelector("h3")?.textContent).toBe("Result");
      expect(container.querySelector("ul li strong")?.textContent).toBe("33.33%");
      expect(container.querySelector("code")?.textContent).toBe("100 / 3");
      expect(container.querySelector("script")).toBeNull();
      expect(escapeHtml("<b>x</b>")).toBe("&lt;b&gt;x&lt;/b&gt;");
    } finally {
      globalThis.document = prevDoc;
    }
  });

  it("classifies extension reload and missing API key errors", () => {
    expect(classifyExtensionError("Extension context invalidated.")).toMatchObject({
      needsRefresh: true,
      needsSettings: false
    });
    expect(classifyExtensionError("No API key configured.")).toMatchObject({
      needsRefresh: false,
      needsSettings: true
    });
  });

  it("caps card history at 10 items and moves updated sessions to the front", () => {
    let list: CardHistoryItem[] = [];
    for (let i = 1; i <= 12; i++) {
      list = upsertCardHistoryList(list, {
        id: `s-${i}`,
        action: "search",
        queryLabel: `Question ${i}`,
        selectedContext: "",
        history: [],
        latestAnswer: `Answer ${i}`,
        updatedAt: i
      });
    }
    expect(list).toHaveLength(10);
    expect(list[0].id).toBe("s-12");
    expect(list[9].id).toBe("s-3");

    list = upsertCardHistoryList(list, {
      id: "s-5",
      action: "search",
      queryLabel: "Question 5 updated",
      selectedContext: "",
      history: [],
      latestAnswer: "Answer 5 updated",
      updatedAt: 99
    });
    expect(list).toHaveLength(10);
    expect(list[0].id).toBe("s-5");
  });
});
