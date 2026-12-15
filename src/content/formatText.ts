export function escapeHtml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function appendInlineNodes(parent: HTMLElement, text: string): void {
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      const strong = document.createElement("strong");
      strong.textContent = token.slice(2, -2);
      strong.style.fontWeight = "600";
      strong.style.color = "#f8fafc";
      parent.appendChild(strong);
    } else if (token.startsWith("`") && token.endsWith("`")) {
      const code = document.createElement("code");
      code.textContent = token.slice(1, -1);
      code.style.fontFamily = "ui-monospace, SFMono-Regular, monospace";
      code.style.fontSize = "11px";
      code.style.padding = "1px 4px";
      code.style.borderRadius = "4px";
      code.style.background = "rgba(139, 92, 246, 0.18)";
      code.style.color = "#a7f3d0";
      parent.appendChild(code);
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parent.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
}

/**
 * Safely renders markdown (headings, lists, fenced code, bold, inline code) into DOM nodes.
 * Escapes raw HTML by strictly constructing text/element nodes rather than injecting model HTML.
 */
export function renderFormattedText(container: HTMLElement, rawMarkdown: string): void {
  container.replaceChildren();
  const lines = rawMarkdown.split(/\r?\n/);

  let inCodeBlock = false;
  let codeLines: string[] = [];
  let listEl: HTMLUListElement | HTMLOListElement | null = null;
  let listType: "ul" | "ol" | null = null;

  const flushList = () => {
    if (listEl) {
      container.appendChild(listEl);
      listEl = null;
      listType = null;
    }
  };

  const flushCode = () => {
    const pre = document.createElement("pre");
    pre.style.margin = "6px 0";
    pre.style.padding = "8px 10px";
    pre.style.borderRadius = "8px";
    pre.style.background = "rgba(2, 6, 23, 0.9)";
    pre.style.border = "1px solid rgba(148, 163, 184, 0.22)";
    pre.style.overflowX = "auto";
    pre.style.fontFamily = "ui-monospace, SFMono-Regular, monospace";
    pre.style.fontSize = "11px";
    pre.style.lineHeight = "1.45";
    pre.style.color = "#a7f3d0";
    const code = document.createElement("code");
    code.textContent = codeLines.join("\n");
    pre.appendChild(code);
    container.appendChild(pre);
    codeLines = [];
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (trimmed.startsWith("```")) {
      flushList();
      if (!inCodeBlock) {
        inCodeBlock = true;
        codeLines = [];
      } else {
        inCodeBlock = false;
        flushCode();
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(rawLine);
      continue;
    }

    const headingMatch = rawLine.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushList();
      const level = headingMatch[1].length;
      const h = document.createElement(level === 1 ? "h3" : "h4");
      h.style.margin = "6px 0 4px";
      h.style.fontWeight = "600";
      h.style.fontSize = level === 1 ? "13.5px" : "12.5px";
      h.style.color = "#f8fafc";
      appendInlineNodes(h, headingMatch[2]);
      container.appendChild(h);
      continue;
    }

    const ulMatch = rawLine.match(/^\s*[-*]\s+(.+)$/);
    if (ulMatch) {
      if (listType !== "ul") {
        flushList();
        listEl = document.createElement("ul");
        listEl.style.margin = "4px 0 6px";
        listEl.style.paddingLeft = "18px";
        listType = "ul";
      }
      const li = document.createElement("li");
      li.style.marginBottom = "3px";
      appendInlineNodes(li, ulMatch[1]);
      listEl!.appendChild(li);
      continue;
    }

    const olMatch = rawLine.match(/^\s*\d+\.\s+(.+)$/);
    if (olMatch) {
      if (listType !== "ol") {
        flushList();
        listEl = document.createElement("ol");
        listEl.style.margin = "4px 0 6px";
        listEl.style.paddingLeft = "18px";
        listType = "ol";
      }
      const li = document.createElement("li");
      li.style.marginBottom = "3px";
      appendInlineNodes(li, olMatch[1]);
      listEl!.appendChild(li);
      continue;
    }

    flushList();

    if (!trimmed) {
      const spacer = document.createElement("div");
      spacer.style.height = "6px";
      container.appendChild(spacer);
      continue;
    }

    const p = document.createElement("p");
    p.style.margin = "0 0 5px";
    appendInlineNodes(p, rawLine);
    container.appendChild(p);
  }

  flushList();
  if (inCodeBlock && codeLines.length > 0) {
    flushCode();
  }
}
