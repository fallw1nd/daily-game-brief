import { normalizeHeadline, stripHtml } from "./news-pipeline.mjs";

export const MAX_EVIDENCE_CHARS = 4000;

// AUTOMATON has a visible h2 sponsorship badge directly below its article h1.
// Preserve that explicit source disclosure, not quoted words or footer promotions.
function visibleSourceDisclosure(body, sourceUrl) {
  try {
    if (new URL(sourceUrl).hostname !== "automaton-media.com") return null;
  } catch { return null; }
  const firstHeadline = /<h1\b[^>]*>[\s\S]*?<\/h1>/i.exec(body);
  if (!firstHeadline) return null;
  const afterHeadline = body.slice(firstHeadline.index + firstHeadline[0].length);
  const badge = /^\s*<h2\b[^>]*>([\s\S]*?)<\/h2>/i.exec(afterHeadline);
  return badge && stripHtml(badge[1]).trim() === "Sponsored Content"
    ? "Source disclosure (AUTOMATON): Sponsored Content"
    : null;
}

export function evidenceText(html, candidate, meta, sourceUrl) {
  const body = html.replace(/<(script|style|svg|nav|footer|noscript)\b[\s\S]*?<\/\1>/gi, " ").replace(/<!--([\s\S]*?)-->/g, " ");
  const disclosure = visibleSourceDisclosure(body, sourceUrl);
  const paragraphs = [...body.matchAll(/<(?:p|h1|h2)\b[^>]*>([\s\S]*?)<\/(?:p|h1|h2)>/gi)]
    .map((match) => stripHtml(match[1])).filter((text) => text.length >= 30 && text.length <= 1600);
  const tokens = normalizeHeadline(candidate.subjectKey || candidate.headline).split(" ").filter((token) => token.length >= 3).slice(0, 8);
  const relevant = paragraphs.filter((paragraph) => {
    const normalized = normalizeHeadline(paragraph);
    return tokens.some((token) => normalized.includes(token));
  });
  const selected = [...new Set([meta.description && stripHtml(meta.description), ...relevant.slice(0, 8), ...paragraphs.slice(0, 5)].filter(Boolean))];
  if (!selected.length) return "";
  return [disclosure, ...selected].filter(Boolean).join("\n").slice(0, MAX_EVIDENCE_CHARS);
}
