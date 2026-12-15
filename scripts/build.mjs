import { build as viteBuild } from "vite";
import { build as esbuild } from "esbuild";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const distDir = path.join(root, "dist");

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

await viteBuild();

const pdfWorkerSrc = path.join(root, "node_modules/pdfjs-dist/build/pdf.worker.min.mjs");
if (fs.existsSync(pdfWorkerSrc)) {
  fs.copyFileSync(pdfWorkerSrc, path.join(distDir, "pdf.worker.min.mjs"));
}

await esbuild({
  entryPoints: [path.join(root, "src/background/index.ts")],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome120",
  outfile: path.join(distDir, "background.js"),
  minify: true,
  sourcemap: false
});

await esbuild({
  entryPoints: [path.join(root, "src/content/index.ts")],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome120",
  outfile: path.join(distDir, "content.js"),
  minify: true,
  sourcemap: false
});

console.log("Built Asaron Chrome MV3 extension into dist/");
