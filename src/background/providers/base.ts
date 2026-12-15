import type { AssistantMode, ExtensionSettings } from "../../shared/models";
import type { ChatMessage, PageContext, ToolbarAction } from "../../shared/protocol";

export interface ProviderStreamRequest {
  mode: AssistantMode;
  action?: ToolbarAction;
  model: string;
  messages: ChatMessage[];
  context?: PageContext;
  targetLanguage?: string;
  settings: ExtensionSettings;
}

export interface ChatProvider {
  streamChat(
    req: ProviderStreamRequest,
    onDelta: (delta: string) => void,
    signal: AbortSignal
  ): Promise<void>;
}

export function buildSystemPrompt(
  mode: AssistantMode,
  context?: PageContext,
  targetLanguage = "English",
  action?: ToolbarAction
): string {
  const actionDirectives: Record<ToolbarAction, string> = {
    ans: 'You are Asaron. Put the final answer FIRST in bold on the opening line (for example: **Answer: B) 7.2 days**), then give a short, clear step-by-step solution.',
    explain:
      "You are Asaron. Explain the selected text clearly in simple terms, breaking down key concepts concisely.",
    summarize:
      "You are Asaron. Summarize the selected text concisely using short bullet points and key takeaways.",
    rewrite:
      "You are Asaron. Rewrite and improve the text for grammar, clarity, and natural tone while preserving meaning. Return only the improved text.",
    translate: `You are Asaron. Translate the text faithfully into ${targetLanguage}, preserving tone and technical terms without extra commentary.`,
    search:
      "You are Asaron. Answer the user's question directly and concisely using headings or bullet lists when helpful. If selected context is provided, ground the answer in it."
  };

  const directives: Record<AssistantMode, string> = {
    chat: "You are Asaron, a concise, accurate browser AI assistant. Ground answers in attached page context when provided, and clearly distinguish observed facts from inferences. When generating standalone web UIs or diagrams, wrap them in a single ```html or ```svg code block.",
    compare:
      "Provide a direct, well-structured answer to the user's prompt so it can be compared side-by-side with other models.",
    write:
      "You are a focused writing and grammar assistant. Follow the user's editing/drafting instruction directly and output clean, ready-to-insert prose without unnecessary preamble.",
    summarize:
      "Summarize the provided page, PDF, or transcript clearly using structured bullet points, key takeaways, and notable details.",
    translate: `Translate the user's text faithfully into ${targetLanguage}, preserving tone, formatting, and technical terms without extra commentary.`,
    ocr: "Extract all readable text accurately from the provided image (preserving layout, lists, and code where helpful), then concisely answer any user question about it."
  };

  const directive = action ? actionDirectives[action] : directives[mode];
  const parts = [directive];
  if (context?.content) {
    const clipped = context.content.slice(0, 28_000);
    parts.push(
      `Attached ${context.kind} context (${context.title} - ${context.url}):\n---\n${clipped}\n---`
    );
  }
  return parts.join("\n\n");
}

export function splitDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], base64: match[2] };
}

export function toOpenAiMessages(req: ProviderStreamRequest) {
  const systemPrompt = buildSystemPrompt(req.mode, req.context, req.targetLanguage, req.action);
  const formatted = req.messages.map((msg) => {
    if (msg.imageDataUrl) {
      return {
        role: msg.role,
        content: [
          { type: "text", text: msg.content || "Extract and explain the text in this image." },
          { type: "image_url", image_url: { url: msg.imageDataUrl } }
        ]
      };
    }
    return { role: msg.role, content: msg.content };
  });
  return [{ role: "system" as const, content: systemPrompt }, ...formatted];
}
