// Loaded only into a disposable test copy, never included in either distribution.
const realFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = async (url, options) => {
  if (String(url).startsWith("https://generativelanguage.googleapis.com/")) {
    const body = JSON.parse(options.body);
    if (!String(url).includes("gemini-3.5-flash-lite:streamGenerateContent") ||
        options.headers["x-goog-api-key"] !== "asaron-smoke-test-key" ||
        body.contents[0].parts[0].text !== "Hello test") {
      return new Response("Unexpected Gemini request", { status: 400 });
    }
    return new Response('data: {"candidates":[{"content":{"parts":[{"text":"Hello from Firefox"}]}}]}\n\n', {
      headers: { "Content-Type": "text/event-stream" }
    });
  }
  return realFetch(url, options);
};
