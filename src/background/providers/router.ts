import { resolveModelProvider, type ExtensionSettings } from "../../shared/models";
import { AnthropicProvider } from "./anthropicAdapter";
import { BackendProxyProvider } from "./backendProxy";
import type { ChatProvider } from "./base";
import { ByokOpenAiProvider } from "./byokProvider";
import { GeminiProvider } from "./geminiAdapter";
import { OllamaProvider } from "./ollamaAdapter";

const backend = new BackendProxyProvider();
const openai = new ByokOpenAiProvider();
const gemini = new GeminiProvider();
const anthropic = new AnthropicProvider();
const ollama = new OllamaProvider();

export function selectProviderForRequest(settings: ExtensionSettings, modelId: string): ChatProvider {
  if (settings.providerMode === "backend") {
    return backend;
  }

  switch (resolveModelProvider(modelId)) {
    case "gemini":
      return gemini;
    case "anthropic":
      return anthropic;
    case "ollama":
      return ollama;
    case "openai":
    default:
      return openai;
  }
}
