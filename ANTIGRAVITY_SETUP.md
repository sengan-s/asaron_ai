# Asaron — One-Paste Antigravity Setup

Share this file or paste the prompt below directly into **Antigravity** on any machine to automatically set up, build, and run **Asaron**.

---

## Prompt to Paste into Antigravity

> Clone and set up the **Asaron** Chrome extension from `https://github.com/sengan-s/asaron_ai.git` in the current workspace (or inspect the current folder if it is already cloned):
>
> 1. If `package.json` is not in the workspace yet, run `git clone https://github.com/sengan-s/asaron_ai.git asaron_ai` and work inside `asaron_ai`.
> 2. Install dependencies (`npm install` — on Windows PowerShell use `npm.cmd install` if `npm.ps1` is blocked).
> 3. Run verification and build the Chrome extension into `dist/`:
>    - `npm run typecheck`
>    - `npm test`
>    - `npm run build`
> 4. Ask me which AI mode I want to use:
>    - **Option A — Local Backend Proxy (Gemini / OpenAI / Anthropic / Ollama)**: Ask me for my own API key (do not hardcode or guess one), create `server/.env` from `server/.env.example` (for Google Gemini use `PORT=8787`, `LLM_PROVIDER=gemini`, `LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta`, `DEFAULT_MODEL=gemini-3.5-flash-lite`, `LLM_API_KEY=<my_key>`), start the backend server (`npm run server`) in the background, and verify `http://127.0.0.1:8787/health` returns `ok: true`.
>    - **Option B — Direct BYOK (no backend server needed)**: Skip starting the backend and remind me to switch **Model Routing Mode** to **Multi-Provider Direct BYOK** in the extension Settings page and enter my own API key there.
> 5. Print the exact `dist` folder path and clear 3-step instructions for loading it in `chrome://extensions` (**Developer mode** → **Load unpacked** → select `dist/`).

---

## Manual Quick Checklist (Reference)

```bash
git clone https://github.com/sengan-s/asaron_ai.git
cd asaron_ai
npm install
npm run typecheck
npm test
npm run build
```

### Optional Local Backend (`server/.env`)

Copy `server/.env.example` to `server/.env` and set your own key:

```env
PORT=8787
LLM_PROVIDER=gemini
LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta
LLM_API_KEY=your-own-api-key-here
DEFAULT_MODEL=gemini-3.5-flash-lite
BACKEND_AUTH_TOKEN=
```

Start the backend (`npm run server` or `run-backend.bat` on Windows), then verify `http://127.0.0.1:8787/health`.

### Load in Chrome

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select the generated **`dist/`** folder.
4. Highlight any text on a webpage for the selection toolbar (**Ans | Explain | Summarize | Rewrite | Translate | Search**), press **`Ctrl + C`** for AI Clipboard, or click/drag the floating **`A`** button (or press `Alt+Shift+S`) for the full Sidebar.
