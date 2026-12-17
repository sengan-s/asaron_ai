import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Plus, RotateCcw, Trash2 } from "lucide-react";
import {
  DEFAULT_MODELS,
  type AccentColor,
  type ClipboardActionId,
  type ProviderMode
} from "../../shared/models";
import { usePromptsStore, type PromptCategory } from "../../shared/prompts";
import { useSettingsStore } from "../../shared/storage";
import "../../styles/app.css";

const ACCENTS: AccentColor[] = ["violet", "blue", "emerald", "amber", "rose"];

function OptionsApp() {
  const { settings, loaded, hydrate, updateSettings } = useSettingsStore();
  const {
    prompts,
    loaded: promptsLoaded,
    hydrate: hydratePrompts,
    addPrompt,
    deletePrompt,
    resetDefaults
  } = usePromptsStore();

  const [savedBanner, setSavedBanner] = useState(false);
  const [newPromptName, setNewPromptName] = useState("");
  const [newPromptCategory, setNewPromptCategory] = useState<PromptCategory>("chat");
  const [newPromptBody, setNewPromptBody] = useState("");

  useEffect(() => {
    hydrate();
    hydratePrompts();
  }, [hydrate, hydratePrompts]);

  if (!loaded || !promptsLoaded) {
    return <div className="p-8 text-sm text-slate-400">Loading settings...</div>;
  }

  const handleChange = async (patch: Parameters<typeof updateSettings>[0]) => {
    await updateSettings(patch);
    setSavedBanner(true);
    window.setTimeout(() => setSavedBanner(false), 1800);
  };

  const toggleCompareModel = (modelId: string) => {
    const exists = settings.compareModels.includes(modelId);
    const next = exists
      ? settings.compareModels.filter((m) => m !== modelId)
      : [...settings.compareModels, modelId].slice(0, 4);
    handleChange({ compareModels: next });
  };

  const handleAddPrompt = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!newPromptName.trim() || !newPromptBody.trim()) return;
    await addPrompt({
      name: newPromptName.trim(),
      category: newPromptCategory,
      template: newPromptBody.trim()
    });
    setNewPromptName("");
    setNewPromptBody("");
  };

  return (
    <div className="min-h-screen bg-slate-950 px-6 py-10 text-slate-100">
      <div className="mx-auto max-w-3xl space-y-6 rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold">{settings.brandName || "Asaron"} Settings</h1>
            <p className="text-xs text-slate-400">
              Customize branding, multi-provider BYOK keys, own backend proxy, and Prompt Library.
            </p>
          </div>
          {savedBanner && (
            <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs text-emerald-300">
              Saved
            </span>
          )}
        </div>

        {/* Branding & Theme */}
        <section className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Branding & Appearance
          </h2>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-300">Brand Name</label>
              <input
                type="text"
                value={settings.brandName}
                onChange={(e) => handleChange({ brandName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300">Theme</label>
              <select
                value={settings.theme}
                onChange={(e) =>
                  handleChange({ theme: e.target.value as "system" | "light" | "dark" })
                }
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs"
              >
                <option value="dark">Dark</option>
                <option value="light">Light</option>
                <option value="system">System</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300">Accent Color</label>
              <div className="mt-2 flex items-center gap-2">
                {ACCENTS.map((accent) => (
                  <button
                    key={accent}
                    type="button"
                    onClick={() => handleChange({ accentColor: accent })}
                    title={accent}
                    className={`h-5 w-5 rounded-full border-2 ${
                      settings.accentColor === accent ? "border-white scale-110" : "border-transparent"
                    } ${
                      accent === "violet"
                        ? "bg-violet-500"
                        : accent === "blue"
                          ? "bg-blue-500"
                          : accent === "emerald"
                            ? "bg-emerald-500"
                            : accent === "amber"
                              ? "bg-amber-500"
                              : "bg-rose-500"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Routing Mode */}
        <section className="space-y-3">
          <label className="block text-xs font-medium text-slate-300">Model Routing Mode</label>
          <div className="grid grid-cols-2 gap-2">
            {(["backend", "byok"] as ProviderMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => handleChange({ providerMode: mode })}
                className={`rounded-lg border px-3 py-2 text-left text-xs ${
                  settings.providerMode === mode
                    ? "border-violet-500 bg-violet-600/20 text-white"
                    : "border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200"
                }`}
              >
                <div className="font-semibold">
                  {mode === "backend" ? "Own Backend Proxy" : "Multi-Provider Direct BYOK"}
                </div>
                <div className="mt-0.5 text-[11px] opacity-80">
                  {mode === "backend"
                    ? "Route requests through your local/hosted server."
                    : "Call OpenAI, Gemini, Anthropic, or Ollama directly with your keys."}
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Backend & Provider Credentials */}
        {settings.providerMode === "backend" ? (
          <section className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300">Backend URL</label>
                <input
                  type="url"
                  value={settings.backendUrl}
                  onChange={(e) => handleChange({ backendUrl: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Backend Auth Token (optional)
                </label>
                <input
                  type="password"
                  value={settings.backendAuthToken}
                  onChange={(e) => handleChange({ backendAuthToken: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs"
                />
              </div>
            </div>
          </section>
        ) : (
          <section className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Provider API Keys & Endpoints (Stored Locally)
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300">OpenAI API Key</label>
                <input
                  type="password"
                  value={settings.byokApiKey}
                  onChange={(e) => handleChange({ byokApiKey: e.target.value })}
                  placeholder="sk-..."
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300">OpenAI Base URL</label>
                <input
                  type="url"
                  value={settings.byokBaseUrl}
                  onChange={(e) => handleChange({ byokBaseUrl: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label htmlFor="gemini-api-key" className="block text-xs text-slate-300">Google Gemini API Key</label>
                <input
                  id="gemini-api-key"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  value={settings.geminiApiKey}
                  onChange={(e) => handleChange({ geminiApiKey: e.target.value })}
                  placeholder="AIza..."
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="text-violet-300 underline">Get a Gemini API key</a>.
                  {" "}Saved automatically in this browser profile. Use Gemini 3.5 Flash Lite with a free-tier project.
                </p>
              </div>
              <div>
                <label className="block text-xs text-slate-300">Anthropic API Key</label>
                <input
                  type="password"
                  value={settings.anthropicApiKey}
                  onChange={(e) => handleChange({ anthropicApiKey: e.target.value })}
                  placeholder="sk-ant-..."
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-slate-300">Local Ollama URL</label>
                <input
                  type="url"
                  value={settings.ollamaBaseUrl}
                  onChange={(e) => handleChange({ ollamaBaseUrl: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs"
                />
              </div>
            </div>
          </section>
        )}

        {/* Models & Compare Selection */}
        <section className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300">Default Model</label>
              <select
                value={settings.selectedModel}
                onChange={(e) => handleChange({ selectedModel: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs"
              >
                {DEFAULT_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300">
                Default Translation Language
              </label>
              <input
                type="text"
                value={settings.targetLanguage}
                onChange={(e) => handleChange({ targetLanguage: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300">
              Multi-Model Compare Set (pick 2–4 models)
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              {DEFAULT_MODELS.map((m) => {
                const active = settings.compareModels.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleCompareModel(m.id)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] ${
                      active
                        ? "border-violet-500 bg-violet-600/25 text-white"
                        : "border-slate-700 bg-slate-900 text-slate-400"
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Page Integration Toggles */}
        <section className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Web Page Integrations
          </h2>
          <label className="flex items-center gap-2.5 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={settings.enableSelectionToolbar}
              onChange={(e) => handleChange({ enableSelectionToolbar: e.target.checked })}
              className="h-4 w-4 rounded border-slate-700 bg-slate-950"
            />
            Floating quick-action toolbar on text selection
          </label>
          <label className="flex items-center gap-2.5 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={settings.enableFloatingSidebar}
              onChange={(e) => handleChange({ enableFloatingSidebar: e.target.checked })}
              className="h-4 w-4 rounded border-slate-700 bg-slate-950"
            />
            In-page floating edge pill & slide-over drawer (Alt+Shift+S)
          </label>
          <label className="flex items-center gap-2.5 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={settings.enableSerpCard}
              onChange={(e) => handleChange({ enableSerpCard: e.target.checked })}
              className="h-4 w-4 rounded border-slate-700 bg-slate-950"
            />
            Search engine (Google / Bing / DuckDuckGo / Brave) AI Answer Card
          </label>
          <label className="flex items-center gap-2.5 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={settings.enableClipboardCard}
              onChange={(e) => handleChange({ enableClipboardCard: e.target.checked })}
              className="h-4 w-4 rounded border-slate-700 bg-slate-950"
            />
            Show floating AI Clipboard card whenever you copy text (Ctrl+C)
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="flex items-center gap-2.5 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={settings.autoAnswerOnCopy}
                onChange={(e) => handleChange({ autoAnswerOnCopy: e.target.checked })}
                className="h-4 w-4 rounded border-slate-700 bg-slate-950"
              />
              Auto-generate answer immediately on copy
            </label>
            <select
              value={settings.clipboardDefaultAction}
              onChange={(e) =>
                handleChange({ clipboardDefaultAction: e.target.value as ClipboardActionId })
              }
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs"
            >
              <option value="answer">Default: Answer</option>
              <option value="explain">Default: Explain</option>
              <option value="summarize">Default: Summarize</option>
              <option value="translate">Default: Translate</option>
              <option value="write">Default: Polish</option>
            </select>
          </div>
        </section>

        {/* Custom Prompt Library */}
        <section className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Custom Prompt Library ({prompts.length})
            </h2>
            <button
              type="button"
              onClick={resetDefaults}
              className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              Reset Defaults
            </button>
          </div>

          <form onSubmit={handleAddPrompt} className="space-y-2 rounded-lg border border-slate-800 p-3">
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={newPromptName}
                onChange={(e) => setNewPromptName(e.target.value)}
                placeholder="Prompt name (e.g. Bug Triage)"
                className="col-span-2 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs"
              />
              <select
                value={newPromptCategory}
                onChange={(e) => setNewPromptCategory(e.target.value as PromptCategory)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs"
              >
                <option value="chat">Chat</option>
                <option value="read">Read</option>
                <option value="write">Write</option>
              </select>
            </div>
            <textarea
              rows={2}
              value={newPromptBody}
              onChange={(e) => setNewPromptBody(e.target.value)}
              placeholder="Template text (use {{text}} and {{lang}} placeholders)"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Prompt
            </button>
          </form>

          <ul className="space-y-1.5">
            {prompts.map((p) => (
              <li
                key={p.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium">{p.name}</span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] uppercase text-slate-400">
                      {p.category}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-slate-400">{p.template}</p>
                </div>
                <button
                  type="button"
                  onClick={() => deletePrompt(p.id)}
                  className="text-slate-500 hover:text-rose-400"
                  title="Delete prompt"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <OptionsApp />
  </React.StrictMode>
);
