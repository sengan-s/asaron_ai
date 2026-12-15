import { parseSseStream } from "../sse";
import { buildSystemPrompt, splitDataUrl, type ChatProvider, type ProviderStreamRequest } from "./base";

export class AnthropicProvider implements ChatProvider {
  async streamChat(
    req: ProviderStreamRequest,
    onDelta: (delta: string) => void,
    signal: AbortSignal
  ): Promise<void> {
    const apiKey = req.settings.anthropicApiKey.trim();
    if (!apiKey) {
      throw new Error("Missing Anthropic API key. Add it in Options -> Multi-Provider BYOK.");
    }

    const messages = req.messages
      .filter((m) => m.role !== "system")
      .map((m) => {
        if (m.imageDataUrl) {
          const parsed = splitDataUrl(m.imageDataUrl);
          if (parsed) {
            return {
              role: m.role,
              content: [
                {
                  type: "image",
                  source: {
                    type: "base64",
                    media_type: parsed.mimeType,
                    data: parsed.base64
                  }
                },
                { type: "text", text: m.content || "Extract and explain this image." }
              ]
            };
          }
        }
        return { role: m.role, content: m.content };
      });

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true"
      },
      signal,
      body: JSON.stringify({
        model: req.model,
        max_tokens: 4096,
        stream: true,
        system: buildSystemPrompt(req.mode, req.context, req.targetLanguage),
        messages
      })
    });

    if (!res.ok || !res.body) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Anthropic error ${res.status}: ${detail || res.statusText}`);
    }

    for await (const ev of parseSseStream(res.body, signal)) {
      if (ev.data === "[DONE]") return;
      try {
        const parsed = JSON.parse(ev.data) as {
          type?: string;
          delta?: { type?: string; text?: string };
        };
        if (parsed.type === "content_block_delta" && typeof parsed.delta?.text === "string") {
          onDelta(parsed.delta.text);
        }
      } catch {
        // Ignore partial non-JSON frames
      }
    }
  }
}
