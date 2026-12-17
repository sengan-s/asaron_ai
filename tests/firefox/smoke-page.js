/* global browser, SMOKE_ORIGIN */
(async () => {
  const checks = [];
  const progress = () => fetch(SMOKE_ORIGIN + "/step/" + checks.length);
  await progress();
  const assert = (condition, message) => { if (!condition) throw new Error(message); checks.push(message); };
  const waitFor = async (fn) => {
    const until = Date.now() + 12000;
    while (Date.now() < until) {
      try { const value = await fn(); if (value) return value; } catch { /* wait for page startup */ }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error("Timed out waiting for test UI: " + fn.toString());
  };
  const frame = (page) => {
    const el = document.createElement("iframe");
    el.src = browser.runtime.getURL(page);
    el.style = "width:900px;height:900px";
    document.body.append(el);
    return el;
  };
  try {
    const pending = await browser.runtime.sendMessage({ type: "GET_PENDING_ACTION" });
    assert(pending.ok && pending.data === null, "Firefox background messaging works");
    assert((await browser.sidebarAction.getPanel({})).endsWith("sidepanel.html"), "Native Firefox sidebar is registered");

    const options = frame("options.html");
    const keyInput = await waitFor(() => options.contentDocument?.getElementById("gemini-api-key"));
    assert(keyInput.type === "password" && keyInput.value === "", "Gemini direct mode opens with an empty masked key field");
    const model = [...options.contentDocument.querySelectorAll("select")].find((select) => select.value === "gemini-3.5-flash-lite");
    assert(Boolean(model), "Gemini Flash Lite is the default model");
    const setter = Object.getOwnPropertyDescriptor(options.contentWindow.HTMLInputElement.prototype, "value").set;
    setter.call(keyInput, "asaron-smoke-test-key");
    keyInput.dispatchEvent(new options.contentWindow.Event("input", { bubbles: true }));
    const saved = await waitFor(async () => (await browser.storage.local.get("asaron_settings_v1")).asaron_settings_v1);
    assert(saved.geminiApiKey === "asaron-smoke-test-key" && saved.providerMode === "byok", "Options persist the key locally and keep direct routing");

    const panel = frame("sidepanel.html");
    await waitFor(() => panel.contentDocument?.querySelector("textarea"));
    assert(panel.contentDocument.body.textContent.includes("Asaron"), "Built sidebar UI renders in Firefox");
    await progress();
    const response = await new Promise((resolve, reject) => {
      setTimeout(() => reject(new Error("Gemini port timed out")), 5000);
      const port = browser.runtime.connect({ name: "asaron-chat-stream" });
      let text = "";
      port.onMessage.addListener((event) => {
        if (event.type === "CHUNK") text += event.delta;
        if (event.type === "DONE") { port.disconnect(); resolve(text); }
        if (event.type === "ERROR") { port.disconnect(); reject(new Error(event.error)); }
      });
      port.postMessage({ type: "START_CHAT", requestId: "smoke", mode: "chat", model: "gemini-3.5-flash-lite", messages: [{ id: "1", role: "user", content: "Hello test", createdAt: 1 }] });
    });
    assert(response === "Hello from Firefox", "Gemini SSE response streams through the real background port (mock API)");

    const tab = await browser.tabs.create({ url: SMOKE_ORIGIN + "/page", active: true });
    const context = await waitFor(async () => {
      const value = await browser.tabs.sendMessage(tab.id, { type: "GET_PAGE_CONTEXT" });
      return value.ok && value.data.content.includes("synthetic test content") ? value : null;
    });
    assert(context.ok, "Content script extracts the fixture page");
    const opened = await browser.tabs.sendMessage(tab.id, { type: "OPEN_FLOATING_SIDEBAR" });
    assert(opened.ok, "Floating sidebar opens through content messaging");

    await browser.storage.local.set({ asaron_active_artifact_v1: { title: "Static test", language: "html", code: '<h1>Static artifact</h1><script>parent.postMessage("UNSAFE", "*")</script>', createdAt: 1 } });
    const preview = frame("artifacts.html");
    const sandbox = await waitFor(() => preview.contentDocument?.querySelector("iframe"));
    assert(sandbox.hasAttribute("srcdoc") && sandbox.getAttribute("sandbox") === "", "Firefox artifacts use a script-free opaque sandbox");
    await fetch(SMOKE_ORIGIN + "/result", { method: "POST", body: JSON.stringify({ ok: true, checks }) });
  } catch (error) {
    await fetch(SMOKE_ORIGIN + "/result", { method: "POST", body: JSON.stringify({ ok: false, checks, error: String(error), stack: error.stack }) });
  }
})();
