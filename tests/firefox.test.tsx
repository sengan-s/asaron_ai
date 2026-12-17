import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StaticArtifactPreview } from "../src/components/ArtifactPreview";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("Firefox integration", () => {
  it("opens Firefox's sidebar before yielding the user gesture and toggles it on toolbar clicks", async () => {
    vi.stubGlobal("__ASARON_FIREFOX__", true);
    const open = vi.fn().mockResolvedValue(undefined);
    const toggle = vi.fn().mockResolvedValue(undefined);
    const addListener = vi.fn();
    vi.stubGlobal("chrome", { sidebarAction: { open, toggle }, action: { onClicked: { addListener } } });
    const sidebar = await import("../src/background/sidebar");
    sidebar.setupSidePanelBehavior();
    const result = sidebar.openSidePanelForWindow(12);
    expect(open).toHaveBeenCalledExactlyOnceWith();
    expect(await result).toBe(true);
    addListener.mock.calls[0][0]();
    expect(toggle).toHaveBeenCalledOnce();
  });

  it("allows the floating sidebar fallback when Firefox rejects a missing user gesture", async () => {
    vi.stubGlobal("__ASARON_FIREFOX__", true);
    vi.stubGlobal("chrome", { sidebarAction: { open: vi.fn().mockRejectedValue(new Error("User gesture required")) } });
    const { openSidePanelForWindow } = await import("../src/background/sidebar");
    expect(await openSidePanelForWindow()).toBe(false);
  });

  it("preserves Chrome's sidebar API and selected window", async () => {
    vi.stubGlobal("__ASARON_FIREFOX__", false);
    const open = vi.fn().mockResolvedValue(undefined);
    const setPanelBehavior = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("chrome", { sidePanel: { open, setPanelBehavior } });
    const sidebar = await import("../src/background/sidebar");
    sidebar.setupSidePanelBehavior();
    expect(await sidebar.openSidePanelForWindow(42)).toBe(true);
    expect(open).toHaveBeenCalledExactlyOnceWith({ windowId: 42 });
    expect(setPanelBehavior).toHaveBeenCalledExactlyOnceWith({ openPanelOnActionClick: true });
  });

  it("defaults Firefox to Gemini direct mode without embedding credentials", async () => {
    vi.stubGlobal("__ASARON_FIREFOX__", true);
    const { DEFAULT_SETTINGS } = await import("../src/shared/models");
    expect(DEFAULT_SETTINGS.providerMode).toBe("byok");
    expect(DEFAULT_SETTINGS.selectedModel).toBe("gemini-3.5-flash-lite");
    expect(DEFAULT_SETTINGS.geminiApiKey).toBe("");
  });

  it("keeps generated artifact HTML in an opaque iframe with scripts and network access blocked", () => {
    const html = renderToStaticMarkup(<StaticArtifactPreview artifact={{
      title: "Untrusted output", language: "html", createdAt: 1,
      code: '<script>parent.document.body.textContent = "unsafe"</script><img src="https://example.com/track">'
    }} />);
    const frame = new JSDOM(html).window.document.querySelector("iframe")!;
    expect(frame.getAttribute("sandbox")).toBe("");
    expect(frame.hasAttribute("src")).toBe(false);
    const doc = new JSDOM(frame.getAttribute("srcdoc")!).window.document;
    expect(doc.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute("content"))
      .toContain("default-src 'none'");
  });
});
