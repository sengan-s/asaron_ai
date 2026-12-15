import { loadSettings } from "../shared/storage";
import {
  CHAT_PORT_NAME,
  type ChatPortClientMessage,
  type ChatPortServerEvent,
  type PageContext,
  type PendingAction,
  type RuntimeMessage,
  type RuntimeResponse
} from "../shared/protocol";
import { captureAndCropVisibleTab } from "./crop";
import { selectProviderForRequest } from "./providers/router";

const PENDING_ACTION_KEY = "asaron_pending_action_v1";
const ACTIVE_ARTIFACT_KEY = "asaron_active_artifact_v1";

function setupSidePanelBehavior(): void {
  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  }
}

function registerContextMenus(): void {
  if (!chrome.contextMenus) return;
  const ignoreLastError = () => {
    void chrome.runtime.lastError;
  };
  chrome.contextMenus.removeAll(() => {
    void chrome.runtime.lastError;
    chrome.contextMenus.create(
      {
        id: "asaron-summarize-page",
        title: "Asaron: Summarize this page",
        contexts: ["page"]
      },
      ignoreLastError
    );
    chrome.contextMenus.create(
      {
        id: "asaron-explain-selection",
        title: "Asaron: Explain selection",
        contexts: ["selection"]
      },
      ignoreLastError
    );
    chrome.contextMenus.create(
      {
        id: "asaron-rewrite-selection",
        title: "Asaron: Improve writing",
        contexts: ["selection"]
      },
      ignoreLastError
    );
    chrome.contextMenus.create(
      {
        id: "asaron-translate-selection",
        title: "Asaron: Translate selection",
        contexts: ["selection"]
      },
      ignoreLastError
    );
    chrome.contextMenus.create(
      {
        id: "asaron-ocr-region",
        title: "Asaron: Capture & OCR region",
        contexts: ["page"]
      },
      ignoreLastError
    );
  });
}

async function setPendingAction(action: PendingAction): Promise<void> {
  await chrome.storage.local.set({ [PENDING_ACTION_KEY]: action });
}

async function getPendingAction(): Promise<PendingAction | null> {
  const data = await chrome.storage.local.get(PENDING_ACTION_KEY);
  return (data[PENDING_ACTION_KEY] as PendingAction | undefined) ?? null;
}

async function clearPendingAction(): Promise<void> {
  await chrome.storage.local.remove(PENDING_ACTION_KEY);
}

async function openSidePanelForWindow(windowId?: number): Promise<boolean> {
  if (!chrome.sidePanel?.open) return false;
  try {
    const targetWindowId =
      windowId ?? (await chrome.windows.getCurrent()).id ?? chrome.windows.WINDOW_ID_CURRENT;
    await chrome.sidePanel.open({ windowId: targetWindowId });
    return true;
  } catch {
    return false;
  }
}

async function getActiveTab(): Promise<chrome.tabs.Tab | null> {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab ?? null;
}

async function extractTabContext(tabId: number): Promise<PageContext> {
  const res = (await chrome.tabs.sendMessage(tabId, {
    type: "GET_PAGE_CONTEXT"
  } satisfies RuntimeMessage)) as RuntimeResponse<PageContext>;
  if (!res?.ok) {
    throw new Error(res?.error || "Content script did not return page context");
  }
  return res.data;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

chrome.runtime.onInstalled.addListener(() => {
  setupSidePanelBehavior();
  registerContextMenus();
});

setupSidePanelBehavior();

chrome.contextMenus?.onClicked.addListener(async (info, tab) => {
  if (!tab?.id) return;
  try {
    if (info.menuItemId === "asaron-ocr-region") {
      await chrome.tabs
        .sendMessage(tab.id, { type: "START_OCR_SELECT" } satisfies RuntimeMessage)
        .catch(() => {});
      return;
    }

    // Open side panel synchronously while the context-menu user gesture is active
    if (tab.windowId != null && chrome.sidePanel?.open) {
      chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
    }

    let action: PendingAction | null = null;
    if (info.menuItemId === "asaron-summarize-page") {
      const context = await extractTabContext(tab.id).catch(() => undefined);
      action = {
        mode: "summarize",
        prompt: "Summarize this page concisely.",
        context,
        createdAt: Date.now()
      };
    } else if (info.menuItemId === "asaron-explain-selection" && info.selectionText) {
      action = {
        mode: "chat",
        prompt: `Explain this clearly:\n\n"${info.selectionText}"`,
        selectedText: info.selectionText,
        createdAt: Date.now()
      };
    } else if (info.menuItemId === "asaron-rewrite-selection" && info.selectionText) {
      action = {
        mode: "write",
        prompt: `Fix grammar and improve clarity. Return only the improved version:\n\n${info.selectionText}`,
        selectedText: info.selectionText,
        createdAt: Date.now()
      };
    } else if (info.menuItemId === "asaron-translate-selection" && info.selectionText) {
      action = {
        mode: "translate",
        prompt: info.selectionText,
        selectedText: info.selectionText,
        createdAt: Date.now()
      };
    }

    if (action) {
      await setPendingAction(action);
    }
  } catch {
    // Ignore errors on restricted/unrefreshed tabs
  }
});

chrome.commands?.onCommand.addListener(async (command) => {
  try {
    const tab = await getActiveTab();
    if (!tab?.id) return;
    if (command === "trigger-ocr-capture") {
      await chrome.tabs
        .sendMessage(tab.id, { type: "START_OCR_SELECT" } satisfies RuntimeMessage)
        .catch(() => {});
    } else if (command === "toggle-floating-sidebar") {
      await chrome.tabs
        .sendMessage(tab.id, {
          type: "TOGGLE_FLOATING_SIDEBAR"
        } satisfies RuntimeMessage)
        .catch(() => {});
    }
  } catch {
    // Ignore errors on restricted/unrefreshed tabs
  }
});

chrome.runtime.onMessage.addListener(
  (
    message: RuntimeMessage,
    sender,
    sendResponse: (response: RuntimeResponse) => void
  ): boolean | void => {
    const handle = async (): Promise<RuntimeResponse> => {
      switch (message.type) {
        case "EXTRACT_ACTIVE_TAB": {
          const tab = await getActiveTab();
          if (!tab?.id) return { ok: false, error: "No active tab found" };
          const ctx = await extractTabContext(tab.id);
          return { ok: true, data: ctx };
        }
        case "FETCH_PDF_BASE64": {
          const res = await fetch(message.url);
          if (!res.ok) {
            return { ok: false, error: `Failed to fetch PDF (${res.status})` };
          }
          const buf = await res.arrayBuffer();
          return { ok: true, data: arrayBufferToBase64(buf) };
        }
        case "CAPTURE_VISIBLE_REGION": {
          const dataUrl = await captureAndCropVisibleTab(sender.tab?.windowId, message.rect);
          const action: PendingAction = {
            mode: "ocr",
            prompt: "Extract and explain any text in this screenshot.",
            imageDataUrl: dataUrl,
            createdAt: Date.now()
          };
          await setPendingAction(action);
          return { ok: true, data: { imageDataUrl: dataUrl } };
        }
        case "DISPATCH_ACTION": {
          await setPendingAction(message.action);
          const opened = await openSidePanelForWindow(sender.tab?.windowId);
          if (!opened && sender.tab?.id != null) {
            await chrome.tabs
              .sendMessage(sender.tab.id, { type: "OPEN_FLOATING_SIDEBAR" } satisfies RuntimeMessage)
              .catch(() => {});
          }
          return { ok: true, data: true };
        }
        case "OPEN_SIDEPANEL": {
          if (message.action) await setPendingAction(message.action);
          const opened = await openSidePanelForWindow(sender.tab?.windowId);
          if (!opened && sender.tab?.id != null) {
            await chrome.tabs
              .sendMessage(sender.tab.id, { type: "OPEN_FLOATING_SIDEBAR" } satisfies RuntimeMessage)
              .catch(() => {});
          }
          return { ok: true, data: true };
        }
        case "GET_PENDING_ACTION": {
          const action = await getPendingAction();
          return { ok: true, data: action };
        }
        case "CLEAR_PENDING_ACTION": {
          await clearPendingAction();
          return { ok: true, data: true };
        }
        case "INSERT_TEXT_TO_ACTIVE_INPUT": {
          const tab = await getActiveTab();
          if (!tab?.id) return { ok: false, error: "No active tab found" };
          const res = (await chrome.tabs.sendMessage(tab.id, message)) as RuntimeResponse;
          return res;
        }
        case "OPEN_ARTIFACTS_PREVIEW": {
          await chrome.storage.local.set({ [ACTIVE_ARTIFACT_KEY]: message.artifact });
          await chrome.tabs.create({ url: chrome.runtime.getURL("artifacts.html") });
          return { ok: true, data: true };
        }
        case "OPEN_STANDALONE": {
          await chrome.tabs.create({ url: chrome.runtime.getURL("standalone.html") });
          return { ok: true, data: true };
        }
        case "OPEN_OPTIONS": {
          await chrome.runtime.openOptionsPage();
          return { ok: true, data: true };
        }
        default:
          return { ok: false, error: "Unsupported message type" };
      }
    };

    handle()
      .then(sendResponse)
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        sendResponse({ ok: false, error: msg });
      });
    return true;
  }
);

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== CHAT_PORT_NAME) return;

  const activeAborts = new Map<string, AbortController>();
  port.onDisconnect.addListener(() => {
    for (const ac of activeAborts.values()) ac.abort();
    activeAborts.clear();
  });

  port.onMessage.addListener(async (msg: ChatPortClientMessage) => {
    if (msg.type !== "START_CHAT") return;

    const controller = new AbortController();
    activeAborts.set(msg.requestId, controller);

    const post = (ev: ChatPortServerEvent) => {
      try {
        port.postMessage(ev);
      } catch {
        controller.abort();
      }
    };

    try {
      const settings = await loadSettings();
      const modelId = msg.model || settings.selectedModel;
      const provider = selectProviderForRequest(settings, modelId);

      await provider.streamChat(
        {
          mode: msg.mode,
          action: msg.action,
          model: modelId,
          messages: msg.messages,
          context: msg.context,
          targetLanguage: msg.targetLanguage || settings.targetLanguage,
          settings
        },
        (delta) => post({ type: "CHUNK", requestId: msg.requestId, delta }),
        controller.signal
      );

      if (!controller.signal.aborted) {
        post({ type: "DONE", requestId: msg.requestId });
      }
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      const errorMsg = err instanceof Error ? err.message : String(err);
      post({ type: "ERROR", requestId: msg.requestId, error: errorMsg });
    } finally {
      activeAborts.delete(msg.requestId);
    }
  });
});
