import { normalizeArchiveText } from "./brief";

// Only unambiguous edition references leave full-text search. In particular,
// "007", "2042" and the numbers in game names must remain ordinary terms.
// Match the manifest's literal calendar dates, never Date's rollover rules.
export function archiveEditionQuery(term: string): string | number | undefined {
  const issue = /^(?:(?:#|no\.|no\s)\s*(\d+)|第\s*(\d+)\s*期)$/i.exec(term);
  if (issue) return Number(issue[1] ?? issue[2]);
  const date = /^(\d{4})([-./])(\d{1,2})\2(\d{1,2})$/.exec(term);
  if (date) return [date[1], date[3].padStart(2, "0"), date[4].padStart(2, "0")].join("-");
  const chinese = /^(\d{4})年(\d{1,2})月(\d{1,2})日$/.exec(term);
  if (chinese) return [chinese[1], chinese[2].padStart(2, "0"), chinese[3].padStart(2, "0")].join("-");
}

// A date/issue permalink can open entirely from the manifest on the reading page.
export function needsArchiveIndex(query: string | null): boolean {
  const term = normalizeArchiveText(query ?? "").trim();
  return Boolean(term) && archiveEditionQuery(term) === undefined;
}
