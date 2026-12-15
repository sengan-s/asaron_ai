import { buildSystemPrompt, splitDataUrl, type ChatProvider, type ProviderStreamRequest } from "./base";

export class OllamaProvider implements ChatProvider {
  async streamChat(
    req: ProviderStreamRequest,
    onDelta: (delta: string) => void,
    signal: AbortSignal
  ): Promise<void> {
    const baseUrl = (req.settings.ollamaBaseUrl || "http://localhost:11434").replace(/\/+$/, "");

    const messages = [
      { role: "system", content: buildSystemPrompt(req.mode, req.context, req.targetLanguage) },
      ...req.messages.map((m) => {
        const base: Record<string, unknown> = { role: m.role, content: m.content };
        if (m.imageDataUrl) {
          const parsed = splitDataUrl(m.imageDataUrl);
          if (parsed) base.images = [parsed.base64];
        }
        return base;
      })
    ];

    const res = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        model: req.model,
        stream: true,
        messages
      })
    });

    if (!res.ok || !res.body) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Ollama error ${res.status}: ${detail || res.statusText}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    try {
      while (true) {
        if (signal.aborted) break;
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let idx: number;
        while ((idx = buffer.indexOf("\n")) !== -1) {
          const line = buffer.slice(0, idx).trim();
          buffer = buffer.slice(idx + 1);
          if (!line) continue;
          try {
            const obj = JSON.parse(line) as { message?: { content?: string }; done?: boolean };
            if (obj.message?.content) onDelta(obj.message.content);
            if (obj.done) return;
          } catch {
            // Skip malformed NDJSON chunk
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }
}
