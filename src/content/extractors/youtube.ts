import type { PageContext } from "../../shared/protocol";

export function isYouTubeWatchPage(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      (parsed.hostname === "www.youtube.com" || parsed.hostname === "youtube.com") &&
      parsed.pathname === "/watch"
    );
  } catch {
    return false;
  }
}

export function extractYouTubeContext(doc: Document, url: string): PageContext {
  const title =
    doc.querySelector<HTMLMetaElement>('meta[name="title"]')?.content ||
    doc.title.replace(/\s*-\s*YouTube$/, "") ||
    url;
  const description =
    doc.querySelector<HTMLMetaElement>('meta[name="description"]')?.content || "";
  const channel =
    doc.querySelector<HTMLElement>("#owner #channel-name a")?.textContent?.trim() || "";

  const captionLines = Array.from(
    doc.querySelectorAll<HTMLElement>("ytd-transcript-segment-renderer .segment-text")
  )
    .map((el) => el.textContent?.trim())
    .filter((t): t is string => Boolean(t));

  const sections = [
    `Video Title: ${title}`,
    channel ? `Channel: ${channel}` : "",
    description ? `Description:\n${description}` : "",
    captionLines.length > 0
      ? `Visible Transcript:\n${captionLines.join("\n")}`
      : "Note: Open the YouTube transcript panel on the page if full transcript lines are needed."
  ].filter(Boolean);

  return {
    kind: "youtube",
    title,
    url,
    content: sections.join("\n\n").slice(0, 24_000),
    metadata: channel ? { channel } : undefined
  };
}
