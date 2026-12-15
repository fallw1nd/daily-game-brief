import type { BriefEntry, BriefSearchEntry } from "../types";

// The first eight issues used a separate subject column. Migration put all
// issues on schema v2 without a column-layout flag. Two English overlays have
// self-contained headlines. Only these reviewed layouts need reconstruction.
type SubjectColumn = "both" | "zh-only";
const archivedColumns = new Map<string, SubjectColumn>([
  ["2026-08-21-am", "both"],
  ["2026-08-21-pm", "both"],
  ["2026-08-22-am", "zh-only"],
  ["2026-08-22-pm", "both"],
  ["2026-08-23-am", "both"],
  ["2026-08-23-pm", "both"],
  ["2026-08-24-am", "both"],
  ["2026-08-24-pm", "zh-only"],
]);

const fold = (value: string) => value.normalize("NFKC").replace(/[‘’]/g, "'").replace(/\s+/g, " ").toLowerCase();

type HeadlineEntry = Pick<BriefEntry, "headline" | "title"> | Pick<BriefSearchEntry, "headline" | "titleZhCn" | "titleEn">;

export function fullHeadline(entry: HeadlineEntry, english: boolean, editionId: string) {
  const { headline } = entry;
  const column = archivedColumns.get(editionId);
  if (!column || (english && column === "zh-only")) return headline;
  const local = !english && ("title" in entry ? entry.title.title_zh_cn : entry.titleZhCn);
  const original = "title" in entry ? entry.title.title_en : entry.titleEn;
  const subject = local || original;
  if (!subject) return headline;
  const text = fold(headline);
  const names = [local && local.split("（")[0], original];
  if (names.some((name) => name && text.includes(fold(name)))) return headline;
  return subject + (english ? " — " : " ") + headline;
}

export function listHeadline(entry: HeadlineEntry, english: boolean, editionId: string) {
  // A few early briefs prepended the identical title twice. Collapse only
  // that exact repetition in lists. Keep the full source text in detail.
  return fullHeadline(entry, english, editionId).replace(/^(《[^《》]+》)：(?=\1)/u, "");
}

const words = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("zh-CN", { granularity: "word" }) : undefined;
const ideographs = /^\p{Script=Han}/u;

// Only bind short expressions. Larger titles keep the browser's native line
// breaks, including the opening/closing marks around long, mixed-script names.
const expressions =
  /《[^《》\n]+》|(?:\d{4} *年 *)?\d{1,2} *月 *\d{1,2} *日|\d{1,2} *时 *\d{1,2} *分|\d{1,2}:\d{2}(?: [AP]M)?|\d{1,8}(?:\.\d+)? *(?:小时|分钟|[人款项元天时年月日])/;
const tail = /[，。！？、；：）】》」』”’]*/;
const closing = new RegExp(tail.source + "$", "u");
const summary = new RegExp("((?:" + expressions.source + ")" + tail.source + ")", "u");
const headline = new RegExp("((?:" + expressions.source + "|\\p{Script=Han}+)" + tail.source + ")", "u");
const translationNote = new RegExp("(暂译）" + tail.source + ")", "u");
const finalClause = /(?:^|[，。！？；])(\p{Script=Han}{2,8}[。！？])$/u;

// Do not insert spaces or invisible characters that would be copied or read
// aloud. Ordinary body text doesn't need full dictionary segmentation.
export function headlineParts(text: string, prose = false) {
  const parts = text.split(prose ? summary : headline);
  return parts.flatMap((chunk, i) => {
    if (!chunk) return [];
    if (i % 2 === 0) {
      // Keep a short closing qualification such as “原因尚未公开。” intact.
      const ending = prose && i === parts.length - 1 && finalClause.exec(chunk)?.[1];
      return ending
        ? [
            { text: chunk.slice(0, -ending.length), keep: false },
            { text: ending, keep: true },
          ]
        : [{ text: chunk, keep: false }];
    }
    if (!ideographs.test(chunk)) {
      if (!chunk.startsWith("《") || chunk.indexOf("》") <= 10) return [{ text: chunk, keep: true }];
      // A long bilingual title may wrap freely, except for its qualification.
      return chunk.split(translationNote).flatMap((text, j) => (text ? [{ text, keep: j % 2 === 1 }] : []));
    }
    const limit = parts[i - 2]?.endsWith("》") && !parts[i - 1] ? 8 : 4;
    const core = chunk.replace(closing, "");
    if (core.length <= limit) return [{ text: chunk, keep: true }];
    if (!words) return [{ text: chunk, keep: false }];
    const segments: string[] = [];
    for (const { segment } of words.segment(core)) {
      // Some ICU dictionaries split productive suffixes, e.g. 服务 + 器.
      if (/^[器者版期]$/.test(segment) && segments.length) segments[segments.length - 1] += segment;
      else segments.push(segment);
    }
    segments[segments.length - 1] += chunk.slice(core.length);
    return segments.map((word) => ({ text: word, keep: word.length > 1 }));
  });
}
