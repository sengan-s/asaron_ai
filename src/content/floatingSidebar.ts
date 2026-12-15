import { loadSettings, saveSettings } from "../shared/storage";

const FLOATING_STYLES = `
:host {
  all: initial;
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 2147483645;
  pointer-events: none;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

.pill-wrap {
  position: fixed;
  right: 12px;
  top: 50%;
  transform: translateY(-50%);
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.pill-wrap.custom-pos {
  right: auto;
  transform: none;
}

.edge-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 9999px;
  border: 1px solid rgba(139, 92, 246, 0.55);
  background: linear-gradient(135deg, #1e1b4b 0%, #0f172a 100%);
  color: #f8fafc;
  font-size: 12px;
  font-weight: 700;
  cursor: grab;
  user-select: none;
  touch-action: none;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(52, 211, 153, 0.25);
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}

.edge-pill:active {
  cursor: grabbing;
}

.edge-pill:hover {
  transform: scale(1.08);
  box-shadow: 0 8px 22px rgba(139, 92, 246, 0.35), 0 0 0 2px rgba(52, 211, 153, 0.45);
  color: #ffffff;
}

.pill-hide {
  position: absolute;
  top: -5px;
  right: -5px;
  width: 14px;
  height: 14px;
  border-radius: 9999px;
  border: 1px solid rgba(148, 163, 184, 0.45);
  background: #0f172a;
  color: #e2e8f0;
  font-size: 10px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  cursor: pointer;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.15s ease, background 0.15s ease;
}

.pill-wrap:hover .pill-hide,
.pill-wrap:focus-within .pill-hide {
  opacity: 1;
  pointer-events: auto;
}

.pill-hide:hover {
  background: #dc2626;
  border-color: #f87171;
  color: #ffffff;
}

.hide-toast {
  position: fixed;
  right: 14px;
  bottom: 14px;
  padding: 7px 11px;
  border-radius: 9px;
  background: #0f172a;
  color: #e2e8f0;
  border: 1px solid rgba(139, 92, 246, 0.45);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45);
  font-size: 11px;
  pointer-events: none;
}

.drawer {
  position: fixed;
  top: 12px;
  right: 12px;
  bottom: 12px;
  width: 400px;
  max-width: calc(100vw - 24px);
  display: none;
  flex-direction: column;
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid rgba(148, 163, 184, 0.28);
  background: #020617;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
  pointer-events: auto;
}

.drawer.open {
  display: flex;
}

.drawer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  background: #0f172a;
  color: #e2e8f0;
  font-size: 11px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.2);
  cursor: move;
  user-select: none;
  touch-action: none;
}

.drawer-header button {
  all: unset;
  cursor: pointer;
  padding: 3px 8px;
  border-radius: 6px;
  color: #cbd5e1;
}

.drawer-header button:hover {
  background: rgba(255, 255, 255, 0.12);
}

iframe {
  flex: 1;
  width: 100%;
  border: none;
  background: #020617;
}
`;

const PILL_POS_STORAGE_KEY = "asaron_pill_pos_v1";

export class FloatingSidebarController {
  private host: HTMLElement | null = null;
  private shadow: ShadowRoot | null = null;
  private drawer: HTMLDivElement | null = null;
  private pillWrap: HTMLDivElement | null = null;
  private ac: AbortController | null = null;
  private iframeLoaded = false;
  private enabled = true;
  private isOpen = false;
  private onSidebarOpen?: () => void;

  setSidebarOpenHandler(handler: () => void): void {
    this.onSidebarOpen = handler;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.setOpen(false);
      if (this.pillWrap) this.pillWrap.style.display = "none";
    } else {
      this.ensureMounted();
      if (this.pillWrap) this.pillWrap.style.display = this.isOpen ? "none" : "inline-flex";
    }
  }

  mount(): void {
    if (window.top !== window.self) return;
    this.ensureMounted();
  }

  open(): void {
    if (!this.enabled) {
      this.enabled = true;
      this.persistEnabled(true);
    }
    this.ensureMounted();
    this.setOpen(true);
  }

  toggle(): void {
    if (!this.enabled) {
      this.enabled = true;
      this.persistEnabled(true);
      this.ensureMounted();
      this.setOpen(true);
      return;
    }
    this.ensureMounted();
    this.setOpen(!this.isOpen);
  }

  hideFloatingIcon(): void {
    this.setEnabled(false);
    this.persistEnabled(false);
    this.showHiddenToast();
  }

  private persistEnabled(enabled: boolean): void {
    try {
      if (!chrome?.storage?.local || !chrome.runtime?.id) return;
      loadSettings()
        .then((current) => saveSettings({ ...current, enableFloatingSidebar: enabled }))
        .catch(() => {});
    } catch {
      // Ignore invalidated extension context.
    }
  }

  private showHiddenToast(): void {
    if (!this.shadow) return;
    const prev = this.shadow.querySelector(".hide-toast");
    prev?.remove();
    const toast = document.createElement("div");
    toast.className = "hide-toast";
    toast.textContent = "Asaron icon hidden · Press Alt+Shift+S or click Eye in Sidebar to show";
    this.shadow.appendChild(toast);
    window.setTimeout(() => {
      toast.remove();
    }, 3000);
  }

  destroy(): void {
    this.ac?.abort();
    this.ac = null;
    this.host?.remove();
    this.host = null;
    this.shadow = null;
    this.drawer = null;
    this.pillWrap = null;
  }

  private clampPillPosition(wrap: HTMLDivElement, left: number, top: number): void {
    const size = 28;
    const maxLeft = Math.max(8, window.innerWidth - size - 8);
    const maxTop = Math.max(8, window.innerHeight - size - 8);
    const clampedLeft = Math.max(8, Math.min(maxLeft, Math.round(left)));
    const clampedTop = Math.max(8, Math.min(maxTop, Math.round(top)));
    wrap.classList.add("custom-pos");
    wrap.style.left = `${clampedLeft}px`;
    wrap.style.top = `${clampedTop}px`;
  }

  private savePillPosition(left: number, top: number): void {
    try {
      if (!chrome?.storage?.local || !chrome.runtime?.id) return;
      void chrome.storage.local.set({ [PILL_POS_STORAGE_KEY]: { left, top } });
    } catch {
      // Ignore invalidated extension context.
    }
  }

  private restorePillPosition(wrap: HTMLDivElement): void {
    try {
      if (!chrome?.storage?.local || !chrome.runtime?.id) return;
      chrome.storage.local
        .get(PILL_POS_STORAGE_KEY)
        .then((res) => {
          const saved = res[PILL_POS_STORAGE_KEY] as { left?: number; top?: number } | undefined;
          if (typeof saved?.left === "number" && typeof saved?.top === "number") {
            this.clampPillPosition(wrap, saved.left, saved.top);
          }
        })
        .catch(() => {});
    } catch {
      // Ignore invalidated extension context.
    }
  }

  private ensureMounted(): void {
    if (this.host && document.contains(this.host)) return;
    if (window.top !== window.self) return;

    this.ac?.abort();
    const ac = new AbortController();
    this.ac = ac;

    const host = document.createElement("asaron-floating-sidebar");
    const shadow = host.attachShadow({ mode: "open" });
    this.shadow = shadow;

    const style = document.createElement("style");
    style.textContent = FLOATING_STYLES;

    const pillWrap = document.createElement("div");
    pillWrap.className = "pill-wrap";
    pillWrap.style.display = this.enabled ? "inline-flex" : "none";

    const pill = document.createElement("button");
    pill.type = "button";
    pill.className = "edge-pill";
    pill.textContent = "A";
    pill.title = "Drag anywhere · Click to toggle Asaron Sidebar (Alt+Shift+S)";
    pill.setAttribute("aria-label", "Open Asaron Sidebar");

    const hideBtn = document.createElement("button");
    hideBtn.type = "button";
    hideBtn.className = "pill-hide";
    hideBtn.textContent = "×";
    hideBtn.title = "Hide floating icon";
    hideBtn.setAttribute("aria-label", "Hide floating icon");
    const stopHideEvent = (ev: Event) => {
      ev.preventDefault();
      ev.stopPropagation();
    };
    hideBtn.addEventListener("pointerdown", stopHideEvent);
    hideBtn.addEventListener("mousedown", stopHideEvent);
    hideBtn.addEventListener("click", (ev) => {
      stopHideEvent(ev);
      this.hideFloatingIcon();
    });

    pillWrap.append(pill, hideBtn);

    let draggingPill = false;
    let movedPill = false;
    let suppressNextClick = false;
    let startX = 0;
    let startY = 0;
    let offsetX = 0;
    let offsetY = 0;

    pill.addEventListener("mousedown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });

    pill.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      draggingPill = true;
      movedPill = false;
      startX = ev.clientX;
      startY = ev.clientY;
      const rect = pillWrap.getBoundingClientRect();
      offsetX = ev.clientX - rect.left;
      offsetY = ev.clientY - rect.top;
      pill.setPointerCapture?.(ev.pointerId);
    });

    window.addEventListener(
      "pointermove",
      (ev) => {
        if (!draggingPill) return;
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (!movedPill && Math.hypot(dx, dy) < 4) return;
        movedPill = true;
        this.clampPillPosition(pillWrap, ev.clientX - offsetX, ev.clientY - offsetY);
      },
      { signal: ac.signal }
    );

    const stopPillDrag = () => {
      if (!draggingPill) return;
      draggingPill = false;
      if (movedPill) {
        suppressNextClick = true;
        const rect = pillWrap.getBoundingClientRect();
        this.savePillPosition(rect.left, rect.top);
        window.setTimeout(() => {
          suppressNextClick = false;
        }, 50);
      }
    };
    window.addEventListener("pointerup", stopPillDrag, { signal: ac.signal });
    window.addEventListener("pointercancel", stopPillDrag, { signal: ac.signal });

    pill.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (suppressNextClick) {
        suppressNextClick = false;
        return;
      }
      this.toggle();
    });

    const drawer = document.createElement("div");
    drawer.className = "drawer";

    const header = document.createElement("div");
    header.className = "drawer-header";
    const title = document.createElement("span");
    title.textContent = "Asaron Sidebar";
    const headerBtns = document.createElement("div");
    headerBtns.style.display = "flex";
    headerBtns.style.gap = "4px";
    const hideDrawerPillBtn = document.createElement("button");
    hideDrawerPillBtn.type = "button";
    hideDrawerPillBtn.textContent = "Hide A";
    hideDrawerPillBtn.title = "Hide floating A icon";
    hideDrawerPillBtn.addEventListener("click", () => this.hideFloatingIcon());
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "Close";
    closeBtn.addEventListener("click", () => this.setOpen(false));
    headerBtns.append(hideDrawerPillBtn, closeBtn);
    header.append(title, headerBtns);

    let draggingDrawer = false;
    let drawerOffsetX = 0;
    let drawerOffsetY = 0;

    header.addEventListener("pointerdown", (ev) => {
      if ((ev.target as HTMLElement | null)?.closest("button")) return;
      ev.preventDefault();
      draggingDrawer = true;
      const rect = drawer.getBoundingClientRect();
      drawerOffsetX = ev.clientX - rect.left;
      drawerOffsetY = ev.clientY - rect.top;
      drawer.style.left = `${Math.round(rect.left)}px`;
      drawer.style.top = `${Math.round(rect.top)}px`;
      drawer.style.right = "auto";
      drawer.style.bottom = "auto";
      drawer.style.height = `${Math.round(rect.height)}px`;
      const frame = drawer.querySelector("iframe");
      if (frame) frame.style.pointerEvents = "none";
      header.setPointerCapture?.(ev.pointerId);
    });

    window.addEventListener(
      "pointermove",
      (ev) => {
        if (!draggingDrawer) return;
        const rect = drawer.getBoundingClientRect();
        const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
        const maxTop = Math.max(8, window.innerHeight - 60);
        const nextLeft = Math.max(8, Math.min(maxLeft, ev.clientX - drawerOffsetX));
        const nextTop = Math.max(8, Math.min(maxTop, ev.clientY - drawerOffsetY));
        drawer.style.left = `${Math.round(nextLeft)}px`;
        drawer.style.top = `${Math.round(nextTop)}px`;
      },
      { signal: ac.signal }
    );

    const stopDrawerDrag = () => {
      if (!draggingDrawer) return;
      draggingDrawer = false;
      const frame = drawer.querySelector("iframe");
      if (frame) frame.style.pointerEvents = "";
    };
    window.addEventListener("pointerup", stopDrawerDrag, { signal: ac.signal });
    window.addEventListener("pointercancel", stopDrawerDrag, { signal: ac.signal });

    window.addEventListener(
      "resize",
      () => {
        if (pillWrap.classList.contains("custom-pos")) {
          const rect = pillWrap.getBoundingClientRect();
          this.clampPillPosition(pillWrap, rect.left, rect.top);
        }
        if (drawer.style.left && drawer.classList.contains("open")) {
          const rect = drawer.getBoundingClientRect();
          const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
          const maxTop = Math.max(8, window.innerHeight - 60);
          drawer.style.left = `${Math.round(Math.max(8, Math.min(maxLeft, rect.left)))}px`;
          drawer.style.top = `${Math.round(Math.max(8, Math.min(maxTop, rect.top)))}px`;
        }
      },
      { signal: ac.signal }
    );

    drawer.appendChild(header);
    shadow.append(style, pillWrap, drawer);
    document.documentElement.appendChild(host);

    this.host = host;
    this.pillWrap = pillWrap;
    this.drawer = drawer;
    this.restorePillPosition(pillWrap);
  }

  private setOpen(open: boolean): void {
    this.isOpen = open;
    if (!this.drawer || !this.pillWrap) return;

    if (open) {
      this.onSidebarOpen?.();
      if (!this.iframeLoaded) {
        try {
          if (!chrome.runtime?.id) {
            throw new Error("Extension context invalidated");
          }
          const iframe = document.createElement("iframe");
          iframe.src = chrome.runtime.getURL("sidepanel.html?embedded=1");
          this.drawer.appendChild(iframe);
          this.iframeLoaded = true;
        } catch {
          if (!this.drawer.querySelector(".asaron-reload-msg")) {
            const msg = document.createElement("div");
            msg.className = "asaron-reload-msg";
            msg.style.padding = "16px";
            msg.style.fontSize = "12px";
            msg.style.color = "#fecdd3";
            msg.textContent =
              "Asaron was updated or reloaded. Refresh this page to load the sidebar.";
            this.drawer.appendChild(msg);
          }
        }
      }
      this.drawer.classList.add("open");
      this.pillWrap.style.display = "none";
    } else {
      this.drawer.classList.remove("open");
      this.pillWrap.style.display = this.enabled ? "inline-flex" : "none";
    }
  }
}
