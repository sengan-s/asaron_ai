import { describe, expect, it } from "vitest";
import { JSDOM } from "jsdom";
import { extractCurrentPageContext } from "../src/content/extractors";

describe("Page context extractors", () => {
  it("extracts article content as Markdown via Readability + Turndown", () => {
    const dom = new JSDOM(
      `<!doctype html><html><head><title>Sample Article</title></head><body>
        <article>
          <h1>Main Heading</h1>
          <p>This is a detailed clean-room test paragraph explaining Chrome MV3 side panels and Shadow DOM isolation in depth so Readability selects it.</p>
          <p>Another supporting paragraph with concrete architecture notes about typed runtime messaging and SSE streaming.</p>
        </article>
      </body></html>`,
      { url: "https://example.com/article" }
    );

    const ctx = extractCurrentPageContext(dom.window.document, "https://example.com/article");
    expect(ctx.kind).toBe("webpage");
    expect(ctx.title).toBe("Sample Article");
    expect(ctx.content).toContain("Main Heading");
    expect(ctx.content).toContain("Shadow DOM isolation");
  });

  it("detects PDF embeds", () => {
    const dom = new JSDOM(
      `<!doctype html><html><head><title>Spec.pdf</title></head><body>
        <embed type="application/pdf" width="100%" height="100%" />
      </body></html>`,
      { url: "https://example.com/spec.pdf" }
    );

    const ctx = extractCurrentPageContext(dom.window.document, "https://example.com/spec.pdf");
    expect(ctx.kind).toBe("pdf");
    expect(ctx.url).toBe("https://example.com/spec.pdf");
  });

  it("extracts YouTube watch page metadata and transcript lines", () => {
    const dom = new JSDOM(
      `<!doctype html><html><head>
        <title>MV3 Architecture - YouTube</title>
        <meta name="title" content="MV3 Architecture" />
        <meta name="description" content="How to structure MV3 extensions" />
      </head><body>
        <ytd-transcript-segment-renderer><span class="segment-text">Welcome to the walkthrough.</span></ytd-transcript-segment-renderer>
        <ytd-transcript-segment-renderer><span class="segment-text">Let us inspect the service worker.</span></ytd-transcript-segment-renderer>
      </body></html>`,
      { url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" }
    );

    const ctx = extractCurrentPageContext(
      dom.window.document,
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
    );
    expect(ctx.kind).toBe("youtube");
    expect(ctx.title).toBe("MV3 Architecture");
    expect(ctx.content).toContain("Welcome to the walkthrough.");
  });
});
