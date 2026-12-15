import { afterEach, describe, expect, it } from "vitest";
import type http from "node:http";
import type { AddressInfo } from "node:net";
import { createAsaronServer } from "../server/index";

describe("Asaron backend proxy server", () => {
  const servers: http.Server[] = [];

  afterEach(async () => {
    await Promise.all(
      servers.splice(0).map(
        (srv) =>
          new Promise<void>((resolve) => {
            srv.close(() => resolve());
          })
      )
    );
  });

  async function startServer(cfg: Parameters<typeof createAsaronServer>[0]) {
    const srv = createAsaronServer(cfg);
    servers.push(srv);
    await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
    const addr = srv.address() as AddressInfo;
    return `http://127.0.0.1:${addr.port}`;
  }

  it("responds to /health", async () => {
    const url = await startServer({ llmApiKey: "" });
    const res = await fetch(`${url}/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, configured: false });
  });

  it("enforces bearer auth when BACKEND_AUTH_TOKEN is configured", async () => {
    const url = await startServer({ llmApiKey: "test-key", backendAuthToken: "secret-123" });
    const res = await fetch(`${url}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: "hi" }] })
    });
    expect(res.status).toBe(401);
  });

  it("streams SSE passthrough when upstream responds", async () => {
    const mockFetch: typeof fetch = async () => {
      const encoder = new TextEncoder();
      const body = new ReadableStream<Uint8Array>({
        start(c) {
          c.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"Hi!"}}]}\n\n'));
          c.enqueue(encoder.encode("data: [DONE]\n\n"));
          c.close();
        }
      });
      return new Response(body, {
        status: 200,
        headers: { "Content-Type": "text/event-stream" }
      });
    };

    const url = await startServer({
      llmApiKey: "test-key",
      backendAuthToken: "secret-123",
      fetchImpl: mockFetch
    });

    const res = await fetch(`${url}/api/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer secret-123"
      },
      body: JSON.stringify({ model: "gpt-4o-mini", messages: [{ role: "user", content: "hello" }] })
    });

    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain('"content":"Hi!"');
    expect(text).toContain("[DONE]");
  });
});
