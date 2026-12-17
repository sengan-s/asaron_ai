import { IS_FIREFOX } from "./platform";

export type ProviderMode = "backend" | "byok";

export type ProviderId = "backend" | "openai" | "gemini" | "anthropic" | "ollama";

export type AssistantMode = "chat" | "compare" | "write" | "summarize" | "translate" | "ocr";

export type AccentColor = "violet" | "blue" | "emerald" | "amber" | "rose";

export interface ModelOption {
  id: string;
  label: string;
  provider: Exclude<ProviderId, "backend">;
  supportsVision?: boolean;
}

export const DEFAULT_MODELS: ModelOption[] = [
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash Lite (Google)",
    provider: "gemini",
    supportsVision: true
  },
  {
    id: "gemini-3.5-flash",
    label: "Gemini 3.5 Flash (Google)",
    provider: "gemini",
    supportsVision: true
  },
  {
    id: "gemini-pro-latest",
    label: "Gemini Pro Latest (Google)",
    provider: "gemini",
    supportsVision: true
  },
  { id: "gpt-4o-mini", label: "GPT-4o mini (OpenAI)", provider: "openai", supportsVision: true },
  { id: "gpt-4o", label: "GPT-4o (OpenAI)", provider: "openai", supportsVision: true },
  {
    id: "claude-3-7-sonnet-latest",
    label: "Claude 3.7 Sonnet (Anthropic)",
    provider: "anthropic",
    supportsVision: true
  },
  {
    id: "claude-3-5-haiku-latest",
    label: "Claude 3.5 Haiku (Anthropic)",
    provider: "anthropic",
    supportsVision: true
  },
  { id: "llama3.2", label: "Llama 3.2 (Ollama)", provider: "ollama", supportsVision: false },
  { id: "qwen2.5", label: "Qwen 2.5 (Ollama)", provider: "ollama", supportsVision: false }
];

export function resolveModelProvider(modelId: string): Exclude<ProviderId, "backend"> {
  const known = DEFAULT_MODELS.find((m) => m.id === modelId);
  if (known) return known.provider;
  if (modelId.startsWith("gemini-")) return "gemini";
  if (modelId.startsWith("claude-")) return "anthropic";
  if (modelId.includes(":") || modelId.startsWith("llama") || modelId.startsWith("qwen")) {
    return "ollama";
  }
  return "openai";
}

export type ClipboardActionId = "answer" | "explain" | "summarize" | "translate" | "write";

export interface ExtensionSettings {
  providerMode: ProviderMode;
  backendUrl: string;
  backendAuthToken: string;
  byokBaseUrl: string;
  byokApiKey: string;
  geminiApiKey: string;
  anthropicApiKey: string;
  ollamaBaseUrl: string;
  selectedModel: string;
  compareModels: string[];
  targetLanguage: string;
  brandName: string;
  accentColor: AccentColor;
  theme: "system" | "light" | "dark";
  enableSelectionToolbar: boolean;
  enableFloatingSidebar: boolean;
  enableSerpCard: boolean;
  enableClipboardCard: boolean;
  autoAnswerOnCopy: boolean;
  clipboardDefaultAction: ClipboardActionId;
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  providerMode: IS_FIREFOX ? "byok" : "backend",
  backendUrl: "http://localhost:8787",
  backendAuthToken: "",
  byokBaseUrl: "https://api.openai.com/v1",
  byokApiKey: "",
  geminiApiKey: "",
  anthropicApiKey: "",
  ollamaBaseUrl: "http://localhost:11434",
  selectedModel: "gemini-3.5-flash-lite",
  compareModels: ["gemini-3.5-flash-lite", "gemini-3.5-flash"],
  targetLanguage: "English",
  brandName: "Asaron",
  accentColor: "violet",
  theme: "dark",
  enableSelectionToolbar: true,
  enableFloatingSidebar: true,
  enableSerpCard: true,
  enableClipboardCard: true,
  autoAnswerOnCopy: true,
  clipboardDefaultAction: "answer"
};
