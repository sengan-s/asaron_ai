import {
  CHAT_PORT_NAME,
  type ChatPortClientMessage,
  type ChatPortServerEvent,
  type RuntimeMessage
} from "../shared/protocol";
import { renderFormattedText } from "./formatText";

const SERP_STYLES = `
:host {
  all: initial;
  display: block;
  width: 100%;
  box-sizing: border-box;
  margin: 0 0 12px 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

.card {
  box-sizing: border-box;
  width: 100%;
  border-radius: 12px;
  border: 1px solid rgba(148, 163, 184, 0.3);
  background: #111827;
  color: #f1f5f9;
  padding: 9px 11px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.title {
  font-size: 11.5px;
  font-weight: 600;
  color: #e2e8f0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

button {
  all: unset;
  cursor: pointer;
  padding: 4px 8px;
  border-radius: 6px;
  font-size: 10.5px;
  font-weight: 500;
  background: #7c3aed;
  color: #ffffff;
}

button.secondary {
  background: #1e293b;
  color: #cbd5e1;
  border: 1px solid rgba(148, 163, 184, 0.28);
}

button:hover {
  opacity: 0.92;
}

.body {
  margin-top: 8px;
  max-height: 200px;
  overflow-y: auto;
  font-size: 12px;
  line-height: 1.5;
  color: #cbd5e1;
}

.body.collapsed {
  display: none;
}

.error {
  margin-top: 6px;
  font-size: 11px;
  color: #fda4af;
}
`;

export interface SerpSite {
  query: string;
  rhsCandidate: Element | null;
}

export function detectSerpSite(doc: Document, urlString: string): SerpSite | null {
  let url: URL;
  try {
    url = new URL(urlString);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  const q = url.searchParams.get("q")?.trim();
  if (!q) return null;

  if (host.includes("google.") && url.pathname === "/search") {
    return { query: q, rhsCandidate: doc.querySelector("#rhs") };
  }
  if (host.endsWith("bing.com") && url.pathname === "/search") {
    return { query: q, rhsCandidate: doc.querySelector("#b_context") };
  }
  if (host.endsWith("duckduckgo.com")) {
    return { query: q, rhsCandidate: doc.querySelector('[data-area="sidebar"]') };
  }
  if (host === "search.brave.com" && url.pathname === "/search") {
    return { query: q, rhsCandidate: doc.querySelector("#side-right") };
  }

  return null;
}

export function isUsableRightColumn(rect: { width: number; left: number }): boolean {
  return rect.width >= 240 && rect.left >= 500;
}

export class SerpCardController {
  private host: HTMLElement | null = null;
  private port: chrome.runtime.Port | null = null;
  private resizeAc: AbortController | null = null;
  private enabled = true;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.destroy();
    else this.mount();
  }

  mount(): void {
    if (!this.enabled || window.top !== window.self) return;
    const site = detectSerpSite(document, window.location.href);
    if (!site) return;

    if (this.host && document.contains(this.host)) return;

    const host = document.createElement("asaron-serp-card");
    const shadow = host.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = SERP_STYLES;

    const card = document.createElement("div");
    card.className = "card";

    const header = document.createElement("div");
    header.className = "header";

    const title = document.createElement("span");
    title.className = "title";
    title.textContent = `Asaron — "${site.query.slice(0, 24)}"`;

    const actions = document.createElement("div");
    actions.className = "actions";

    const askBtn = document.createElement("button");
    askBtn.type = "button";
    askBtn.textContent = "Ask AI";

    const sidebarBtn = document.createElement("button");
    sidebarBtn.type = "button";
    sidebarBtn.className = "secondary";
    sidebarBtn.textContent = "Sidebar";

    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "secondary";
    toggleBtn.textContent = "Hide";
    toggleBtn.style.display = "none";

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "secondary";
    closeBtn.textContent = "×";
    closeBtn.title = "Dismiss";

    actions.append(askBtn, sidebarBtn, toggleBtn, closeBtn);
    header.append(title, actions);

    const body = document.createElement("div");
    body.className = "body collapsed";

    const errBox = document.createElement("div");
    errBox.className = "error";

    closeBtn.addEventListener("click", () => this.destroy());

    toggleBtn.addEventListener("click", () => {
      const collapsed = body.classList.toggle("collapsed");
      toggleBtn.textContent = collapsed ? "Show" : "Hide";
    });

    askBtn.addEventListener("click", () => {
      errBox.textContent = "";
      body.classList.remove("collapsed");
      body.textContent = "Thinking...";
      toggleBtn.style.display = "inline-block";
      toggleBtn.textContent = "Hide";
      askBtn.textContent = "Running...";
      this.streamQuery(site.query, body, errBox, () => {
        askBtn.textContent = "Retry";
      });
    });

    sidebarBtn.addEventListener("click", () => {
      try {
        if (chrome.runtime?.id) {
          chrome.runtime
            .sendMessage({
              type: "DISPATCH_ACTION",
              action: {
                mode: "chat",
                prompt: site.query,
                createdAt: Date.now()
              }
            } satisfies RuntimeMessage)
            .catch(() => {});
        }
      } catch {
        // Ignore invalidated extension context.
      }
    });

    card.append(header, body, errBox);
    shadow.append(style, card);

    const placeOnRight = () => {
      const rhs = site.rhsCandidate;
      if (rhs && document.contains(rhs) && isUsableRightColumn(rhs.getBoundingClientRect())) {
        if (host.parentElement !== rhs) {
          rhs.prepend(host);
        }
        host.style.position = "";
        host.style.top = "";
        host.style.right = "";
        host.style.left = "";
        host.style.width = "100%";
        host.style.maxWidth = "340px";
        host.style.zIndex = "";
        return;
      }

      if (host.parentElement !== document.body) {
        document.body.appendChild(host);
      }
      const width = Math.min(300, Math.max(220, window.innerWidth - 64));
      host.style.position = "fixed";
      host.style.top = "128px";
      host.style.right = "42px";
      host.style.left = "auto";
      host.style.width = `${width}px`;
      host.style.maxWidth = `${width}px`;
      host.style.zIndex = "2147483640";
    };

    placeOnRight();
    this.resizeAc?.abort();
    this.resizeAc = new AbortController();
    window.addEventListener("resize", placeOnRight, { signal: this.resizeAc.signal });

    this.host = host;
  }

  destroy(): void {
    this.resizeAc?.abort();
    this.resizeAc = null;
    this.port?.disconnect();
    this.port = null;
    this.host?.remove();
    this.host = null;
  }

  private streamQuery(
    query: string,
    bodyEl: HTMLDivElement,
    errEl: HTMLDivElement,
    onFinish: () => void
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
      errEl.textContent = "Extension was reloaded. Refresh this page to reconnect Asaron.";
      onFinish();
      return;
    }

    const requestId = crypto.randomUUID();
    let text = "";
    let settled = false;

    port.onMessage.addListener((ev: ChatPortServerEvent) => {
      if (ev.requestId !== requestId) return;
      if (ev.type === "CHUNK") {
        text += ev.delta;
        renderFormattedText(bodyEl, text);
      } else if (ev.type === "DONE") {
        settled = true;
        onFinish();
        port.disconnect();
      } else if (ev.type === "ERROR") {
        settled = true;
        errEl.textContent = ev.error;
        onFinish();
        port.disconnect();
      }
    });

    port.onDisconnect.addListener(() => {
      const lastErr = chrome.runtime?.lastError?.message;
      if (!settled && !text) {
        errEl.textContent =
          lastErr || "Disconnected from Asaron background worker. Refresh this page and try again.";
        onFinish();
      }
    });

    try {
      port.postMessage({
        type: "START_CHAT",
        requestId,
        mode: "chat",
        model: "",
        messages: [
          {
            id: crypto.randomUUID(),
            role: "user",
            content: `Give a concise, compact answer (3 to 5 short bullet points max) for: "${query}"`,
            createdAt: Date.now()
          }
        ]
      } satisfies ChatPortClientMessage);
    } catch {
      errEl.textContent = "Extension was reloaded. Refresh this page to reconnect Asaron.";
      onFinish();
    }
  }
}
