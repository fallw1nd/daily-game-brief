import { normalizeArchiveText } from "./brief";

// Only unambiguous edition references leave full-text search. In particular,
// "007", "2042" and the numbers in game names must remain ordinary terms.
// Match the manifest's literal calendar dates, never Date's rollover rules.
export function archiveEditionQuery(term: string): string | number | undefined {
  const issue = /^(?:(?:#|no\.|no\s)\s*(\d+)|(?:第\s*)?(\d+)\s*期)$/i.exec(term);
  if (issue) return Number(issue[1] ?? issue[2]);
  const date = /^(\d{4})([-./])(\d{1,2})\2(\d{1,2})$/.exec(term);
  if (date) return [date[1], date[3].padStart(2, "0"), date[4].padStart(2, "0")].join("-");
  const chinese = /^(\d{4})年(\d{1,2})月(\d{1,2})日$/.exec(term);
  if (chinese) return [chinese[1], chinese[2].padStart(2, "0"), chinese[3].padStart(2, "0")].join("-");
}

// A short date can also be a version number, and a bare number can be a
// game title. Offer actual catalogue matches alongside the keyword hits.
// Never infer a year, or treat a zero-padded title like 007 as an issue.
export function archiveEditionHint(term: string): string | number | undefined {
  if (/^[1-9]\d{0,2}$/.test(term)) return Number(term);
  const day = /^(\d{1,2})(?:[-./]|月)(\d{1,2})日?$/.exec(term);
  if (day) return day[1].padStart(2, "0") + "-" + day[2].padStart(2, "0");
}

// A complete issue or date can be resolved locally. While a possible date
// or issue is being typed, let the next character arrive before downloading
// the index. A pause or Enter still searches numeric game titles normally.
export function archiveIndexIntent(query?: string | null) {
  const term = normalizeArchiveText(query ?? "").trim();
  if (!term || archiveEditionQuery(term) !== undefined) return "skip";
  if (/^(?:\d{1,4}(?:[-./年]\d{0,2}(?:[-./月]\d{0,2})?)?|#|第\s*\d*|n(?:o\.?)?)$/i.test(term)) return "pause";
  return "load";
}
