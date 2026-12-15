import { loadSettings } from "../shared/storage";
import type { ClipboardActionId } from "../shared/models";
import type { RuntimeMessage, RuntimeResponse } from "../shared/protocol";
import { AnswerCardController } from "./answerCard";
import { ClipboardCardController } from "./clipboardCard";
import { extractCurrentPageContext } from "./extractors";
import { FloatingSidebarController } from "./floatingSidebar";
import { SelectionToolbarController, startRegionOcrSelector } from "./selection";
import { SerpCardController } from "./serpCard";
import { WriterTargetTracker } from "./writerTarget";

const toolbar = new SelectionToolbarController();
const answerCard = new AnswerCardController();
const writerTracker = new WriterTargetTracker();
const floatingSidebar = new FloatingSidebarController();
const serpCard = new SerpCardController();
const clipboardCard = new ClipboardCardController();

toolbar.setActionHandler((action, selectedText, rect) => {
  answerCard.open({ action, selectedText, anchorRect: rect });
});

floatingSidebar.setSidebarOpenHandler(() => {
  if (answerCard.isOpen()) {
    answerCard.close();
  }
});

toolbar.mount();
writerTracker.mount();
floatingSidebar.mount();
serpCard.mount();
clipboardCard.mount();

loadSettings()
  .then((settings) => {
    toolbar.setEnabled(settings.enableSelectionToolbar);
    floatingSidebar.setEnabled(settings.enableFloatingSidebar);
    serpCard.setEnabled(settings.enableSerpCard);
    clipboardCard.updateConfig({
      enabled: settings.enableClipboardCard,
      autoAnswerOnCopy: settings.autoAnswerOnCopy,
      defaultAction: settings.clipboardDefaultAction,
      targetLanguage: settings.targetLanguage
    });
  })
  .catch(() => {});

if (chrome.storage?.onChanged) {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local") return;
    const updated = changes.asaron_settings_v1?.newValue as
      | {
          enableSelectionToolbar?: boolean;
          enableFloatingSidebar?: boolean;
          enableSerpCard?: boolean;
          enableClipboardCard?: boolean;
          autoAnswerOnCopy?: boolean;
          clipboardDefaultAction?: ClipboardActionId;
          targetLanguage?: string;
        }
      | undefined;
    if (!updated) return;
    if (typeof updated.enableSelectionToolbar === "boolean") {
      toolbar.setEnabled(updated.enableSelectionToolbar);
    }
    if (typeof updated.enableFloatingSidebar === "boolean") {
      floatingSidebar.setEnabled(updated.enableFloatingSidebar);
    }
    if (typeof updated.enableSerpCard === "boolean") {
      serpCard.setEnabled(updated.enableSerpCard);
    }
    clipboardCard.updateConfig({
      ...(typeof updated.enableClipboardCard === "boolean"
        ? { enabled: updated.enableClipboardCard }
        : {}),
      ...(typeof updated.autoAnswerOnCopy === "boolean"
        ? { autoAnswerOnCopy: updated.autoAnswerOnCopy }
        : {}),
      ...(updated.clipboardDefaultAction ? { defaultAction: updated.clipboardDefaultAction } : {}),
      ...(updated.targetLanguage ? { targetLanguage: updated.targetLanguage } : {})
    });
  });
}

chrome.runtime.onMessage.addListener(
  (
    message: RuntimeMessage,
    _sender,
    sendResponse: (response: RuntimeResponse) => void
  ): boolean | void => {
    if (message.type === "GET_PAGE_CONTEXT") {
      try {
        const ctx = extractCurrentPageContext(document, window.location.href);
        sendResponse({ ok: true, data: ctx });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        sendResponse({ ok: false, error: msg });
      }
      return;
    }

    if (message.type === "START_OCR_SELECT") {
      startRegionOcrSelector();
      sendResponse({ ok: true, data: true });
      return;
    }

    if (message.type === "OPEN_FLOATING_SIDEBAR") {
      floatingSidebar.open();
      sendResponse({ ok: true, data: true });
      return;
    }

    if (message.type === "TOGGLE_FLOATING_SIDEBAR") {
      floatingSidebar.toggle();
      sendResponse({ ok: true, data: true });
      return;
    }

    if (message.type === "INSERT_TEXT_TO_ACTIVE_INPUT") {
      const inserted = writerTracker.insertText(message.text, message.mode);
      sendResponse(
        inserted
          ? { ok: true, data: true }
          : { ok: false, error: "Click inside a page input or editor first." }
      );
      return;
    }
  }
);
