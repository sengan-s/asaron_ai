// Exercise the built extension in an isolated Firefox profile. No real API key is used.
import fs from "node:fs/promises";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";
import webExt from "web-ext";

const root = fileURLToPath(new URL("../", import.meta.url));
const workRoot = path.join(root, ".firefox-smoke");
await fs.mkdir(workRoot, { recursive: true });
const sourceDir = await fs.mkdtemp(path.join(workRoot, "run-"));
await fs.cp(path.join(root, "dist-firefox"), sourceDir, { recursive: true });

let finish;
const completed = new Promise((resolve) => { finish = resolve; });
const server = http.createServer(async (req, res) => {
  console.log(req.method, req.url);
  if (req.url === "/result" && req.method === "POST") {
    let body = "";
    for await (const chunk of req) body += chunk;
    res.end("ok");
    finish(JSON.parse(body));
    return;
  }
  res.setHeader("Content-Type", "text/html");
  res.end('<!doctype html><html><head><title>Asaron Firefox fixture</title></head><body><article><h1>Asaron Firefox fixture</h1><p>This local page contains sample text for the Asaron Firefox compatibility smoke test. The assistant should extract this article and display its floating sidebar without contacting an external AI provider.</p><p>Only synthetic test content is used. The Gemini response is supplied by a test fixture, and no real credentials or browsing data are read.</p></article></body></html>');
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const manifestPath = path.join(sourceDir, "manifest.json");
const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
manifest.host_permissions.push("http://127.0.0.1/*");
manifest.background.scripts.unshift("smoke-gemini.js");
manifest.background.scripts.push("smoke-start.js");
await fs.writeFile(manifestPath, JSON.stringify(manifest));
await fs.copyFile(path.join(root, "tests/firefox/smoke-gemini.js"), path.join(sourceDir, "smoke-gemini.js"));
await fs.copyFile(path.join(root, "tests/firefox/smoke-page.js"), path.join(sourceDir, "smoke-page.js"));
await fs.writeFile(path.join(sourceDir, "smoke-config.js"), `globalThis.SMOKE_ORIGIN = ${JSON.stringify(origin)};`);
await fs.writeFile(path.join(sourceDir, "smoke.html"), '<!doctype html><html><body><script src="smoke-config.js"></script><script src="smoke-page.js"></script></body></html>');
await fs.writeFile(path.join(sourceDir, "smoke-start.js"), 'browser.tabs.create({url: browser.runtime.getURL("smoke.html")});');

let runner;
let timer;
try {
  runner = await webExt.cmd.run({
    sourceDir,
    artifactsDir: path.join(root, "web-ext-artifacts"),
    firefox: process.env.FIREFOX_BINARY || (process.platform === "win32" ? "C:\\Program Files\\Mozilla Firefox\\firefox.exe" : "firefox"),
    args: ["-headless"],
    noInput: true,
    noReload: true,
    startUrl: ["about:blank"]
  });
  const report = await Promise.race([
    completed,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Firefox smoke test timed out")), 45000); })
  ]);
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exitCode = 1;
} finally {
  clearTimeout(timer);
  if (runner) await runner.exit();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  // Only remove the unique test-copy directory created under this workspace.
  const relative = path.relative(workRoot, sourceDir);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("Unsafe smoke cleanup path");
  await fs.rm(sourceDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
