import type { GameTitle } from "../types";

type CalendarName = Omit<GameTitle, "title_en"> & { title_en?: string; title_ja?: string };
type DisplayName = { primary: string; primaryLang?: "ja"; original?: string; originalLang?: "ja" };

/** Calendar presentation only. Canonical names and their research status stay intact. */
export function calendarTitle(title: CalendarName, english = false): DisplayName {
  const englishName = title.title_en?.trim();
  const original = englishName || (typeof title.title_ja === "string" ? title.title_ja.trim() : "");
  if (!original) return { primary: english ? "Title unavailable" : title.title_zh_cn?.trim() || "名称待核" };
  if (english || title.title_zh_status === "unavailable" || !title.title_zh_cn?.trim()) {
    return englishName ? { primary: original } : { primary: original, primaryLang: "ja" };
  }
  let primary = title.title_zh_cn.trim();
  // Older audited provisional names embedded this exact provenance suffix. Match
  // the structured original, not arbitrary parentheses (which may be part of a name).
  if (title.title_zh_status === "provisional_translation") {
    const suffix = `（${original}，暂译）`;
    if (primary.endsWith(suffix)) primary = primary.slice(0, -suffix.length).trim();
  }
  if (!primary) return { primary: original };
  const sameName = primary.normalize("NFKC").toLowerCase() === original.normalize("NFKC").toLowerCase();
  if (sameName) return { primary };
  return englishName ? { primary, original } : { primary, original, originalLang: "ja" };
}
