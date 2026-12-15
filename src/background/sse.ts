export interface ParsedSseEvent {
  event?: string;
  data: string;
}

/**
 * Parses a ReadableStream<Uint8Array> of Server-Sent Events into complete event frames.
 */
export async function* parseSseStream(
  body: ReadableStream<Uint8Array>,
  signal?: AbortSignal
): AsyncGenerator<ParsedSseEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let currentEvent: string | undefined;
  let dataLines: string[] = [];

  const flush = (): ParsedSseEvent | null => {
    if (dataLines.length === 0) {
      currentEvent = undefined;
      return null;
    }
    const ev: ParsedSseEvent = {
      event: currentEvent,
      data: dataLines.join("\n")
    };
    currentEvent = undefined;
    dataLines = [];
    return ev;
  };

  try {
    while (true) {
      if (signal?.aborted) break;
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let newlineIndex: number;
      while ((newlineIndex = buffer.indexOf("\n")) !== -1) {
        const rawLine = buffer.slice(0, newlineIndex);
        buffer = buffer.slice(newlineIndex + 1);
        const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;

        if (line === "") {
          const ev = flush();
          if (ev) yield ev;
          continue;
        }
        if (line.startsWith(":")) continue;
        if (line.startsWith("event:")) {
          currentEvent = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trimStart());
        }
      }
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
      const line = buffer.endsWith("\r") ? buffer.slice(0, -1) : buffer;
      if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    const tail = flush();
    if (tail) yield tail;
  } finally {
    reader.releaseLock();
  }
}

/**
 * Extracts text delta from either OpenAI-style or custom `{ delta }` SSE JSON payloads.
 */
export function extractSseDelta(rawData: string): string | null {
  if (rawData === "[DONE]") return null;
  try {
    const parsed = JSON.parse(rawData) as {
      delta?: string;
      text?: string;
      choices?: Array<{ delta?: { content?: string }; text?: string }>;
    };
    if (typeof parsed.delta === "string") return parsed.delta;
    if (typeof parsed.text === "string") return parsed.text;
    const choiceDelta = parsed.choices?.[0]?.delta?.content ?? parsed.choices?.[0]?.text;
    return typeof choiceDelta === "string" ? choiceDelta : null;
  } catch {
    return null;
  }
}
