export class WriterTargetTracker {
  private lastTarget: HTMLInputElement | HTMLTextAreaElement | HTMLElement | null = null;
  private ac: AbortController | null = null;

  mount(): void {
    this.ac?.abort();
    const ac = new AbortController();
    this.ac = ac;

    document.addEventListener(
      "focusin",
      (ev) => {
        const target = ev.target;
        if (this.isEditableElement(target)) {
          this.lastTarget = target;
        }
      },
      { capture: true, signal: ac.signal }
    );
  }

  destroy(): void {
    this.ac?.abort();
    this.lastTarget = null;
  }

  private isEditableElement(
    node: EventTarget | null
  ): node is HTMLInputElement | HTMLTextAreaElement | HTMLElement {
    if (!(node instanceof HTMLElement)) return false;
    if (node.tagName === "TEXTAREA") return !(node as HTMLTextAreaElement).readOnly;
    if (node.tagName === "INPUT") {
      const input = node as HTMLInputElement;
      const textTypes = ["text", "search", "email", "url", "tel"];
      return textTypes.includes(input.type) && !input.readOnly;
    }
    return node.isContentEditable;
  }

  insertText(text: string, mode: "replace" | "append"): boolean {
    const active = document.activeElement;
    const target = this.isEditableElement(active) ? active : this.lastTarget;
    if (!target || !document.contains(target)) return false;

    target.focus();

    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
      const start = target.selectionStart ?? target.value.length;
      const end = target.selectionEnd ?? target.value.length;
      if (mode === "replace") {
        if (start !== end) {
          target.setRangeText(text, start, end, "end");
        } else {
          target.value = text;
        }
      } else {
        const prefix = target.value && !target.value.endsWith(" ") ? " " : "";
        target.value = `${target.value}${prefix}${text}`;
      }
      target.dispatchEvent(new Event("input", { bubbles: true }));
      target.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }

    if (target.isContentEditable) {
      if (mode === "replace") {
        target.textContent = text;
      } else {
        target.textContent = `${target.textContent ?? ""}${target.textContent ? " " : ""}${text}`;
      }
      target.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    }

    return false;
  }
}
