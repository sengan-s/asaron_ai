import { build as viteBuild } from "vite";
import { build as esbuild } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { createManifest } from "./manifest.mjs";

const root = process.cwd();
const targetBrowser = process.argv.includes("--firefox") ? "firefox" : "chrome";
const firefox = targetBrowser === "firefox";
const outDir = firefox ? "dist-firefox" : "dist";
const distDir = path.join(root, outDir);
const define = {
  __ASARON_FIREFOX__: JSON.stringify(firefox),
  // Firefox's native browser namespace provides the Promise-based APIs we use.
  ...(firefox ? { chrome: "browser", "chrome.sidePanel": "undefined" } : {})
};

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

await viteBuild({ define, build: { outDir, target: firefox ? "firefox140" : "chrome120" } });

const manifest = JSON.parse(fs.readFileSync(path.join(root, "public/manifest.json"), "utf8"));
fs.writeFileSync(path.join(distDir, "manifest.json"), JSON.stringify(createManifest(manifest, targetBrowser), null, 2) + "\n");
if (firefox) {
  // Firefox uses a script-free, opaque-origin srcdoc iframe for artifact previews.
  fs.rmSync(path.join(distDir, "artifact-sandbox.html"), { force: true });
}

const pdfWorkerSrc = path.join(root, "node_modules/pdfjs-dist/build/pdf.worker.min.mjs");
if (fs.existsSync(pdfWorkerSrc)) {
  fs.copyFileSync(pdfWorkerSrc, path.join(distDir, "pdf.worker.min.mjs"));
}

await esbuild({
  entryPoints: [path.join(root, "src/background/index.ts")],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: firefox ? "firefox140" : "chrome120",
  define,
  outfile: path.join(distDir, "background.js"),
  minify: true,
  sourcemap: false
});

await esbuild({
  entryPoints: [path.join(root, "src/content/index.ts")],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: firefox ? "firefox140" : "chrome120",
  define,
  outfile: path.join(distDir, "content.js"),
  minify: true,
  sourcemap: false
});

console.log(`Built Asaron ${firefox ? "Firefox" : "Chrome/Edge"} MV3 extension into ${outDir}/`);
