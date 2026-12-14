const words = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("zh-CN", { granularity: "word" }) : undefined;
const ideographs = /^\p{Script=Han}/u;
const closing = /[，。！？、]$/u;

// Prefer breaks between words. Do not insert spaces or invisible characters
// that would get copied into a shared headline.
export function headlineParts(title: string) {
  const parts = title.split(
    /((?:《[^》]{1,9}》|\d{1,2} *月 *\d{1,2} *日|\d+(?:\.\d+)? *(?:小时|分钟|[人款项元天时年月日])|\p{Script=Han}+)[，。！？、]?)/u
  );
  return parts.flatMap((text, i) => {
    if (!text) return [];
    if (i % 2 === 0) return [{ text, keep: false }];
    const limit = parts[i - 2]?.endsWith("》") && !parts[i - 1] ? 8 : 4;
    const core = text.replace(closing, "");
    if (!ideographs.test(text) || core.length <= limit) return [{ text, keep: true }];
    if (!words) return [{ text, keep: false }];
    const segments: string[] = [];
    for (const { segment } of words.segment(core)) {
      // Some ICU dictionaries split productive suffixes, e.g. 服务 + 器.
      if (/^[器者版期]$/.test(segment) && segments.length) segments[segments.length - 1] += segment;
      else segments.push(segment);
    }
    segments[segments.length - 1] += text.slice(core.length);
    return segments.map((word) => ({ text: word, keep: word.length > 1 }));
  });
}
