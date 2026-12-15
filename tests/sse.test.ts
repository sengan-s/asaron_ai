import { describe, expect, it } from "vitest";
import { extractSseDelta, parseSseStream } from "../src/background/sse";

function streamFromChunks(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    }
  });
}

describe("SSE stream parser", () => {
  it("parses chunked SSE events split across reads", async () => {
    const stream = streamFromChunks([
      'data: {"choices":[{"delta":{"content":"Hel"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"lo"}}]}',
      '\n\ndata: [DONE]\n\n'
    ]);

    const events: string[] = [];
    for await (const ev of parseSseStream(stream)) {
      events.push(ev.data);
    }

    expect(events).toEqual([
      '{"choices":[{"delta":{"content":"Hel"}}]}',
      '{"choices":[{"delta":{"content":"lo"}}]}',
      "[DONE]"
    ]);

    expect(extractSseDelta(events[0])).toBe("Hel");
    expect(extractSseDelta(events[1])).toBe("lo");
    expect(extractSseDelta(events[2])).toBeNull();
  });

  it("extracts custom delta and text shapes", () => {
    expect(extractSseDelta('{"delta":"abc"}')).toBe("abc");
    expect(extractSseDelta('{"text":"xyz"}')).toBe("xyz");
    expect(extractSseDelta("not-json")).toBeNull();
  });
});
