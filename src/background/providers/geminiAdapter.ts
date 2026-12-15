import { parseSseStream } from "../sse";
import { buildSystemPrompt, splitDataUrl, type ChatProvider, type ProviderStreamRequest } from "./base";

export class GeminiProvider implements ChatProvider {
  async streamChat(
    req: ProviderStreamRequest,
    onDelta: (delta: string) => void,
    signal: AbortSignal
  ): Promise<void> {
    const apiKey = req.settings.geminiApiKey.trim();
    if (!apiKey) {
      throw new Error("Missing Gemini API key. Add it in Options -> Multi-Provider BYOK.");
    }

    const contents = req.messages
      .filter((m) => m.role !== "system")
      .map((m) => {
        const parts: Array<Record<string, unknown>> = [];
        if (m.content) parts.push({ text: m.content });
        if (m.imageDataUrl) {
          const parsed = splitDataUrl(m.imageDataUrl);
          if (parsed) {
            parts.push({
              inline_data: {
                mime_type: parsed.mimeType,
                data: parsed.base64
              }
            });
          }
        }
        return {
          role: m.role === "assistant" ? "model" : "user",
          parts
        };
      });

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      req.model
    )}:streamGenerateContent?alt=sse`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      signal,
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: buildSystemPrompt(req.mode, req.context, req.targetLanguage) }]
        },
        contents
      })
    });

    if (!res.ok || !res.body) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Gemini error ${res.status}: ${detail || res.statusText}`);
    }

    for await (const ev of parseSseStream(res.body, signal)) {
      if (ev.data === "[DONE]") return;
      try {
        const parsed = JSON.parse(ev.data) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = parsed.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? "")
          .join("");
        if (text) onDelta(text);
      } catch {
        // Ignore non-JSON keepalive frames
      }
    }
  }
}
