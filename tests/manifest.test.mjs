import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createManifest } from "../scripts/manifest.mjs";

const source = JSON.parse(readFileSync(new URL("../public/manifest.json", import.meta.url), "utf8"));

describe("browser manifests", () => {
  it("builds a Firefox event page and native sidebar without Chrome-only privileges", () => {
    const firefox = createManifest(source, "firefox");
    expect(firefox.background).toEqual({ scripts: ["background.js"] });
    expect(firefox.sidebar_action.default_panel).toBe("sidepanel.html");
    expect(firefox).not.toHaveProperty("side_panel");
    expect(firefox).not.toHaveProperty("sandbox");
    expect(firefox.permissions).not.toContain("sidePanel");
    expect(firefox.host_permissions).toContain("https://generativelanguage.googleapis.com/*");
    expect(firefox.browser_specific_settings.gecko.id).toBeTruthy();
    expect(firefox.web_accessible_resources.flatMap((entry) => entry.resources)).not.toContain("artifact-sandbox.html");
    expect(source.background).toEqual({ service_worker: "background.js" });
  });

  it("preserves the Chrome manifest", () => {
    expect(createManifest(source, "chrome")).toEqual(source);
  });
});
