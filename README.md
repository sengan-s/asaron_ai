# Asaron (Clean-Room MV3 Extension)

A customizable, clean-room Manifest V3 AI sidebar extension built with TypeScript, React 19, Tailwind CSS v4, Shadow DOM UI isolation, Readability + Turndown, `pdfjs-dist`, and streaming SSE via your own backend or multi-provider BYOK keys.

## Features

- **Multi-Provider BYOK + Own Backend**: Supports your own Node proxy (`server/index.ts`) plus direct native adapters for **OpenAI**, **Google Gemini**, **Anthropic Claude**, and local **Ollama**.
- **6 Workspace Modes**: Chat, Multi-Model Compare, Writing & Grammar Assistant (with **Insert into Page**), Page/YouTube/PDF Summarize, Translate (with IndexedDB cache), and Region OCR (`Alt+Shift+O`).
- **In-Page Integrations**: Floating Shadow DOM sidebar drawer (`Alt+Shift+S`), floating text-selection toolbar (Explain / Summarize / Rewrite / Translate), and Search Engine AI Answer Card (Google / Bing / DuckDuckGo / Brave).
- **Custom Prompt Library**: Create, edit, and run custom prompt templates (`{{text}}`, `{{lang}}`).
- **Sandboxed Artifacts**: Preview generated HTML/SVG blocks inside an isolated MV3 `sandbox` iframe (`artifact-sandbox.html`).
- **Client-Side PDF Extraction**: Uses `pdfjs-dist` to extract text from active PDF tabs or uploaded local PDFs.
- **Customizable Branding & Theme**: Configure Brand Name, Light/Dark/System theme, and Accent Color in Options.

## Commands

```bash
npm.cmd install
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

## Load in Chrome

1. Run `npm.cmd run build` to produce `dist/`.
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `f:\wkspc\ai-sidebar-extension\dist`.
3. Configure API keys in the extension's **Options** page (Direct BYOK) or copy `server\.env.example` to `server\.env` and run `run-backend.bat`.
## Firefox desktop (142 or later)

Run `npm ci` and `npm run build:firefox` from the repository root.
In Firefox, open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**,
and select `dist-firefox/manifest.json`. Repeat after restarting Firefox.

Settings opens on first install. Direct BYOK and Gemini 3.5 Flash Lite are selected by default.
Enter your own Gemini API key in Settings. Firefox saves it locally.
**Automatic answers are enabled by default.** Copied webpage text and supported search
queries can be sent to the selected provider and count against your quota. Disable
auto-answer on copy and the search answer card in Settings before entering a key
if you prefer manual requests.

Click Asaron in the extensions menu for the native sidebar or press Alt+Shift+S on a
regular webpage for the floating sidebar. Firefox artifact previews are static.

After building, run `npm run lint:firefox`, `npm run test:firefox` (isolated profile,
mock Gemini response, optional `FIREFOX_BINARY` path), or `npm run package:firefox`
to create an unsigned ZIP in `web-ext-artifacts/`.
