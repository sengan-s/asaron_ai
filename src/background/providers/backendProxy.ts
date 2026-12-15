import { extractSseDelta, parseSseStream } from "../sse";
import { buildSystemPrompt, type ChatProvider, type ProviderStreamRequest } from "./base";

export class BackendProxyProvider implements ChatProvider {
  async streamChat(
    req: ProviderStreamRequest,
    onDelta: (delta: string) => void,
    signal: AbortSignal
  ): Promise<void> {
    const base = req.settings.backendUrl.replace(/\/+$/, "");
    const headers: Record<string, string> = {
      "Content-Type": "application/json"
    };
    if (req.settings.backendAuthToken.trim()) {
      headers.Authorization = `Bearer ${req.settings.backendAuthToken.trim()}`;
    }

    const res = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers,
      signal,
      body: JSON.stringify({
        model: req.model,
        mode: req.mode,
        system: buildSystemPrompt(req.mode, req.context, req.targetLanguage),
        messages: req.messages.map((m) => ({
          role: m.role,
          content: m.content,
          imageDataUrl: m.imageDataUrl
        }))
      })
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Backend error ${res.status}: ${detail || res.statusText}`);
    }
    if (!res.body) {
      throw new Error("Backend response contained no stream body.");
    }

    for await (const ev of parseSseStream(res.body, signal)) {
      if (ev.data === "[DONE]") return;
      if (ev.event === "error") {
        throw new Error(ev.data || "Backend stream error");
      }
      const delta = extractSseDelta(ev.data);
      if (delta) onDelta(delta);
    }
  }
}
