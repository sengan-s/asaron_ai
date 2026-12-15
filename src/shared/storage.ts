import { create } from "zustand";
import { DEFAULT_SETTINGS, type ExtensionSettings } from "./models";

const SETTINGS_KEY = "asaron_settings_v1";

interface SettingsState {
  settings: ExtensionSettings;
  loaded: boolean;
  hydrate: () => Promise<void>;
  updateSettings: (patch: Partial<ExtensionSettings>) => Promise<void>;
}

function hasChromeStorage(): boolean {
  return typeof chrome !== "undefined" && Boolean(chrome.storage?.local);
}

export async function loadSettings(): Promise<ExtensionSettings> {
  if (!hasChromeStorage()) {
    return { ...DEFAULT_SETTINGS };
  }
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  const raw = stored[SETTINGS_KEY] as Partial<ExtensionSettings> | undefined;
  return { ...DEFAULT_SETTINGS, ...raw };
}

export async function saveSettings(next: ExtensionSettings): Promise<void> {
  if (!hasChromeStorage()) return;
  await chrome.storage.local.set({ [SETTINGS_KEY]: next });
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: { ...DEFAULT_SETTINGS },
  loaded: false,
  hydrate: async () => {
    const settings = await loadSettings();
    set({ settings, loaded: true });
    if (hasChromeStorage()) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== "local" || !changes[SETTINGS_KEY]) return;
        const next = changes[SETTINGS_KEY].newValue as Partial<ExtensionSettings> | undefined;
        set({ settings: { ...DEFAULT_SETTINGS, ...next }, loaded: true });
      });
    }
  },
  updateSettings: async (patch) => {
    const next = { ...get().settings, ...patch };
    set({ settings: next });
    await saveSettings(next);
  }
}));
