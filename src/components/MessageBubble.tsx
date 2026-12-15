import React, { useState } from "react";
import { Check, Clipboard, Copy, CornerDownLeft, Eye } from "lucide-react";
import type { ChatMessage, RuntimeMessage, RuntimeResponse } from "../shared/protocol";

export function extractPreviewableBlock(
  markdown: string
): { language: "html" | "svg"; code: string } | null {
  const match = markdown.match(/```(html|svg)\s*\n([\s\S]*?)```/i);
  if (!match) return null;
  const language = match[1].toLowerCase() === "svg" ? "svg" : "html";
  const code = match[2].trim();
  if (!code) return null;
  return { language, code };
}

function renderInlineTokens(line: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={key++} className="font-semibold">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code key={key++} className="rounded bg-slate-700/40 px-1 py-0.5 font-mono text-[11px]">
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }
  return parts;
}

function FormattedAnswer({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  return (
    <div className="space-y-1 break-words">
      {lines.map((line, idx) =>
        line.trim() === "" ? (
          <div key={idx} className="h-1.5" />
        ) : (
          <div key={idx}>{renderInlineTokens(line)}</div>
        )
      )}
    </div>
  );
}

interface MessageBubbleProps {
  message: ChatMessage;
  streaming: boolean;
  isLight: boolean;
  onStatusMessage?: (msg: string) => void;
}

export function MessageBubble({
  message,
  streaming,
  isLight,
  onStatusMessage
}: MessageBubbleProps) {
  const [copied, setCopied] = useState(false);

  const previewable =
    message.role === "assistant" && !streaming ? extractPreviewableBlock(message.content) : null;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(message.content).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const handleInsert = async () => {
    const res = (await chrome.runtime
      .sendMessage({
        type: "INSERT_TEXT_TO_ACTIVE_INPUT",
        text: message.content,
        mode: "replace"
      } satisfies RuntimeMessage)
      .catch(() => ({ ok: false, error: "Could not reach active tab." }))) as RuntimeResponse;
    if (!res.ok) {
      onStatusMessage?.(res.error);
    }
  };

  const handlePreview = async () => {
    if (!previewable) return;
    await chrome.runtime.sendMessage({
      type: "OPEN_ARTIFACTS_PREVIEW",
      artifact: {
        title: `${previewable.language.toUpperCase()} Artifact`,
        language: previewable.language,
        code: previewable.code,
        createdAt: Date.now()
      }
    } satisfies RuntimeMessage);
  };

  if (message.role === "user") {
    const userBubbleClass = isLight
      ? "ml-6 bg-violet-50 border border-violet-200 text-slate-900"
      : "ml-6 bg-violet-600/20 border border-violet-500/30 text-slate-100";

    return (
      <div className={`rounded-xl px-3 py-2.5 text-xs leading-relaxed ${userBubbleClass}`}>
        {message.imageDataUrl && (
          <img
            src={message.imageDataUrl}
            alt="Captured region"
            className="mb-2 max-h-40 rounded-lg border border-slate-700 object-contain"
          />
        )}
        <div className="whitespace-pre-wrap break-words">{message.content}</div>
      </div>
    );
  }

  const boardClass = isLight
    ? "mr-2 bg-white border border-slate-200 text-slate-800 shadow-sm"
    : "mr-2 bg-slate-900 border border-slate-700/80 text-slate-200 shadow-md";
  const clipHeaderClass = isLight
    ? "border-slate-200 bg-slate-100/80 text-slate-600"
    : "border-slate-800 bg-slate-800/70 text-slate-300";

  return (
    <div className="relative pt-2">
      {/* Top clipboard clasp accent */}
      <div
        className={`mx-auto -mb-1.5 flex h-3 w-14 items-center justify-center rounded-t-md border border-b-0 ${
          isLight ? "border-slate-300 bg-slate-200" : "border-slate-600 bg-slate-700"
        }`}
      >
        <div className="h-1 w-6 rounded-full bg-slate-950/60" />
      </div>

      <div className={`overflow-hidden rounded-xl text-xs leading-relaxed ${boardClass}`}>
        <div
          className={`flex items-center justify-between border-b px-3 py-1.5 text-[11px] ${clipHeaderClass}`}
        >
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Clipboard className="h-3 w-3 text-violet-400" />
            <span>{streaming ? "Writing to Clipboard..." : "Clipboard Answer"}</span>
          </span>
          {message.content && !streaming && (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium hover:bg-violet-600/20"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              {copied ? "Copied" : "Copy"}
            </button>
          )}
        </div>

        <div className="px-3 py-2.5">
          {message.imageDataUrl && (
            <img
              src={message.imageDataUrl}
              alt="Captured region"
              className="mb-2 max-h-40 rounded-lg border border-slate-700 object-contain"
            />
          )}

          {message.content ? (
            <FormattedAnswer content={message.content} />
          ) : (
            <div className="whitespace-pre-wrap break-words">{streaming ? "Thinking..." : ""}</div>
          )}

          {message.content && !streaming && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-700/30 pt-1.5">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] opacity-80 hover:opacity-100"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                {copied ? "Copied to Clipboard" : "Copy Answer"}
              </button>

              <button
                type="button"
                onClick={handleInsert}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] opacity-80 hover:opacity-100"
                title="Insert into focused input on the current page"
              >
                <CornerDownLeft className="h-3 w-3" />
                Insert into Page
              </button>

              {previewable && (
                <button
                  type="button"
                  onClick={handlePreview}
                  className="inline-flex items-center gap-1 rounded bg-violet-600/20 px-2 py-0.5 text-[11px] font-medium text-violet-300 hover:bg-violet-600/30"
                >
                  <Eye className="h-3 w-3" />
                  Preview Artifact
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
