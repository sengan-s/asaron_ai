import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Camera,
  Columns2,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  History,
  Languages,
  MessageSquare,
  PenLine,
  Plus,
  Send,
  Settings,
  Sparkles,
  Square,
  Trash2,
  Upload,
  X
} from "lucide-react";
import {
  deleteConversation,
  getCachedTranslation,
  getConversationMessages,
  listConversations,
  saveConversationMessage,
  setCachedTranslation,
  upsertConversation,
  type ConversationRecord
} from "../shared/db";
import { DEFAULT_MODELS, type AccentColor, type AssistantMode } from "../shared/models";
import { base64ToUint8Array, extractPdfTextFromBytes } from "../shared/pdfExtract";
import { renderPromptTemplate, usePromptsStore } from "../shared/prompts";
import {
  CHAT_PORT_NAME,
  type ChatMessage,
  type ChatPortClientMessage,
  type ChatPortServerEvent,
  type PageContext,
  type PendingAction,
  type RuntimeMessage,
  type RuntimeResponse
} from "../shared/protocol";
import { useSettingsStore } from "../shared/storage";
import { MessageBubble } from "./MessageBubble";

interface ChatWorkspaceProps {
  variant: "sidepanel" | "standalone";
}

interface CompareRun {
  modelId: string;
  label: string;
  requestId: string;
  content: string;
  done: boolean;
  error?: string;
}

const MODES: Array<{ id: AssistantMode; label: string; icon: React.ReactNode }> = [
  { id: "chat", label: "Chat", icon: <MessageSquare className="h-3.5 w-3.5" /> },
  { id: "compare", label: "Compare", icon: <Columns2 className="h-3.5 w-3.5" /> },
  { id: "write", label: "Write", icon: <PenLine className="h-3.5 w-3.5" /> },
  { id: "summarize", label: "Summary", icon: <Sparkles className="h-3.5 w-3.5" /> },
  { id: "translate", label: "Translate", icon: <Languages className="h-3.5 w-3.5" /> },
  { id: "ocr", label: "OCR", icon: <Camera className="h-3.5 w-3.5" /> }
];

const LANGUAGES = [
  "English",
  "Spanish",
  "French",
  "German",
  "Japanese",
  "Chinese (Simplified)",
  "Hindi",
  "Tamil"
];

const ACCENT_CLASSES: Record<AccentColor, string> = {
  violet: "bg-violet-600 hover:bg-violet-500",
  blue: "bg-blue-600 hover:bg-blue-500",
  emerald: "bg-emerald-600 hover:bg-emerald-500",
  amber: "bg-amber-600 hover:bg-amber-500",
  rose: "bg-rose-600 hover:bg-rose-500"
};

const ACCENT_BADGE_CLASSES: Record<AccentColor, string> = {
  violet: "bg-violet-600 text-white",
  blue: "bg-blue-600 text-white",
  emerald: "bg-emerald-600 text-white",
  amber: "bg-amber-600 text-white",
  rose: "bg-rose-600 text-white"
};

function sendRuntime<T = unknown>(msg: RuntimeMessage): Promise<RuntimeResponse<T>> {
  return chrome.runtime.sendMessage(msg) as Promise<RuntimeResponse<T>>;
}

export function ChatWorkspace({ variant }: ChatWorkspaceProps) {
  const { settings, hydrate, updateSettings } = useSettingsStore();
  const { prompts, hydrate: hydratePrompts } = usePromptsStore();

  const [mode, setMode] = useState<AssistantMode>("chat");
  const [conversationId, setConversationId] = useState<string>(() => crypto.randomUUID());
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [showPrompts, setShowPrompts] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [compareRuns, setCompareRuns] = useState<CompareRun[]>([]);
  const [input, setInput] = useState("");
  const [pageContext, setPageContext] = useState<PageContext | null>(null);
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [extractingPdf, setExtractingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const portRef = useRef<chrome.runtime.Port | null>(null);
  const activeReqRef = useRef<{ requestId: string; assistantId: string } | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isLight = useMemo(() => {
    if (settings.theme === "light") return true;
    if (settings.theme === "dark") return false;
    return typeof window !== "undefined" && !window.matchMedia("(prefers-color-scheme: dark)").matches;
  }, [settings.theme]);

  const accentBtn = ACCENT_CLASSES[settings.accentColor] || ACCENT_CLASSES.violet;
  const accentTab = ACCENT_BADGE_CLASSES[settings.accentColor] || ACCENT_BADGE_CLASSES.violet;

  const refreshHistory = useCallback(async () => {
    const list = await listConversations().catch(() => []);
    setConversations(list);
  }, []);

  useEffect(() => {
    hydrate();
    hydratePrompts();
    refreshHistory();
  }, [hydrate, hydratePrompts, refreshHistory]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, compareRuns, streaming]);

  const startNewChat = useCallback(() => {
    setConversationId(crypto.randomUUID());
    setMessages([]);
    setCompareRuns([]);
    setAttachedImage(null);
    setError(null);
  }, []);

  const loadConversation = useCallback(async (id: string) => {
    const msgs = await getConversationMessages(id);
    setConversationId(id);
    setMessages(msgs);
    setCompareRuns([]);
    setShowHistory(false);
    setError(null);
  }, []);

  const handleDeleteConversation = useCallback(
    async (id: string) => {
      await deleteConversation(id);
      if (id === conversationId) startNewChat();
      await refreshHistory();
    },
    [conversationId, refreshHistory, startNewChat]
  );

  const runCompare = useCallback(
    async (promptText: string) => {
      const models =
        settings.compareModels.length >= 2
          ? settings.compareModels
          : [DEFAULT_MODELS[0].id, DEFAULT_MODELS[2].id];
      const userMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: promptText,
        imageDataUrl: attachedImage ?? undefined,
        createdAt: Date.now()
      };

      const runs: CompareRun[] = models.map((modelId) => ({
        modelId,
        label: DEFAULT_MODELS.find((m) => m.id === modelId)?.label ?? modelId,
        requestId: crypto.randomUUID(),
        content: "",
        done: false
      }));

      setCompareRuns(runs);
      setInput("");
      setAttachedImage(null);
      setStreaming(true);
      setError(null);

      portRef.current?.disconnect();
      const port = chrome.runtime.connect({ name: CHAT_PORT_NAME });
      portRef.current = port;

      const finishState = new Map<string, boolean>();
      runs.forEach((r) => finishState.set(r.requestId, false));

      const checkAllDone = () => {
        if ([...finishState.values()].every(Boolean)) {
          setStreaming(false);
          port.disconnect();
        }
      };

      port.onMessage.addListener((ev: ChatPortServerEvent) => {
        if (!finishState.has(ev.requestId)) return;
        if (ev.type === "CHUNK") {
          setCompareRuns((prev) =>
            prev.map((r) => (r.requestId === ev.requestId ? { ...r, content: r.content + ev.delta } : r))
          );
        } else if (ev.type === "DONE") {
          finishState.set(ev.requestId, true);
          setCompareRuns((prev) =>
            prev.map((r) => (r.requestId === ev.requestId ? { ...r, done: true } : r))
          );
          checkAllDone();
        } else if (ev.type === "ERROR") {
          finishState.set(ev.requestId, true);
          setCompareRuns((prev) =>
            prev.map((r) =>
              r.requestId === ev.requestId ? { ...r, done: true, error: ev.error } : r
            )
          );
          checkAllDone();
        }
      });

      for (const run of runs) {
        port.postMessage({
          type: "START_CHAT",
          requestId: run.requestId,
          mode: "compare",
          model: run.modelId,
          messages: [userMsg],
          context: pageContext ?? undefined,
          targetLanguage: settings.targetLanguage
        } satisfies ChatPortClientMessage);
      }
    },
    [attachedImage, pageContext, settings.compareModels, settings.targetLanguage]
  );

  const runPrompt = useCallback(
    async (
      promptText: string,
      opts?: {
        overrideMode?: AssistantMode;
        overrideContext?: PageContext | null;
        overrideImage?: string | null;
      }
    ) => {
      const effectiveMode = opts?.overrideMode ?? mode;
      const effectiveContext =
        opts?.overrideContext !== undefined ? opts.overrideContext : pageContext;
      const effectiveImage = opts?.overrideImage !== undefined ? opts.overrideImage : attachedImage;

      const trimmed = promptText.trim();
      if (!trimmed && !effectiveImage && !effectiveContext) return;
      if (streaming) return;

      if (effectiveMode === "compare") {
        await runCompare(trimmed || `Summarize "${effectiveContext?.title ?? "context"}"`);
        return;
      }

      setError(null);
      const userContent =
        trimmed ||
        (effectiveMode === "summarize" && effectiveContext
          ? `Summarize "${effectiveContext.title}"`
          : effectiveMode === "ocr"
            ? "Extract text from this image."
            : "");

      const userMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: userContent,
        imageDataUrl: effectiveImage ?? undefined,
        createdAt: Date.now()
      };

      const assistantId = crypto.randomUUID();
      const assistantPlaceholder: ChatMessage = {
        id: assistantId,
        role: "assistant",
        content: "",
        createdAt: Date.now() + 1
      };

      const nextHistory = [...messages, userMsg];
      setMessages([...nextHistory, assistantPlaceholder]);
      setInput("");
      setAttachedImage(null);

      const convTitle = userContent.slice(0, 48) || effectiveContext?.title || "New Conversation";
      await upsertConversation({
        id: conversationId,
        title: convTitle,
        createdAt: messages[0]?.createdAt ?? userMsg.createdAt,
        updatedAt: Date.now()
      });
      await saveConversationMessage(conversationId, userMsg);
      await refreshHistory();

      if (effectiveMode === "translate" && !effectiveImage && !effectiveContext) {
        const cacheKey = `${settings.targetLanguage}:${userContent}`;
        const cached = await getCachedTranslation(cacheKey).catch(() => null);
        if (cached) {
          const finalMsg: ChatMessage = { ...assistantPlaceholder, content: cached };
          setMessages([...nextHistory, finalMsg]);
          await saveConversationMessage(conversationId, finalMsg);
          return;
        }
      }

      const requestId = crypto.randomUUID();
      setStreaming(true);
      activeReqRef.current = { requestId, assistantId };

      portRef.current?.disconnect();
      const port = chrome.runtime.connect({ name: CHAT_PORT_NAME });
      portRef.current = port;

      let accumulated = "";

      port.onMessage.addListener(async (ev: ChatPortServerEvent) => {
        if (ev.requestId !== requestId) return;
        if (ev.type === "CHUNK") {
          accumulated += ev.delta;
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: accumulated } : m))
          );
        } else if (ev.type === "DONE") {
          setStreaming(false);
          activeReqRef.current = null;
          port.disconnect();
          const finalMsg: ChatMessage = { ...assistantPlaceholder, content: accumulated };
          await saveConversationMessage(conversationId, finalMsg);
          if (effectiveMode === "translate" && accumulated && !effectiveImage && !effectiveContext) {
            await setCachedTranslation(
              `${settings.targetLanguage}:${userContent}`,
              accumulated
            ).catch(() => {});
          }
        } else if (ev.type === "ERROR") {
          setStreaming(false);
          activeReqRef.current = null;
          port.disconnect();
          setError(ev.error);
          setMessages((prev) => prev.filter((m) => m.id !== assistantId || m.content.length > 0));
        }
      });

      port.onDisconnect.addListener(() => {
        if (activeReqRef.current?.requestId === requestId) {
          setStreaming(false);
          activeReqRef.current = null;
        }
      });

      port.postMessage({
        type: "START_CHAT",
        requestId,
        mode: effectiveMode,
        model: settings.selectedModel,
        messages: nextHistory,
        context: effectiveContext ?? undefined,
        targetLanguage: settings.targetLanguage
      } satisfies ChatPortClientMessage);
    },
    [
      attachedImage,
      conversationId,
      messages,
      mode,
      pageContext,
      refreshHistory,
      runCompare,
      settings.selectedModel,
      settings.targetLanguage,
      streaming
    ]
  );

  const consumePendingAction = useCallback(async () => {
    const res = await sendRuntime<PendingAction | null>({ type: "GET_PENDING_ACTION" }).catch(
      () => null
    );
    if (!res?.ok || !res.data) return;
    const action = res.data;
    await sendRuntime({ type: "CLEAR_PENDING_ACTION" }).catch(() => {});

    setMode(action.mode);
    if (action.context) setPageContext(action.context);
    if (action.imageDataUrl) setAttachedImage(action.imageDataUrl);
    if (action.prompt || action.imageDataUrl) {
      await runPrompt(action.prompt ?? "", {
        overrideMode: action.mode,
        overrideContext: action.context ?? null,
        overrideImage: action.imageDataUrl ?? null
      });
    }
  }, [runPrompt]);

  useEffect(() => {
    consumePendingAction();
    if (!chrome.storage?.onChanged) return;
    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === "local" && changes.asaron_pending_action_v1?.newValue) {
        consumePendingAction();
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, [consumePendingAction]);

  const handleStop = () => {
    portRef.current?.disconnect();
    portRef.current = null;
    setStreaming(false);
    activeReqRef.current = null;
  };

  const handleAttachPage = async () => {
    setError(null);
    const res = await sendRuntime<PageContext>({ type: "EXTRACT_ACTIVE_TAB" });
    if (!res.ok) {
      setError(res.error);
      return;
    }

    if (res.data.kind === "pdf") {
      setExtractingPdf(true);
      try {
        const pdfRes = await sendRuntime<string>({
          type: "FETCH_PDF_BASE64",
          url: res.data.url
        });
        if (pdfRes.ok) {
          const parsed = await extractPdfTextFromBytes(base64ToUint8Array(pdfRes.data));
          setPageContext({
            ...res.data,
            content: parsed.text || res.data.content,
            truncated: parsed.truncated,
            metadata: { pages: String(parsed.pageCount) }
          });
          return;
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "PDF extraction failed");
      } finally {
        setExtractingPdf(false);
      }
    }

    setPageContext(res.data);
  };

  const handleLocalPdfUpload = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file) return;
    setError(null);
    setExtractingPdf(true);
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const parsed = await extractPdfTextFromBytes(buf);
      setPageContext({
        kind: "pdf",
        title: file.name,
        url: `local://${file.name}`,
        content: parsed.text || "(No selectable text found in PDF; try Region OCR.)",
        truncated: parsed.truncated,
        metadata: { pages: String(parsed.pageCount) }
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to parse local PDF");
    } finally {
      setExtractingPdf(false);
    }
  };

  const handleStartOcr = async () => {
    setError(null);
    try {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (!tab?.id) {
        setError("No active tab available for region OCR.");
        return;
      }
      await chrome.tabs.sendMessage(tab.id, { type: "START_OCR_SELECT" } satisfies RuntimeMessage);
    } catch {
      setError("Refresh the current webpage (or switch to a normal http/https tab) to use Region OCR.");
    }
  };

  const applyPromptTemplate = (templateStr: string) => {
    const rendered = renderPromptTemplate(templateStr, {
      text: input || pageContext?.content || "",
      lang: settings.targetLanguage
    });
    setInput(rendered);
    setShowPrompts(false);
  };

  const rootSurface = isLight ? "bg-slate-50 text-slate-900" : "bg-slate-950 text-slate-100";
  const borderCol = isLight ? "border-slate-200" : "border-slate-800";
  const panelBg = isLight ? "bg-white" : "bg-slate-900/70";
  const inputBg = isLight
    ? "border-slate-300 bg-white text-slate-900"
    : "border-slate-700 bg-slate-950 text-slate-100";

  return (
    <div className={`flex h-screen flex-col ${rootSurface}`}>
      {/* Header */}
      <header className={`flex items-center justify-between border-b px-3 py-2 ${borderCol}`}>
        <div className="flex items-center gap-2">
          <div
            className={`flex h-6 w-6 items-center justify-center rounded-md text-xs font-bold text-white ${accentTab}`}
          >
            {(settings.brandName || "A").slice(0, 1).toUpperCase()}
          </div>
          <span className="text-sm font-semibold tracking-tight">{settings.brandName || "Asaron"}</span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setShowPrompts((v) => !v);
              setShowHistory(false);
            }}
            title="Prompt Library"
            className="rounded-md p-1.5 opacity-70 hover:bg-slate-800/20 hover:opacity-100"
          >
            <BookOpen className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setShowHistory((v) => !v);
              setShowPrompts(false);
            }}
            title="History"
            className="rounded-md p-1.5 opacity-70 hover:bg-slate-800/20 hover:opacity-100"
          >
            <History className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={startNewChat}
            title="New Chat"
            className="rounded-md p-1.5 opacity-70 hover:bg-slate-800/20 hover:opacity-100"
          >
            <Plus className="h-4 w-4" />
          </button>
          {variant === "sidepanel" && (
            <button
              type="button"
              onClick={() => sendRuntime({ type: "OPEN_STANDALONE" })}
              title="Open Full Workspace"
              className="rounded-md p-1.5 opacity-70 hover:bg-slate-800/20 hover:opacity-100"
            >
              <ExternalLink className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => updateSettings({ enableFloatingSidebar: !settings.enableFloatingSidebar })}
            title={
              settings.enableFloatingSidebar ? "Hide floating A icon" : "Show floating A icon"
            }
            className="rounded-md p-1.5 opacity-70 hover:bg-slate-800/20 hover:opacity-100"
          >
            {settings.enableFloatingSidebar ? (
              <Eye className="h-4 w-4" />
            ) : (
              <EyeOff className="h-4 w-4 text-amber-400" />
            )}
          </button>
          <button
            type="button"
            onClick={() => sendRuntime({ type: "OPEN_OPTIONS" })}
            title="Settings"
            className="rounded-md p-1.5 opacity-70 hover:bg-slate-800/20 hover:opacity-100"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Mode Tabs */}
      <div className={`grid grid-cols-6 gap-1 border-b p-1 ${borderCol} ${panelBg}`}>
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setMode(m.id)}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1 text-[10px] font-medium transition ${
              mode === m.id ? accentTab : "opacity-65 hover:bg-slate-800/20 hover:opacity-100"
            }`}
          >
            {m.icon}
            <span>{m.label}</span>
          </button>
        ))}
      </div>

      {/* Drawers or Main Content */}
      {showPrompts ? (
        <div className="flex-1 overflow-y-auto p-3">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider opacity-70">
              Prompt Library
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => sendRuntime({ type: "OPEN_OPTIONS" })}
                className="text-xs text-violet-400 hover:underline"
              >
                Manage
              </button>
              <button
                type="button"
                onClick={() => setShowPrompts(false)}
                className="text-xs opacity-70 hover:underline"
              >
                Close
              </button>
            </div>
          </div>
          <ul className="space-y-2">
            {prompts.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => applyPromptTemplate(p.template)}
                  className={`w-full rounded-lg border p-2.5 text-left transition ${borderCol} ${panelBg} hover:border-violet-500`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">{p.name}</span>
                    <span className="rounded bg-slate-700/40 px-1.5 py-0.5 text-[10px] uppercase">
                      {p.category}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] opacity-70">{p.template}</p>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : showHistory ? (
        <div className="flex-1 overflow-y-auto p-3">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider opacity-70">
              Conversations
            </h2>
            <button
              type="button"
              onClick={() => setShowHistory(false)}
              className="text-xs text-violet-400 hover:underline"
            >
              Back
            </button>
          </div>
          {conversations.length === 0 ? (
            <p className="text-xs opacity-60">No saved conversations yet.</p>
          ) : (
            <ul className="space-y-1.5">
              {conversations.map((conv) => (
                <li
                  key={conv.id}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 ${borderCol} ${panelBg}`}
                >
                  <button
                    type="button"
                    onClick={() => loadConversation(conv.id)}
                    className="flex-1 truncate text-left text-xs hover:underline"
                  >
                    {conv.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteConversation(conv.id)}
                    className="ml-2 opacity-60 hover:text-rose-400 hover:opacity-100"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="flex-1 space-y-3 overflow-y-auto p-3">
          {mode === "compare" && compareRuns.length > 0 && (
            <div className="grid grid-cols-1 gap-2.5">
              {compareRuns.map((run) => (
                <div key={run.requestId} className={`rounded-xl border p-3 ${borderCol} ${panelBg}`}>
                  <div className="mb-1.5 flex items-center justify-between border-b border-slate-700/30 pb-1">
                    <span className="text-[11px] font-semibold">{run.label}</span>
                    <span className="text-[10px] opacity-60">
                      {run.error ? "Error" : run.done ? "Done" : "Streaming..."}
                    </span>
                  </div>
                  <div className="whitespace-pre-wrap text-xs leading-relaxed">
                    {run.error ? (
                      <span className="text-rose-400">{run.error}</span>
                    ) : (
                      run.content || "Thinking..."
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {messages.length === 0 && compareRuns.length === 0 && (
            <div className={`mt-6 rounded-xl border p-4 text-center ${borderCol} ${panelBg}`}>
              <p className="text-sm font-medium">
                {mode === "chat" && "Ask anything or attach the active page."}
                {mode === "compare" &&
                  `Compare ${settings.compareModels.length} models side-by-side in one prompt.`}
                {mode === "write" &&
                  "Draft, fix grammar, or polish text—then click 'Insert into Page'."}
                {mode === "summarize" && "Attach a webpage, YouTube video, or PDF to summarize."}
                {mode === "translate" && `Translate text into ${settings.targetLanguage}.`}
                {mode === "ocr" && "Capture a screen region to extract and query text."}
              </p>

              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={handleAttachPage}
                  disabled={extractingPdf}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs ${borderCol}`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  {extractingPdf ? "Extracting PDF..." : "Attach Current Page"}
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs ${borderCol}`}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload PDF
                </button>
                <button
                  type="button"
                  onClick={handleStartOcr}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs ${borderCol}`}
                >
                  <Camera className="h-3.5 w-3.5" />
                  Region OCR
                </button>
              </div>
            </div>
          )}

          {mode !== "compare" &&
            messages.map((msg) => (
              <MessageBubble
                key={msg.id}
                message={msg}
                streaming={streaming && activeReqRef.current?.assistantId === msg.id}
                isLight={isLight}
                onStatusMessage={(msgText) => setError(msgText)}
              />
            ))}

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      )}

      {/* Hidden PDF File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf"
        onChange={handleLocalPdfUpload}
        className="hidden"
      />

      {/* Attachments & Context Bar */}
      {(pageContext || attachedImage) && (
        <div className={`flex flex-wrap items-center gap-1.5 border-t px-3 py-1.5 ${borderCol} ${panelBg}`}>
          {pageContext && (
            <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-slate-800/70 px-2.5 py-1 text-[11px] text-slate-100">
              <FileText className="h-3 w-3 shrink-0 text-violet-400" />
              <span className="max-w-[180px] truncate">
                {pageContext.title}
                {pageContext.metadata?.pages ? ` (${pageContext.metadata.pages}p)` : ""}
              </span>
              <button
                type="button"
                onClick={() => setPageContext(null)}
                className="opacity-70 hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          {attachedImage && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-800/70 px-2.5 py-1 text-[11px] text-slate-100">
              <Camera className="h-3 w-3 text-emerald-400" />
              <span>Screenshot attached</span>
              <button
                type="button"
                onClick={() => setAttachedImage(null)}
                className="opacity-70 hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
        </div>
      )}

      {/* Composer */}
      <footer className={`border-t p-2.5 ${borderCol} ${panelBg}`}>
        <div className="mb-2 flex items-center justify-between gap-2">
          <select
            value={settings.selectedModel}
            onChange={(e) => updateSettings({ selectedModel: e.target.value })}
            className={`max-w-[175px] rounded-md border px-2 py-1 text-[11px] ${inputBg}`}
          >
            {DEFAULT_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1">
            {mode === "translate" && (
              <select
                value={settings.targetLanguage}
                onChange={(e) => updateSettings({ targetLanguage: e.target.value })}
                className={`rounded-md border px-2 py-1 text-[11px] ${inputBg}`}
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={handleAttachPage}
              title="Attach current page / PDF"
              className={`rounded-md border p-1.5 ${inputBg}`}
            >
              <FileText className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Upload local PDF"
              className={`rounded-md border p-1.5 ${inputBg}`}
            >
              <Upload className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleStartOcr}
              title="Region OCR"
              className={`rounded-md border p-1.5 ${inputBg}`}
            >
              <Camera className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-end gap-2">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                runPrompt(input);
              }
            }}
            placeholder={
              mode === "translate"
                ? `Enter text to translate to ${settings.targetLanguage}...`
                : mode === "write"
                  ? "Paste draft or describe what to write/fix..."
                  : mode === "compare"
                    ? "Enter prompt to compare across models..."
                    : `Message ${settings.brandName || "Asaron"}...`
            }
            className={`flex-1 resize-none rounded-lg border px-2.5 py-2 text-xs placeholder:opacity-50 focus:border-violet-500 focus:outline-none ${inputBg}`}
          />
          {streaming ? (
            <button
              type="button"
              onClick={handleStop}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-600 text-white hover:bg-rose-500"
              title="Stop"
            >
              <Square className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => runPrompt(input)}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white ${accentBtn}`}
              title="Send"
            >
              <Send className="h-4 w-4" />
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
