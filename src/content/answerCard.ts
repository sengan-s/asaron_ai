import type { AssistantMode } from "../shared/models";
import {
  CHAT_PORT_NAME,
  type ChatMessage,
  type ChatPortClientMessage,
  type ChatPortServerEvent,
  type RuntimeMessage,
  type ToolbarAction
} from "../shared/protocol";
import { renderFormattedText } from "./formatText";

const CARD_HISTORY_KEY = "asaron_card_history_v1";
const MAX_HISTORY_ITEMS = 10;

export interface CardHistoryItem {
  id: string;
  action: ToolbarAction;
  queryLabel: string;
  selectedContext: string;
  history: ChatMessage[];
  latestAnswer: string;
  updatedAt: number;
}

const CARD_STYLES = `
:host {
  all: initial;
  position: fixed;
  inset: 0;
  z-index: 2147483647;
  pointer-events: none;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

@keyframes asaronCardIn {
  from {
    opacity: 0;
    transform: translateY(8px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.card {
  position: fixed;
  width: 370px;
  max-width: calc(100vw - 24px);
  display: flex;
  flex-direction: column;
  border-radius: 14px;
  overflow: hidden;
  background: #0f172a;
  color: #f1f5f9;
  border: 1px solid rgba(148, 163, 184, 0.28);
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(139, 92, 246, 0.22);
  pointer-events: auto;
  animation: asaronCardIn 0.16s ease-out;
}

.accent-bar {
  height: 3px;
  width: 100%;
  background: linear-gradient(90deg, #8b5cf6 0%, #34d399 100%);
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 12px;
  background: #111827;
  border-bottom: 1px solid rgba(148, 163, 184, 0.18);
  cursor: move;
  user-select: none;
}

.title-wrap {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: linear-gradient(135deg, #8b5cf6, #34d399);
  flex-shrink: 0;
}

.title {
  font-size: 12.5px;
  font-weight: 600;
  color: #f8fafc;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

button {
  all: unset;
  cursor: pointer;
  border-radius: 7px;
  font-size: 11px;
  font-weight: 500;
  transition: opacity 0.15s ease, background 0.15s ease;
}

.icon-btn {
  padding: 4px 8px;
  background: rgba(255, 255, 255, 0.07);
  color: #cbd5e1;
}

.icon-btn:hover {
  background: rgba(255, 255, 255, 0.16);
  color: #ffffff;
}

.icon-btn:disabled {
  opacity: 0.4;
  cursor: default;
}

.chip-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px 0;
}

.context-chip {
  flex: 1;
  min-width: 0;
  display: inline-block;
  box-sizing: border-box;
  padding: 4px 9px;
  border-radius: 999px;
  font-size: 11px;
  color: #a7f3d0;
  background: rgba(139, 92, 246, 0.15);
  border: 1px solid rgba(52, 211, 153, 0.28);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.quick-ans-btn {
  flex-shrink: 0;
  padding: 4px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  color: #ffffff;
  background: linear-gradient(135deg, #8b5cf6, #10b981);
}

.quick-ans-btn:hover {
  opacity: 0.9;
}

.search-row {
  display: flex;
  gap: 6px;
  padding: 10px 12px 2px;
}

input {
  flex: 1;
  min-width: 0;
  box-sizing: border-box;
  border-radius: 8px;
  border: 1px solid rgba(148, 163, 184, 0.3);
  background: #020617;
  color: #f8fafc;
  padding: 7px 10px;
  font-size: 12px;
  font-family: inherit;
  outline: none;
}

input:focus {
  border-color: #8b5cf6;
  box-shadow: 0 0 0 2px rgba(139, 92, 246, 0.2);
}

.accent-btn {
  padding: 6px 11px;
  color: #ffffff;
  background: linear-gradient(135deg, #8b5cf6, #10b981);
}

.accent-btn:hover {
  opacity: 0.92;
}

.body {
  padding: 10px 12px;
  max-height: 250px;
  overflow-y: auto;
  font-size: 12.5px;
  line-height: 1.55;
  color: #e2e8f0;
}

.history-panel {
  padding: 8px 12px;
  max-height: 240px;
  overflow-y: auto;
  border-bottom: 1px solid rgba(148, 163, 184, 0.16);
  background: #0b1222;
}

.history-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  box-sizing: border-box;
  padding: 6px 8px;
  margin-bottom: 4px;
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.04);
  color: #e2e8f0;
  font-size: 11.5px;
  text-align: left;
}

.history-item:hover {
  background: rgba(139, 92, 246, 0.22);
}

.history-label {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.history-tag {
  flex-shrink: 0;
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(52, 211, 153, 0.18);
  color: #a7f3d0;
  text-transform: uppercase;
}

.turn-user {
  margin: 8px 0 6px;
  padding: 6px 9px;
  border-radius: 8px;
  background: rgba(139, 92, 246, 0.18);
  border: 1px solid rgba(139, 92, 246, 0.3);
  font-size: 11.5px;
  color: #ede9fe;
}

.loading {
  color: #94a3b8;
  font-size: 12px;
}

.error-box {
  margin-top: 6px;
  padding: 8px 10px;
  border-radius: 8px;
  background: rgba(159, 18, 57, 0.28);
  border: 1px solid rgba(251, 113, 133, 0.45);
  color: #fecdd3;
  font-size: 12px;
}

.error-actions {
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.footer {
  display: flex;
  gap: 6px;
  padding: 8px 12px 10px;
  border-top: 1px solid rgba(148, 163, 184, 0.16);
  background: #111827;
}
`;

export interface AnswerCardOpenParams {
  action: ToolbarAction;
  selectedText?: string;
  anchorRect?: DOMRect;
}

interface CardTurn {
  role: "user" | "assistant";
  content: string;
}

function actionTitle(action: ToolbarAction): string {
  const labels: Record<ToolbarAction, string> = {
    ans: "Asaron · Ans",
    explain: "Asaron · Explain",
    summarize: "Asaron · Summarize",
    rewrite: "Asaron · Rewrite",
    translate: "Asaron · Translate",
    search: "Asaron · Search"
  };
  return labels[action];
}

function actionToMode(action: ToolbarAction): AssistantMode {
  switch (action) {
    case "summarize":
      return "summarize";
    case "rewrite":
      return "write";
    case "translate":
      return "translate";
    default:
      return "chat";
  }
}

export function upsertCardHistoryList(
  existing: CardHistoryItem[],
  item: CardHistoryItem
): CardHistoryItem[] {
  const filtered = existing.filter((entry) => entry.id !== item.id);
  return [item, ...filtered].slice(0, MAX_HISTORY_ITEMS);
}

export function classifyExtensionError(message: string): {
  needsRefresh: boolean;
  needsSettings: boolean;
  readable: string;
} {
  const lower = message.toLowerCase();
  if (
    lower.includes("extension context invalidated") ||
    lower.includes("receiving end does not exist") ||
    lower.includes("runtime unavailable")
  ) {
    return {
      needsRefresh: true,
      needsSettings: false,
      readable: "Extension was updated or reloaded. Refresh this page to reconnect Asaron."
    };
  }
  if (
    lower.includes("no api key") ||
    lower.includes("missing") ||
    lower.includes("llm_api_key") ||
    lower.includes("401") ||
    lower.includes("unauthorized") ||
    lower.includes("incorrect api key")
  ) {
    return {
      needsRefresh: false,
      needsSettings: true,
      readable: message
    };
  }
  return {
    needsRefresh: false,
    needsSettings: false,
    readable: message
  };
}

export class AnswerCardController {
  private host: HTMLElement | null = null;
  private port: chrome.runtime.Port | null = null;
  private keyAc: AbortController | null = null;
  private dragAc: AbortController | null = null;
  private sessionId = "";
  private sessionQueryLabel = "";
  private history: ChatMessage[] = [];
  private memoryHistory: CardHistoryItem[] = [];
  private currentAction: ToolbarAction = "ans";
  private selectedContext = "";
  private latestAnswer = "";

  isOpen(): boolean {
    return Boolean(this.host && document.contains(this.host));
  }

  open(params: AnswerCardOpenParams): void {
    this.close();

    // Always start a completely fresh session
    this.sessionId = crypto.randomUUID();
    this.sessionQueryLabel = "";
    this.currentAction = params.action;
    this.selectedContext = params.selectedText?.trim() ?? "";
    this.history = [];
    this.latestAnswer = "";

    const host = document.createElement("asaron-answer-card");
    const shadow = host.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = CARD_STYLES;

    const card = document.createElement("div");
    card.className = "card";

    // Initial position near selection or top-right for Search
    const cardW = Math.min(370, window.innerWidth - 24);
    let left = Math.max(12, window.innerWidth - cardW - 56);
    let top = 84;
    if (params.anchorRect) {
      left = Math.max(12, Math.min(window.innerWidth - cardW - 12, params.anchorRect.left));
      const belowTop = params.anchorRect.bottom + 12;
      const aboveTop = params.anchorRect.top - 260;
      top =
        belowTop + 220 <= window.innerHeight
          ? belowTop
          : Math.max(12, Math.min(window.innerHeight - 240, aboveTop));
    }
    card.style.left = `${Math.round(left)}px`;
    card.style.top = `${Math.round(top)}px`;

    const accentBar = document.createElement("div");
    accentBar.className = "accent-bar";

    const header = document.createElement("div");
    header.className = "header";

    const titleWrap = document.createElement("div");
    titleWrap.className = "title-wrap";
    const dot = document.createElement("span");
    dot.className = "dot";
    const titleEl = document.createElement("span");
    titleEl.className = "title";
    titleEl.textContent = actionTitle(params.action);
    titleWrap.append(dot, titleEl);

    const headerActions = document.createElement("div");
    headerActions.className = "header-actions";

    const historyBtn = document.createElement("button");
    historyBtn.type = "button";
    historyBtn.className = "icon-btn";
    historyBtn.textContent = "History";

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "icon-btn";
    copyBtn.textContent = "Copy";
    copyBtn.disabled = true;

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "icon-btn";
    closeBtn.textContent = "×";
    closeBtn.title = "Close (Esc)";

    headerActions.append(historyBtn, copyBtn, closeBtn);
    header.append(titleWrap, headerActions);

    card.append(accentBar, header);

    // History drawer (collapsed unless user clicks History)
    const historyPanel = document.createElement("div");
    historyPanel.className = "history-panel";
    historyPanel.style.display = "none";
    card.appendChild(historyPanel);

    // Selected text chip + quick Ans button
    const chipRow = document.createElement("div");
    chipRow.className = "chip-row";
    const chip = document.createElement("span");
    chip.className = "context-chip";
    chipRow.appendChild(chip);

    let quickAnsBtn: HTMLButtonElement | null = null;
    if (params.action === "search") {
      quickAnsBtn = document.createElement("button");
      quickAnsBtn.type = "button";
      quickAnsBtn.className = "quick-ans-btn";
      quickAnsBtn.textContent = "Ans";
      quickAnsBtn.title = "Answer selected text directly";
      chipRow.appendChild(quickAnsBtn);
    }

    if (this.selectedContext) {
      chip.textContent = this.selectedContext;
      chip.title = this.selectedContext;
    } else {
      chipRow.style.display = "none";
    }
    card.appendChild(chipRow);

    // Search input row when action === "search"
    let searchInput: HTMLInputElement | null = null;
    if (params.action === "search") {
      const searchRow = document.createElement("div");
      searchRow.className = "search-row";
      searchInput = document.createElement("input");
      searchInput.type = "text";
      searchInput.placeholder = this.selectedContext
        ? "Ask anything about selected text..."
        : "Ask anything...";
      const goBtn = document.createElement("button");
      goBtn.type = "button";
      goBtn.className = "accent-btn";
      goBtn.textContent = "Ask";

      const submitSearch = () => {
        const q = searchInput?.value.trim() ?? "";
        if (!q) return;
        searchInput!.value = "";
        this.currentAction = "search";
        titleEl.textContent = actionTitle("search");
        this.sessionQueryLabel = q;
        const fullPrompt = this.selectedContext
          ? `Context:\n"${this.selectedContext}"\n\nQuestion: ${q}`
          : q;
        this.runTurn(fullPrompt, bodyEl, copyBtn, false, q);
      };

      searchInput.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          submitSearch();
        }
      });
      goBtn.addEventListener("click", submitSearch);

      searchRow.append(searchInput, goBtn);
      card.appendChild(searchRow);
    }

    // Scrollable body
    const bodyEl = document.createElement("div");
    bodyEl.className = "body";
    if (params.action === "search") {
      const hint = document.createElement("div");
      hint.className = "loading";
      hint.textContent = this.selectedContext
        ? 'Press Enter above or click "Ans" to solve the selected text.'
        : "Ask anything above and press Enter.";
      bodyEl.appendChild(hint);
    }
    card.appendChild(bodyEl);

    if (quickAnsBtn) {
      quickAnsBtn.addEventListener("click", () => {
        if (!this.selectedContext) return;
        this.currentAction = "ans";
        titleEl.textContent = actionTitle("ans");
        this.sessionQueryLabel = this.selectedContext;
        this.runTurn(this.selectedContext, bodyEl, copyBtn, false, this.selectedContext);
      });
    }

    // Follow-up input footer
    const footer = document.createElement("div");
    footer.className = "footer";
    const followUpInput = document.createElement("input");
    followUpInput.type = "text";
    followUpInput.placeholder = "Ask a follow-up...";
    const sendBtn = document.createElement("button");
    sendBtn.type = "button";
    sendBtn.className = "accent-btn";
    sendBtn.textContent = "Send";

    const submitFollowUp = () => {
      const q = followUpInput.value.trim();
      if (!q) return;
      followUpInput.value = "";
      this.runTurn(q, bodyEl, copyBtn, true, this.sessionQueryLabel || q);
    };

    followUpInput.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        submitFollowUp();
      }
    });
    sendBtn.addEventListener("click", submitFollowUp);

    footer.append(followUpInput, sendBtn);
    card.appendChild(footer);

    // History toggle
    historyBtn.addEventListener("click", async () => {
      const opening = historyPanel.style.display === "none";
      if (!opening) {
        historyPanel.style.display = "none";
        return;
      }
      historyPanel.style.display = "block";
      historyPanel.replaceChildren();
      const items = await this.loadHistory();
      if (items.length === 0) {
        const empty = document.createElement("div");
        empty.className = "loading";
        empty.textContent = "No recent questions yet.";
        historyPanel.appendChild(empty);
        return;
      }
      for (const item of items) {
        const row = document.createElement("button");
        row.type = "button";
        row.className = "history-item";
        const label = document.createElement("span");
        label.className = "history-label";
        label.textContent = item.queryLabel;
        const tag = document.createElement("span");
        tag.className = "history-tag";
        tag.textContent = item.action;
        row.append(label, tag);
        row.addEventListener("click", () => {
          historyPanel.style.display = "none";
          this.restoreHistoryItem(item, titleEl, chipRow, chip, bodyEl, copyBtn);
        });
        historyPanel.appendChild(row);
      }
    });

    // Copy button
    copyBtn.addEventListener("click", async () => {
      if (!this.latestAnswer) return;
      try {
        await navigator.clipboard.writeText(this.latestAnswer);
        copyBtn.textContent = "Copied!";
        window.setTimeout(() => {
          copyBtn.textContent = "Copy";
        }, 1400);
      } catch {
        // Ignore clipboard errors
      }
    });

    closeBtn.addEventListener("click", () => this.close());

    // Draggable header
    this.setupDrag(header, card);

    // Esc or normal outside click to close
    const keyAc = new AbortController();
    this.keyAc = keyAc;
    window.addEventListener(
      "keydown",
      (ev) => {
        if (ev.key === "Escape") this.close();
      },
      { capture: true, signal: keyAc.signal }
    );
    window.setTimeout(() => {
      if (keyAc.signal.aborted) return;
      window.addEventListener(
        "pointerdown",
        (ev) => {
          if (ev.button !== 0 && ev.pointerType === "mouse") return;
          const path = ev.composedPath();
          if (
            path.some(
              (node) =>
                node === host || (node instanceof HTMLElement && node.tagName === "ASARON-OVERLAY")
            )
          ) {
            return;
          }
          this.close();
        },
        { capture: true, signal: keyAc.signal }
      );
    }, 0);

    shadow.append(style, card);
    document.documentElement.appendChild(host);
    this.host = host;

    if (params.action === "search") {
      searchInput?.focus();
      window.requestAnimationFrame(() => searchInput?.focus());
      window.setTimeout(() => searchInput?.focus(), 25);
    } else if (this.selectedContext) {
      this.sessionQueryLabel = this.selectedContext;
      this.runTurn(this.selectedContext, bodyEl, copyBtn, false, this.selectedContext);
    }
  }

  close(): void {
    this.port?.disconnect();
    this.port = null;
    this.keyAc?.abort();
    this.keyAc = null;
    this.dragAc?.abort();
    this.dragAc = null;
    this.host?.remove();
    this.host = null;
  }

  private restoreHistoryItem(
    item: CardHistoryItem,
    titleEl: HTMLElement,
    chipRow: HTMLElement,
    chip: HTMLElement,
    bodyEl: HTMLElement,
    copyBtn: HTMLButtonElement
  ): void {
    this.port?.disconnect();
    this.port = null;
    this.sessionId = item.id;
    this.sessionQueryLabel = item.queryLabel;
    this.currentAction = item.action;
    this.selectedContext = item.selectedContext;
    this.history = [...item.history];
    this.latestAnswer = item.latestAnswer;

    titleEl.textContent = actionTitle(item.action);
    if (item.selectedContext) {
      chip.textContent = item.selectedContext;
      chip.title = item.selectedContext;
      chipRow.style.display = "flex";
    } else {
      chipRow.style.display = "none";
    }

    bodyEl.replaceChildren();
    for (let i = 0; i < item.history.length; i++) {
      const msg = item.history[i];
      if (msg.role === "user" && i > 0) {
        const qDiv = document.createElement("div");
        qDiv.className = "turn-user";
        qDiv.textContent = msg.content;
        bodyEl.appendChild(qDiv);
      } else if (msg.role === "assistant") {
        const ansWrap = document.createElement("div");
        renderFormattedText(ansWrap, msg.content);
        bodyEl.appendChild(ansWrap);
      }
    }
    copyBtn.disabled = !item.latestAnswer;
    bodyEl.scrollTop = bodyEl.scrollHeight;
  }

  private async loadHistory(): Promise<CardHistoryItem[]> {
    try {
      if (chrome?.storage?.local && chrome.runtime?.id) {
        const data = await chrome.storage.local.get(CARD_HISTORY_KEY);
        const list = data[CARD_HISTORY_KEY] as CardHistoryItem[] | undefined;
        if (Array.isArray(list)) {
          this.memoryHistory = list;
          return list;
        }
      }
    } catch {
      // Fallback to in-memory history
    }
    return this.memoryHistory;
  }

  private async saveCurrentToHistory(queryLabel: string): Promise<void> {
    if (!this.latestAnswer || this.history.length === 0) return;
    const item: CardHistoryItem = {
      id: this.sessionId || crypto.randomUUID(),
      action: this.currentAction,
      queryLabel: queryLabel.slice(0, 120),
      selectedContext: this.selectedContext,
      history: [...this.history],
      latestAnswer: this.latestAnswer,
      updatedAt: Date.now()
    };
    const existing = await this.loadHistory();
    const updated = upsertCardHistoryList(existing, item);
    this.memoryHistory = updated;
    try {
      if (chrome?.storage?.local && chrome.runtime?.id) {
        await chrome.storage.local.set({ [CARD_HISTORY_KEY]: updated });
      }
    } catch {
      // In-memory history still retained
    }
  }

  private setupDrag(header: HTMLElement, card: HTMLElement): void {
    this.dragAc?.abort();
    const ac = new AbortController();
    this.dragAc = ac;

    let dragging = false;
    let offsetX = 0;
    let offsetY = 0;

    header.addEventListener(
      "pointerdown",
      (ev) => {
        if ((ev.target as HTMLElement)?.closest("button")) return;
        dragging = true;
        const rect = card.getBoundingClientRect();
        offsetX = ev.clientX - rect.left;
        offsetY = ev.clientY - rect.top;
        header.setPointerCapture?.(ev.pointerId);
      },
      { signal: ac.signal }
    );

    window.addEventListener(
      "pointermove",
      (ev) => {
        if (!dragging) return;
        const rect = card.getBoundingClientRect();
        const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
        const maxTop = Math.max(8, window.innerHeight - 60);
        const nextLeft = Math.max(8, Math.min(maxLeft, ev.clientX - offsetX));
        const nextTop = Math.max(8, Math.min(maxTop, ev.clientY - offsetY));
        card.style.left = `${Math.round(nextLeft)}px`;
        card.style.top = `${Math.round(nextTop)}px`;
      },
      { signal: ac.signal }
    );

    window.addEventListener(
      "pointerup",
      () => {
        dragging = false;
      },
      { signal: ac.signal }
    );
  }

  private runTurn(
    userPrompt: string,
    bodyEl: HTMLElement,
    copyBtn: HTMLButtonElement,
    isFollowUp: boolean,
    historyLabel?: string
  ): void {
    if (!isFollowUp) {
      this.history = [];
    }

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: userPrompt,
      createdAt: Date.now()
    };
    const nextHistory = [...this.history, userMsg];
    this.history = nextHistory;

    const priorTurns: CardTurn[] = nextHistory
      .slice(0, -1)
      .map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content }));

    const renderState = (streamingText: string, errorText?: string) => {
      bodyEl.replaceChildren();

      for (let i = 0; i < priorTurns.length; i++) {
        const turn = priorTurns[i];
        if (turn.role === "user" && i > 0) {
          const qDiv = document.createElement("div");
          qDiv.className = "turn-user";
          qDiv.textContent = turn.content;
          bodyEl.appendChild(qDiv);
        } else if (turn.role === "assistant") {
          const ansWrap = document.createElement("div");
          renderFormattedText(ansWrap, turn.content);
          bodyEl.appendChild(ansWrap);
        }
      }

      if (isFollowUp) {
        const currentQ = document.createElement("div");
        currentQ.className = "turn-user";
        currentQ.textContent = userPrompt;
        bodyEl.appendChild(currentQ);
      }

      if (errorText) {
        const parsed = classifyExtensionError(errorText);
        const errBox = document.createElement("div");
        errBox.className = "error-box";
        const msgEl = document.createElement("div");
        msgEl.textContent = parsed.readable;
        errBox.appendChild(msgEl);

        const actions = document.createElement("div");
        actions.className = "error-actions";

        if (parsed.needsRefresh) {
          const refreshBtn = document.createElement("button");
          refreshBtn.type = "button";
          refreshBtn.className = "accent-btn";
          refreshBtn.textContent = "Refresh this page";
          refreshBtn.addEventListener("click", () => window.location.reload());
          actions.appendChild(refreshBtn);
        } else {
          const retryBtn = document.createElement("button");
          retryBtn.type = "button";
          retryBtn.className = "accent-btn";
          retryBtn.textContent = "Retry";
          retryBtn.addEventListener("click", () => {
            this.history = this.history.slice(0, -1);
            this.runTurn(userPrompt, bodyEl, copyBtn, isFollowUp, historyLabel);
          });
          actions.appendChild(retryBtn);

          if (parsed.needsSettings) {
            const settingsBtn = document.createElement("button");
            settingsBtn.type = "button";
            settingsBtn.className = "icon-btn";
            settingsBtn.textContent = "Open settings";
            settingsBtn.addEventListener("click", () => {
              chrome.runtime.sendMessage({ type: "OPEN_OPTIONS" } satisfies RuntimeMessage).catch(() => {});
            });
            actions.appendChild(settingsBtn);
          }
        }

        errBox.appendChild(actions);
        bodyEl.appendChild(errBox);
        return;
      }

      if (!streamingText) {
        const loading = document.createElement("div");
        loading.className = "loading";
        loading.textContent = "Thinking...";
        bodyEl.appendChild(loading);
      } else {
        const liveWrap = document.createElement("div");
        renderFormattedText(liveWrap, streamingText);
        bodyEl.appendChild(liveWrap);
      }

      bodyEl.scrollTop = bodyEl.scrollHeight;
    };

    renderState("");
    copyBtn.disabled = true;

    let port: chrome.runtime.Port;
    try {
      if (!chrome.runtime?.id) {
        throw new Error("Extension context invalidated");
      }
      this.port?.disconnect();
      port = chrome.runtime.connect({ name: CHAT_PORT_NAME });
      this.port = port;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Extension context invalidated";
      renderState("", msg);
      return;
    }

    const requestId = crypto.randomUUID();
    let accumulated = "";

    port.onMessage.addListener((ev: ChatPortServerEvent) => {
      if (ev.requestId !== requestId) return;
      if (ev.type === "CHUNK") {
        accumulated += ev.delta;
        this.latestAnswer = accumulated;
        renderState(accumulated);
      } else if (ev.type === "DONE") {
        if (accumulated) {
          this.latestAnswer = accumulated;
          this.history = [
            ...this.history,
            {
              id: crypto.randomUUID(),
              role: "assistant",
              content: accumulated,
              createdAt: Date.now()
            }
          ];
          copyBtn.disabled = false;
          this.saveCurrentToHistory(historyLabel || this.sessionQueryLabel || userPrompt);
        }
        port.disconnect();
      } else if (ev.type === "ERROR") {
        renderState("", ev.error);
        port.disconnect();
      }
    });

    port.onDisconnect.addListener(() => {
      const lastErr = chrome.runtime.lastError?.message;
      if (lastErr && !accumulated) {
        renderState("", lastErr);
      }
    });

    try {
      port.postMessage({
        type: "START_CHAT",
        requestId,
        mode: actionToMode(this.currentAction),
        action: isFollowUp ? undefined : this.currentAction,
        model: "",
        messages: nextHistory
      } satisfies ChatPortClientMessage);
    } catch (err: unknown) {
      renderState("", err instanceof Error ? err.message : "Extension context invalidated");
    }
  }
}
