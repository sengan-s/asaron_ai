import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseSseStream } from "../src/background/sse";

export interface ServerConfig {
  port?: number;
  llmProvider?: "openai" | "gemini";
  llmBaseUrl?: string;
  llmApiKey?: string;
  defaultModel?: string;
  backendAuthToken?: string;
  fetchImpl?: typeof fetch;
}

interface IncomingMessage {
  role: "user" | "assistant" | "system";
  content: string;
  imageDataUrl?: string;
}

interface ChatRequestBody {
  model?: string;
  system?: string;
  messages?: IncomingMessage[];
}

export function loadLocalEnvFile(envPath: string): void {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function writeCors(res: http.ServerResponse): void {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
}

function splitDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], base64: match[2] };
}

function readJsonBody<T>(req: http.IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > 8 * 1024 * 1024) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")) as T);
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

export function createAsaronServer(config: ServerConfig = {}): http.Server {
  const llmBaseUrl = (config.llmBaseUrl ?? process.env.LLM_BASE_URL ?? "https://api.openai.com/v1").replace(
    /\/+$/,
    ""
  );
  const llmApiKey = config.llmApiKey ?? process.env.LLM_API_KEY ?? "";
  const llmProvider =
    config.llmProvider ??
    ((process.env.LLM_PROVIDER as "openai" | "gemini" | undefined) ||
      (llmBaseUrl.includes("generativelanguage.googleapis.com") ? "gemini" : "openai"));
  const defaultModel =
    config.defaultModel ??
    process.env.DEFAULT_MODEL ??
    (llmProvider === "gemini" ? "gemini-3.5-flash-lite" : "gpt-4o-mini");
  const backendAuthToken = config.backendAuthToken ?? process.env.BACKEND_AUTH_TOKEN ?? "";
  const fetchImpl = config.fetchImpl ?? fetch;

  return http.createServer(async (req, res) => {
    writeCors(res);

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.method === "GET" && req.url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          ok: true,
          configured: Boolean(llmApiKey),
          provider: llmProvider,
          defaultModel
        })
      );
      return;
    }

    if (req.method === "POST" && req.url === "/api/chat") {
      if (backendAuthToken) {
        const auth = req.headers.authorization || "";
        if (auth !== `Bearer ${backendAuthToken}`) {
          res.writeHead(401, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "Unauthorized" }));
          return;
        }
      }

      if (!llmApiKey) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Server missing LLM_API_KEY environment variable." }));
        return;
      }

      try {
        const body = await readJsonBody<ChatRequestBody>(req);
        const upstreamAbort = new AbortController();
        res.on("close", () => {
          if (!res.writableEnded) upstreamAbort.abort();
        });

        if (llmProvider === "gemini") {
          const requestedModel = body.model || defaultModel;
          const geminiModel = requestedModel.startsWith("gemini-") ? requestedModel : defaultModel;
          const contents = (body.messages || [])
            .filter((m) => m.role !== "system")
            .map((m) => {
              const parts: Array<Record<string, unknown>> = [];
              if (m.content) parts.push({ text: m.content });
              if (m.imageDataUrl) {
                const parsed = splitDataUrl(m.imageDataUrl);
                if (parsed) {
                  parts.push({
                    inline_data: {
                      mime_type: parsed.mimeType,
                      data: parsed.base64
                    }
                  });
                }
              }
              return {
                role: m.role === "assistant" ? "model" : "user",
                parts
              };
            });

          const endpoint = `${llmBaseUrl}/models/${encodeURIComponent(
            geminiModel
          )}:streamGenerateContent?alt=sse`;

          const upstream = await fetchImpl(endpoint, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": llmApiKey
            },
            signal: upstreamAbort.signal,
            body: JSON.stringify({
              ...(body.system
                ? { system_instruction: { parts: [{ text: body.system }] } }
                : {}),
              contents
            })
          });

          if (!upstream.ok || !upstream.body) {
            const text = await upstream.text().catch(() => "");
            res.writeHead(upstream.status || 502, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: text || upstream.statusText }));
            return;
          }

          res.writeHead(200, {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache",
            Connection: "keep-alive"
          });

          for await (const ev of parseSseStream(upstream.body, upstreamAbort.signal)) {
            if (ev.data === "[DONE]") break;
            try {
              const parsed = JSON.parse(ev.data) as {
                candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
              };
              const delta = parsed.candidates?.[0]?.content?.parts
                ?.map((p) => p.text ?? "")
                .join("");
              if (delta) {
                res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: delta } }] })}\n\n`);
              }
            } catch {
              // Skip non-JSON SSE keepalives
            }
          }
          res.write("data: [DONE]\n\n");
          res.end();
          return;
        }

        const messages = [
          ...(body.system ? [{ role: "system", content: body.system }] : []),
          ...(body.messages || []).map((m) =>
            m.imageDataUrl
              ? {
                  role: m.role,
                  content: [
                    { type: "text", text: m.content || "Extract and explain this image." },
                    { type: "image_url", image_url: { url: m.imageDataUrl } }
                  ]
                }
              : { role: m.role, content: m.content }
          )
        ];

        const upstream = await fetchImpl(`${llmBaseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${llmApiKey}`
          },
          signal: upstreamAbort.signal,
          body: JSON.stringify({
            model: body.model || defaultModel,
            stream: true,
            messages
          })
        });

        if (!upstream.ok || !upstream.body) {
          const text = await upstream.text().catch(() => "");
          res.writeHead(upstream.status || 502, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: text || upstream.statusText }));
          return;
        }

        res.writeHead(200, {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache",
          Connection: "keep-alive"
        });

        const reader = upstream.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          res.write(value);
        }
        res.end();
      } catch (err: unknown) {
        if (!res.headersSent) {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
        } else {
          res.end();
        }
      }
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
  });
}

const isEntry =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isEntry) {
  loadLocalEnvFile(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".env"));
  const port = Number(process.env.PORT || 8787);
  const server = createAsaronServer({ port });
  server.listen(port, "127.0.0.1", () => {
    console.log(`Asaron backend listening on http://127.0.0.1:${port}`);
  });
}
