import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, resolveModelProvider } from "../src/shared/models";
import { AnthropicProvider } from "../src/background/providers/anthropicAdapter";
import { GeminiProvider } from "../src/background/providers/geminiAdapter";
import { OllamaProvider } from "../src/background/providers/ollamaAdapter";
import { selectProviderForRequest } from "../src/background/providers/router";

function streamFromStrings(chunks: string[]): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  return new ReadableStream({
    start(c) {
      for (const s of chunks) c.enqueue(enc.encode(s));
      c.close();
    }
  });
}

describe("Multi-provider routing & adapters", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("resolves providers from model IDs", () => {
    expect(resolveModelProvider("gpt-4o-mini")).toBe("openai");
    expect(resolveModelProvider("gemini-2.5-flash")).toBe("gemini");
    expect(resolveModelProvider("claude-3-7-sonnet-latest")).toBe("anthropic");
    expect(resolveModelProvider("llama3.2")).toBe("ollama");
    expect(selectProviderForRequest(DEFAULT_SETTINGS, "gemini-2.5-flash")).toBeDefined();
  });

  it("parses Gemini SSE streamGenerateContent output", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          streamFromStrings([
            'data: {"candidates":[{"content":{"parts":[{"text":"Hello "}]}}]}\n\n',
            'data: {"candidates":[{"content":{"parts":[{"text":"Gemini"}]}}]}\n\n'
          ]),
          { status: 200 }
        )
      )
    );

    const provider = new GeminiProvider();
    let out = "";
    await provider.streamChat(
      {
        mode: "chat",
        model: "gemini-2.5-flash",
        messages: [{ id: "1", role: "user", content: "Hi", createdAt: 1 }],
        settings: { ...DEFAULT_SETTINGS, providerMode: "byok", geminiApiKey: "test-key" }
      },
      (d) => (out += d),
      new AbortController().signal
    );

    expect(out).toBe("Hello Gemini");
  });

  it("parses Anthropic content_block_delta SSE events", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          streamFromStrings([
            'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hi "}}\n\n',
            'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Claude"}}\n\n'
          ]),
          { status: 200 }
        )
      )
    );

    const provider = new AnthropicProvider();
    let out = "";
    await provider.streamChat(
      {
        mode: "chat",
        model: "claude-3-7-sonnet-latest",
        messages: [{ id: "1", role: "user", content: "Hi", createdAt: 1 }],
        settings: { ...DEFAULT_SETTINGS, providerMode: "byok", anthropicApiKey: "test-key" }
      },
      (d) => (out += d),
      new AbortController().signal
    );

    expect(out).toBe("Hi Claude");
  });

  it("parses Ollama NDJSON streaming lines", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          streamFromStrings([
            '{"message":{"content":"Local "},"done":false}\n',
            '{"message":{"content":"Llama"},"done":true}\n'
          ]),
          { status: 200 }
        )
      )
    );

    const provider = new OllamaProvider();
    let out = "";
    await provider.streamChat(
      {
        mode: "chat",
        model: "llama3.2",
        messages: [{ id: "1", role: "user", content: "Hi", createdAt: 1 }],
        settings: { ...DEFAULT_SETTINGS, providerMode: "byok" }
      },
      (d) => (out += d),
      new AbortController().signal
    );

    expect(out).toBe("Local Llama");
  });
});
