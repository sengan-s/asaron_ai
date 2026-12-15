import { describe, expect, it } from "vitest";
import { buildSystemPrompt } from "../src/background/providers/base";

describe("Prompt builder", () => {
  it("includes attached context and target language when provided", () => {
    const prompt = buildSystemPrompt(
      "translate",
      {
        kind: "webpage",
        title: "Docs",
        url: "https://example.com/docs",
        content: "Hello world"
      },
      "Japanese"
    );

    expect(prompt).toContain("Japanese");
    expect(prompt).toContain("Attached webpage context (Docs - https://example.com/docs):");
    expect(prompt).toContain("Hello world");
  });

  it("produces action-specific system prompts for Ans and Search", () => {
    const ansPrompt = buildSystemPrompt("chat", undefined, "English", "ans");
    expect(ansPrompt).toContain("final answer FIRST in bold");

    const searchPrompt = buildSystemPrompt("chat", undefined, "English", "search");
    expect(searchPrompt).toContain("Asaron");
  });
});
