import { create } from "zustand";

export type PromptCategory = "chat" | "read" | "write";

export interface PromptTemplate {
  id: string;
  name: string;
  category: PromptCategory;
  template: string;
  isBuiltIn?: boolean;
}

const PROMPTS_KEY = "asaron_prompts_v1";

export const DEFAULT_PROMPTS: PromptTemplate[] = [
  {
    id: "explain-simple",
    name: "Explain Simply",
    category: "read",
    template: "Explain the following in clear, plain language with a concrete example:\n\n{{text}}",
    isBuiltIn: true
  },
  {
    id: "key-takeaways",
    name: "Key Takeaways",
    category: "read",
    template: "Extract the 5 most important takeaways and any action items from:\n\n{{text}}",
    isBuiltIn: true
  },
  {
    id: "code-review",
    name: "Review Code",
    category: "chat",
    template: "Review this code for correctness, edge cases, and readability improvements:\n\n{{text}}",
    isBuiltIn: true
  },
  {
    id: "fix-grammar",
    name: "Fix Grammar",
    category: "write",
    template: "Fix spelling and grammar errors while preserving the original meaning and tone. Return only the revised text:\n\n{{text}}",
    isBuiltIn: true
  },
  {
    id: "polish-concise",
    name: "Make Concise",
    category: "write",
    template: "Rewrite the following to be crisp, clear, and concise. Return only the rewritten text:\n\n{{text}}",
    isBuiltIn: true
  },
  {
    id: "professional-reply",
    name: "Professional Reply",
    category: "write",
    template: "Draft a polite, professional reply to the following message in {{lang}}:\n\n{{text}}",
    isBuiltIn: true
  }
];

export function renderPromptTemplate(
  template: string,
  vars: { text?: string; lang?: string }
): string {
  return template
    .replaceAll("{{text}}", vars.text ?? "")
    .replaceAll("{{lang}}", vars.lang ?? "English")
    .trim();
}

function hasChromeStorage(): boolean {
  return typeof chrome !== "undefined" && Boolean(chrome.storage?.local);
}

interface PromptsState {
  prompts: PromptTemplate[];
  loaded: boolean;
  hydrate: () => Promise<void>;
  addPrompt: (item: Omit<PromptTemplate, "id">) => Promise<void>;
  updatePrompt: (id: string, patch: Partial<Omit<PromptTemplate, "id">>) => Promise<void>;
  deletePrompt: (id: string) => Promise<void>;
  resetDefaults: () => Promise<void>;
}

async function persistPrompts(prompts: PromptTemplate[]): Promise<void> {
  if (!hasChromeStorage()) return;
  await chrome.storage.local.set({ [PROMPTS_KEY]: prompts });
}

export const usePromptsStore = create<PromptsState>((set, get) => ({
  prompts: DEFAULT_PROMPTS,
  loaded: false,
  hydrate: async () => {
    if (!hasChromeStorage()) {
      set({ prompts: DEFAULT_PROMPTS, loaded: true });
      return;
    }
    const stored = await chrome.storage.local.get(PROMPTS_KEY);
    const list = stored[PROMPTS_KEY] as PromptTemplate[] | undefined;
    set({
      prompts: Array.isArray(list) && list.length > 0 ? list : DEFAULT_PROMPTS,
      loaded: true
    });
  },
  addPrompt: async (item) => {
    const next = [...get().prompts, { ...item, id: crypto.randomUUID(), isBuiltIn: false }];
    set({ prompts: next });
    await persistPrompts(next);
  },
  updatePrompt: async (id, patch) => {
    const next = get().prompts.map((p) => (p.id === id ? { ...p, ...patch } : p));
    set({ prompts: next });
    await persistPrompts(next);
  },
  deletePrompt: async (id) => {
    const next = get().prompts.filter((p) => p.id !== id);
    set({ prompts: next });
    await persistPrompts(next);
  },
  resetDefaults: async () => {
    set({ prompts: DEFAULT_PROMPTS });
    await persistPrompts(DEFAULT_PROMPTS);
  }
}));
