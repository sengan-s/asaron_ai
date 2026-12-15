import { extractSseDelta, parseSseStream } from "../sse";
import { toOpenAiMessages, type ChatProvider, type ProviderStreamRequest } from "./base";

export class ByokOpenAiProvider implements ChatProvider {
  async streamChat(
    req: ProviderStreamRequest,
    onDelta: (delta: string) => void,
    signal: AbortSignal
  ): Promise<void> {
    const apiKey = req.settings.byokApiKey.trim();
    if (!apiKey) {
      throw new Error("No API key configured. Open Options to add your API key or use your backend server.");
    }
    const baseUrl = req.settings.byokBaseUrl.replace(/\/+$/, "");
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      signal,
      body: JSON.stringify({
        model: req.model,
        stream: true,
        messages: toOpenAiMessages(req)
      })
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Provider error ${res.status}: ${detail || res.statusText}`);
    }
    if (!res.body) {
      throw new Error("Provider response contained no stream body.");
    }

    for await (const ev of parseSseStream(res.body, signal)) {
      if (ev.data === "[DONE]") return;
      const delta = extractSseDelta(ev.data);
      if (delta) onDelta(delta);
    }
  }
}
