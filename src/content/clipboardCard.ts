import { buildClipboardPrompt, extractCopiedTextFromEvent } from "../shared/clipboard";
import type { ClipboardActionId } from "../shared/models";
import {
  CHAT_PORT_NAME,
  type ChatPortClientMessage,
  type ChatPortServerEvent,
  type RuntimeMessage
} from "../shared/protocol";
import { renderFormattedText } from "./formatText";

const CLIPBOARD_STYLES = `
:host {
  all: initial;
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 2147483647;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

.wrapper {
  position: relative;
  width: 296px;
  max-width: calc(100vw - 24px);
  padding-top: 9px;
  animation: asaronSlideUp 0.16s ease-out;
}

@keyframes asaronSlideUp {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.clip {
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 68px;
  height: 15px;
  border-radius: 7px 7px 4px 4px;
  background: linear-gradient(180deg, #64748b 0%, #334155 100%);
  border: 1px solid rgba(255, 255, 255, 0.25);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2;
}

.clip-ring {
  width: 20px;
  height: 5px;
  border-radius: 999px;
  background: #0f172a;
  border: 1px solid rgba(148, 163, 184, 0.45);
}

.board {
  border-radius: 13px;
  padding: 13px 10px 9px;
  background: #1e293b;
  border: 1px solid rgba(148, 163, 184, 0.35);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.48);
  color: #f8fafc;
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 6px;
}

.title-row {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  font-weight: 600;
  color: #e2e8f0;
}

.badge {
  font-size: 9.5px;
  padding: 1px 5px;
  border-radius: 999px;
  background: rgba(124, 58, 237, 0.25);
  color: #ddd6fe;
  border: 1px solid rgba(139, 92, 246, 0.4);
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 3px;
}

button {
  all: unset;
  cursor: pointer;
  font-size: 10.5px;
  font-weight: 500;
  border-radius: 6px;
  padding: 3px 6px;
  transition: background 0.15s ease, opacity 0.15s ease;
}

.icon-btn {
  color: #cbd5e1;
  background: rgba(255, 255, 255, 0.06);
}

.icon-btn:hover {
  background: rgba(255, 255, 255, 0.14);
}

.copied-preview {
  font-size: 10.5px;
  line-height: 1.35;
  color: #94a3b8;
  background: rgba(15, 23, 42, 0.72);
  border: 1px solid rgba(148, 163, 184, 0.16);
  border-radius: 6px;
  padding: 4px 7px;
  margin-bottom: 6px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 6px;
}

.chip {
  background: #0f172a;
  color: #cbd5e1;
  border: 1px solid rgba(148, 163, 184, 0.25);
}

.chip:hover {
  border-color: #8b5cf6;
  color: #ffffff;
}

.chip.active {
  background: #7c3aed;
  border-color: #8b5cf6;
  color: #ffffff;
}

.sheet {
  background: #0f172a;
  border: 1px solid rgba(148, 163, 184, 0.24);
  border-radius: 8px;
  padding: 8px;
  min-height: 36px;
  max-height: 155px;
  overflow-y: auto;
  font-size: 11.5px;
  line-height: 1.48;
  color: #e2e8f0;
  word-break: break-word;
}

.sheet-placeholder {
  color: #64748b;
  font-size: 11px;
}

.footer {
  margin-top: 6px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.primary-btn {
  background: #7c3aed;
  color: #ffffff;
  padding: 4px 9px;
}

.primary-btn:hover {
  background: #6d28d9;
}

.primary-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.error {
  color: #fda4af;
  font-size: 11px;
}
`;

export interface ClipboardCardConfig {
  enabled: boolean;
  autoAnswerOnCopy: boolean;
  defaultAction: ClipboardActionId;
  targetLanguage: string;
}

export class ClipboardCardController {
  private host: HTMLElement | null = null;
  private port: chrome.runtime.Port | null = null;
  private ac: AbortController | null = null;
  private keyAc: AbortController | null = null;
  private config: ClipboardCardConfig = {
    enabled: true,
    autoAnswerOnCopy: true,
    defaultAction: "answer",
    targetLanguage: "English"
  };

  updateConfig(patch: Partial<ClipboardCardConfig>): void {
    this.config = { ...this.config, ...patch };
    if (!this.config.enabled) {
      this.hide();
    }
  }

  mount(): void {
    if (window.top !== window.self) return;
    this.ac?.abort();
    const ac = new AbortController();
    this.ac = ac;

    document.addEventListener(
      "copy",
      (ev) => {
        if (!this.config.enabled) return;
        const target = ev.target as Node | null;
        if (target instanceof HTMLElement && target.tagName === "ASARON-CLIPBOARD-CARD") {
          return;
        }
        window.setTimeout(() => {
          const text = extractCopiedTextFromEvent(ev, document);
          if (text.length < 2) return;
          this.show(text.slice(0, 12_000));
        }, 25);
      },
      { signal: ac.signal }
    );
  }

  destroy(): void {
    this.ac?.abort();
    this.hide();
  }

  private hide(): void {
    this.port?.disconnect();
    this.port = null;
    this.keyAc?.abort();
    this.keyAc = null;
    this.host?.remove();
    this.host = null;
  }

  private show(copiedText: string): void {
    this.hide();

    const host = document.createElement("asaron-clipboard-card");
    const shadow = host.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = CLIPBOARD_STYLES;

    const wrapper = document.createElement("div");
    wrapper.className = "wrapper";

    const clip = document.createElement("div");
    clip.className = "clip";
    const clipRing = document.createElement("div");
    clipRing.className = "clip-ring";
    clip.appendChild(clipRing);

    const board = document.createElement("div");
    board.className = "board";

    const header = document.createElement("div");
    header.className = "header";

    const titleRow = document.createElement("div");
    titleRow.className = "title-row";
    const titleLabel = document.createElement("span");
    titleLabel.textContent = "AI Clipboard";
    const badge = document.createElement("span");
    badge.className = "badge";
    badge.textContent = `${copiedText.length}c`;
    titleRow.append(titleLabel, badge);

    const headerActions = document.createElement("div");
    headerActions.className = "header-actions";

    const sidebarBtn = document.createElement("button");
    sidebarBtn.type = "button";
    sidebarBtn.className = "icon-btn";
    sidebarBtn.textContent = "Sidebar";

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "icon-btn";
    closeBtn.textContent = "×";
    closeBtn.title = "Close (Esc)";
    closeBtn.addEventListener("click", () => this.hide());

    headerActions.append(sidebarBtn, closeBtn);
    header.append(titleRow, headerActions);

    const preview = document.createElement("div");
    preview.className = "copied-preview";
    preview.textContent = copiedText;

    const chips = document.createElement("div");
    chips.className = "chips";
    const actionList: Array<{ id: ClipboardActionId; label: string }> = [
      { id: "answer", label: "Answer" },
      { id: "explain", label: "Explain" },
      { id: "summarize", label: "Summary" },
      { id: "translate", label: "Translate" },
      { id: "write", label: "Polish" }
    ];

    const sheet = document.createElement("div");
    sheet.className = "sheet";
    const placeholder = document.createElement("span");
    placeholder.className = "sheet-placeholder";
    placeholder.textContent = "Pick an action above.";
    sheet.appendChild(placeholder);

    const footer = document.createElement("div");
    footer.className = "footer";

    const copyAnswerBtn = document.createElement("button");
    copyAnswerBtn.type = "button";
    copyAnswerBtn.className = "primary-btn";
    copyAnswerBtn.textContent = "Copy Answer";
    copyAnswerBtn.disabled = true;

    const statusSpan = document.createElement("span");
    statusSpan.className = "sheet-placeholder";
    statusSpan.textContent = "Ready";

    let latestAnswer = "";
    let lastMode: ClipboardActionId = this.config.defaultAction;

    copyAnswerBtn.addEventListener("click", async () => {
      if (!latestAnswer) return;
      try {
        await navigator.clipboard.writeText(latestAnswer);
        copyAnswerBtn.textContent = "Copied!";
        window.setTimeout(() => {
          copyAnswerBtn.textContent = "Copy Answer";
        }, 1400);
      } catch {
        statusSpan.textContent = "Clipboard write blocked";
      }
    });

    sidebarBtn.addEventListener("click", () => {
      const built = buildClipboardPrompt(lastMode, copiedText, this.config.targetLanguage);
      try {
        if (chrome.runtime?.id) {
          chrome.runtime
            .sendMessage({
              type: "DISPATCH_ACTION",
              action: {
                mode: built.mode,
                prompt: built.prompt,
                selectedText: copiedText,
                createdAt: Date.now()
              }
            } satisfies RuntimeMessage)
            .catch(() => {});
        }
      } catch {
        // Extension context was invalidated; ignore and close cleanly.
      }
      this.hide();
    });

    const chipButtons = new Map<ClipboardActionId, HTMLButtonElement>();

    const triggerAction = (actionId: ClipboardActionId) => {
      lastMode = actionId;
      for (const [id, btn] of chipButtons.entries()) {
        btn.classList.toggle("active", id === actionId);
      }
      latestAnswer = "";
      copyAnswerBtn.disabled = true;
      sheet.textContent = "Thinking...";
      statusSpan.textContent = "Streaming...";

      this.streamClipboardAnswer(
        actionId,
        copiedText,
        (fullText) => {
          latestAnswer = fullText;
          renderFormattedText(sheet, fullText);
          copyAnswerBtn.disabled = !fullText;
        },
        () => {
          statusSpan.textContent = "Done";
        },
        (errMsg) => {
          sheet.replaceChildren();
          const errEl = document.createElement("div");
          errEl.className = "error";
          errEl.textContent = errMsg;
          sheet.appendChild(errEl);
          statusSpan.textContent = "Error";
        }
      );
    };

    for (const item of actionList) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip";
      btn.textContent = item.label;
      btn.addEventListener("click", () => triggerAction(item.id));
      chipButtons.set(item.id, btn);
      chips.appendChild(btn);
    }

    footer.append(statusSpan, copyAnswerBtn);
    board.append(header, preview, chips, sheet, footer);
    wrapper.append(clip, board);
    shadow.append(style, wrapper);
    document.documentElement.appendChild(host);
    this.host = host;

    const keyAc = new AbortController();
    this.keyAc = keyAc;
    window.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Escape") this.hide();
      },
      { capture: true, signal: keyAc.signal }
    );
    window.setTimeout(() => {
      if (keyAc.signal.aborted) return;
      window.addEventListener(
        "pointerdown",
        (ev) => {
          if (ev.button !== 0 && ev.pointerType === "mouse") return;
          if (ev.composedPath().includes(host)) return;
          this.hide();
        },
        { capture: true, signal: keyAc.signal }
      );
    }, 0);

    if (this.config.autoAnswerOnCopy) {
      triggerAction(this.config.defaultAction);
    }
  }

  private streamClipboardAnswer(
    actionId: ClipboardActionId,
    copiedText: string,
    onUpdate: (fullText: string) => void,
    onDone: () => void,
    onError: (msg: string) => void
  ): void {
    this.port?.disconnect();
    this.port = null;

    let port: chrome.runtime.Port;
    try {
      if (!chrome.runtime?.id) {
        throw new Error("Extension context invalidated");
      }
      port = chrome.runtime.connect({ name: CHAT_PORT_NAME });
      this.port = port;
    } catch {
      onError("Extension was reloaded. Refresh this page to reconnect Asaron.");
      return;
    }

    const requestId = crypto.randomUUID();
    const built = buildClipboardPrompt(actionId, copiedText, this.config.targetLanguage);
    let accumulated = "";
    let settled = false;

    port.onMessage.addListener((ev: ChatPortServerEvent) => {
      if (ev.requestId !== requestId) return;
      if (ev.type === "CHUNK") {
        accumulated += ev.delta;
        onUpdate(accumulated);
      } else if (ev.type === "DONE") {
        settled = true;
        onDone();
        port.disconnect();
      } else if (ev.type === "ERROR") {
        settled = true;
        onError(ev.error);
        port.disconnect();
      }
    });

    port.onDisconnect.addListener(() => {
      const lastErr = chrome.runtime?.lastError?.message;
      if (!settled && !accumulated) {
        onError(
          lastErr || "Disconnected from Asaron background worker. Refresh this page and try again."
        );
      }
    });

    try {
      port.postMessage({
        type: "START_CHAT",
        requestId,
        mode: built.mode,
        model: "",
        targetLanguage: this.config.targetLanguage,
        messages: [
          {
            id: crypto.randomUUID(),
            role: "user",
            content: built.prompt,
            createdAt: Date.now()
          }
        ]
      } satisfies ChatPortClientMessage);
    } catch {
      onError("Extension was reloaded. Refresh this page to reconnect Asaron.");
    }
  }
}
