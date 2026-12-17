/** Create a browser-specific manifest without changing the source manifest. */
export function createManifest(source, targetBrowser) {
  const manifest = structuredClone(source);
  if (targetBrowser !== "firefox") return manifest;

  manifest.permissions = manifest.permissions.filter((permission) => permission !== "sidePanel");
  manifest.background = { scripts: ["background.js"] };
  manifest.sidebar_action = {
    default_panel: manifest.side_panel.default_path,
    default_title: "Asaron",
    default_icon: manifest.icons,
    open_at_install: false
  };
  delete manifest.side_panel;
  delete manifest.sandbox;
  manifest.web_accessible_resources = manifest.web_accessible_resources.map((entry) => ({
    ...entry,
    resources: entry.resources.filter((resource) => resource !== "artifact-sandbox.html")
  }));
  manifest.browser_specific_settings = {
    gecko: {
      id: "asaron@local.extension",
      strict_min_version: "142.0",
      data_collection_permissions: {
        required: ["authenticationInfo", "websiteContent", "searchTerms", "personalCommunications"]
      }
    }
  };
  return manifest;
}
