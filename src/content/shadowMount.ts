const SHADOW_STYLES = `
:host {
  all: initial;
  position: fixed;
  inset: 0;
  z-index: 2147483646;
  pointer-events: none;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

@keyframes asaronPillIn {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.toolbar {
  position: fixed;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px 5px;
  border-radius: 999px;
  background: #0f172a;
  color: #f8fafc;
  border: 1px solid rgba(139, 92, 246, 0.45);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(52, 211, 153, 0.16);
  pointer-events: auto;
  font-size: 11px;
  animation: asaronPillIn 0.14s ease-out;
}

.toolbar button {
  all: unset;
  cursor: pointer;
  padding: 4px 8px;
  border-radius: 999px;
  font-weight: 500;
  color: #e2e8f0;
  transition: background 0.15s ease, color 0.15s ease;
}

.toolbar button:hover {
  background: linear-gradient(135deg, rgba(139, 92, 246, 0.38), rgba(52, 211, 153, 0.32));
  color: #ffffff;
}

.ocr-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.25);
  cursor: crosshair;
  pointer-events: auto;
}

.ocr-box {
  position: fixed;
  border: 2px solid #8b5cf6;
  background: rgba(139, 92, 246, 0.14);
  pointer-events: none;
}

.ocr-hint {
  position: fixed;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  padding: 7px 14px;
  border-radius: 999px;
  background: #0f172a;
  color: #f8fafc;
  font-size: 12px;
  font-weight: 500;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.3);
  pointer-events: none;
}
`;

export interface ShadowOverlayHost {
  host: HTMLElement;
  shadow: ShadowRoot;
  container: HTMLDivElement;
}

export function ensureShadowOverlayHost(): ShadowOverlayHost {
  const existing = document.querySelector<HTMLElement>("asaron-overlay");
  if (existing?.shadowRoot) {
    const existingContainer = existing.shadowRoot.querySelector<HTMLDivElement>("#asaron-root");
    if (existingContainer) {
      return { host: existing, shadow: existing.shadowRoot, container: existingContainer };
    }
  }

  const host = document.createElement("asaron-overlay");
  const shadow = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = SHADOW_STYLES;

  const container = document.createElement("div");
  container.id = "asaron-root";

  shadow.append(style, container);
  document.documentElement.appendChild(host);

  return { host, shadow, container };
}
