import type { AssistantMode } from "./models";

export interface PageContext {
  kind: "webpage" | "youtube" | "pdf";
  title: string;
  url: string;
  content: string;
  excerpt?: string;
  truncated?: boolean;
  metadata?: Record<string, string>;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  imageDataUrl?: string;
  createdAt: number;
}

export interface PendingAction {
  mode: AssistantMode;
  prompt?: string;
  selectedText?: string;
  imageDataUrl?: string;
  context?: PageContext;
  createdAt: number;
}

export interface CaptureRect {
  x: number;
  y: number;
  width: number;
  height: number;
  devicePixelRatio: number;
}

export interface ArtifactPayload {
  title: string;
  language: string;
  code: string;
  createdAt: number;
}

export type RuntimeMessage =
  | { type: "GET_PAGE_CONTEXT" }
  | { type: "EXTRACT_ACTIVE_TAB" }
  | { type: "FETCH_PDF_BASE64"; url: string }
  | { type: "START_OCR_SELECT" }
  | { type: "CAPTURE_VISIBLE_REGION"; rect: CaptureRect }
  | { type: "OPEN_SIDEPANEL"; action?: PendingAction }
  | { type: "DISPATCH_ACTION"; action: PendingAction }
  | { type: "GET_PENDING_ACTION" }
  | { type: "CLEAR_PENDING_ACTION" }
  | { type: "OPEN_FLOATING_SIDEBAR" }
  | { type: "TOGGLE_FLOATING_SIDEBAR" }
  | { type: "INSERT_TEXT_TO_ACTIVE_INPUT"; text: string; mode: "replace" | "append" }
  | { type: "OPEN_ARTIFACTS_PREVIEW"; artifact: ArtifactPayload }
  | { type: "OPEN_STANDALONE" }
  | { type: "OPEN_OPTIONS" };

export type RuntimeResponse<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export type ToolbarAction = "ans" | "explain" | "summarize" | "rewrite" | "translate" | "search";

export const CHAT_PORT_NAME = "asaron-chat-stream";

export type ChatPortClientMessage = {
  type: "START_CHAT";
  requestId: string;
  mode: AssistantMode;
  action?: ToolbarAction;
  model: string;
  messages: ChatMessage[];
  context?: PageContext;
  targetLanguage?: string;
};

export type ChatPortServerEvent =
  | { type: "CHUNK"; requestId: string; delta: string }
  | { type: "DONE"; requestId: string }
  | { type: "ERROR"; requestId: string; error: string };
