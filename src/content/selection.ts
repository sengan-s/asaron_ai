import type { CaptureRect, RuntimeMessage, ToolbarAction } from "../shared/protocol";
import { ensureShadowOverlayHost } from "./shadowMount";

export class SelectionToolbarController {
  private toolbarEl: HTMLDivElement | null = null;
  private enabled = true;
  private abortController: AbortController | null = null;
  private onAction?: (action: ToolbarAction, selectedText: string, rect: DOMRect) => void;

  setActionHandler(handler: (action: ToolbarAction, selectedText: string, rect: DOMRect) => void): void {
    this.onAction = handler;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.hide();
  }

  mount(): void {
    this.abortController?.abort();
    const ac = new AbortController();
    this.abortController = ac;

    document.addEventListener(
      "pointerup",
      (ev) => {
        if (!this.enabled) return;
        const target = ev.target as Node | null;
        if (target instanceof HTMLElement && target.tagName === "ASARON-OVERLAY") {
          return;
        }
        window.setTimeout(() => this.evaluateSelection(), 20);
      },
      { signal: ac.signal }
    );

    document.addEventListener(
      "pointerdown",
      (ev) => {
        const target = ev.target as Node | null;
        if (target instanceof HTMLElement && target.tagName === "ASARON-OVERLAY") {
          return;
        }
        this.hide();
      },
      { signal: ac.signal }
    );

    window.addEventListener(
      "scroll",
      () => {
        if (this.toolbarEl) this.hide();
      },
      { capture: true, passive: true, signal: ac.signal }
    );
  }

  destroy(): void {
    this.abortController?.abort();
    this.hide();
  }

  private evaluateSelection(): void {
    const selection = window.getSelection();
    const text = selection?.toString().trim() ?? "";
    if (!selection || selection.rangeCount === 0 || text.length < 2) {
      this.hide();
      return;
    }

    const rect = selection.getRangeAt(0).getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      this.hide();
      return;
    }

    this.show(rect, text.slice(0, 8000));
  }

  private show(rect: DOMRect, selectedText: string): void {
    const { container } = ensureShadowOverlayHost();
    this.hide();

    const bar = document.createElement("div");
    bar.className = "toolbar";

    // Prevent clearing the page text selection when pressing toolbar buttons
    bar.addEventListener("mousedown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    bar.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });

    const actions: Array<{ id: ToolbarAction; label: string }> = [
      { id: "ans", label: "Ans" },
      { id: "explain", label: "Explain" },
      { id: "summarize", label: "Summarize" },
      { id: "rewrite", label: "Rewrite" },
      { id: "translate", label: "Translate" },
      { id: "search", label: "Search" }
    ];

    for (const act of actions) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = act.label;
      btn.addEventListener("mousedown", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
      });
      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this.hide();
        this.onAction?.(act.id, selectedText, rect);
      });
      bar.appendChild(btn);
    }

    container.appendChild(bar);

    // Position just above the selection (flipping below if near top) and clamp inside viewport
    const measured = bar.getBoundingClientRect();
    const barW = measured.width || 330;
    const barH = measured.height || 30;
    const aboveTop = rect.top - barH - 8;
    const top =
      aboveTop >= 8
        ? aboveTop
        : Math.max(8, Math.min(window.innerHeight - barH - 8, rect.bottom + 8));
    const left = Math.max(8, Math.min(window.innerWidth - barW - 8, rect.left));

    bar.style.top = `${Math.round(top)}px`;
    bar.style.left = `${Math.round(left)}px`;

    this.toolbarEl = bar;
  }

  private hide(): void {
    this.toolbarEl?.remove();
    this.toolbarEl = null;
  }
}

export function startRegionOcrSelector(onCancel?: () => void): void {
  const { container } = ensureShadowOverlayHost();
  container.querySelector(".ocr-backdrop")?.remove();
  container.querySelector(".ocr-hint")?.remove();

  const backdrop = document.createElement("div");
  backdrop.className = "ocr-backdrop";

  const hint = document.createElement("div");
  hint.className = "ocr-hint";
  hint.textContent = "Drag to select region for OCR (Esc to cancel)";

  const box = document.createElement("div");
  box.className = "ocr-box";
  box.style.display = "none";

  backdrop.appendChild(box);
  container.append(backdrop, hint);

  let startX = 0;
  let startY = 0;
  let dragging = false;

  const cleanup = () => {
    window.removeEventListener("keydown", onKeyDown, true);
    backdrop.remove();
    hint.remove();
  };

  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === "Escape") {
      cleanup();
      onCancel?.();
    }
  };
  window.addEventListener("keydown", onKeyDown, true);

  backdrop.addEventListener("pointerdown", (ev) => {
    dragging = true;
    startX = ev.clientX;
    startY = ev.clientY;
    box.style.display = "block";
    box.style.left = `${startX}px`;
    box.style.top = `${startY}px`;
    box.style.width = "0px";
    box.style.height = "0px";
  });

  backdrop.addEventListener("pointermove", (ev) => {
    if (!dragging) return;
    const x = Math.min(startX, ev.clientX);
    const y = Math.min(startY, ev.clientY);
    const width = Math.abs(ev.clientX - startX);
    const height = Math.abs(ev.clientY - startY);
    box.style.left = `${x}px`;
    box.style.top = `${y}px`;
    box.style.width = `${width}px`;
    box.style.height = `${height}px`;
  });

  backdrop.addEventListener("pointerup", (ev) => {
    if (!dragging) return;
    dragging = false;

    const rect: CaptureRect = {
      x: Math.min(startX, ev.clientX),
      y: Math.min(startY, ev.clientY),
      width: Math.abs(ev.clientX - startX),
      height: Math.abs(ev.clientY - startY),
      devicePixelRatio: window.devicePixelRatio || 1
    };

    cleanup();
    if (rect.width < 12 || rect.height < 12) return;

    window.requestAnimationFrame(async () => {
      try {
        await chrome.runtime.sendMessage({
          type: "CAPTURE_VISIBLE_REGION",
          rect
        } satisfies RuntimeMessage);
        await chrome.runtime.sendMessage({ type: "OPEN_SIDEPANEL" } satisfies RuntimeMessage);
      } catch {
        // Ignore if extension context reloaded
      }
    });
  });
}
