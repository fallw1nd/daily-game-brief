import type { BriefSearchEntry, BriefSearchIndex, BriefSearchIndexPayload, Locale } from "../types";
import { isFactStatus, isStringList } from "../lib/brief";
import { matchesEditionDate } from "../lib/edition-order";

function readable(entry: BriefSearchEntry) {
  return !!entry && matchesEditionDate(entry.editionId, entry.date, entry.period) &&
    Number.isSafeInteger(entry.issueNumber) && entry.issueNumber > 0 &&
    typeof entry.entryId === "string" && entry.entryId.trim().length > 0 &&
    typeof entry.headline === "string" && typeof entry.summary === "string" &&
    typeof entry.titleEn === "string" && (entry.titleZhCn == null || typeof entry.titleZhCn === "string") &&
    (entry.titleKey == null || typeof entry.titleKey === "string") &&
    isStringList(entry.platforms) && typeof entry.region === "string" && isFactStatus(entry.factStatus);
}

// Both views read the same index. Retain Canonical names for search while taking
// headlines and summaries only from the requested, published locale.
export function normalizeSearchIndex(payload: unknown, locale: Locale): BriefSearchIndex {
  const index = payload as BriefSearchIndexPayload;
  const invalid = "brief search index is invalid";
  if (index?.schemaVersion === 1 && Array.isArray(index.entries)) {
    if (locale === "en") return { schemaVersion: 1, updatedAt: "", entries: [] };
    if (!index.entries.every(readable)) throw new Error(invalid);
    return index;
  }
  if (index?.schemaVersion !== 2 || !Array.isArray(index.items)) throw new Error(invalid);

  const entries: BriefSearchEntry[] = [];
  for (const item of index.items) {
    if (!item?.copy) throw new Error(invalid);
    if (locale === "en") {
      if (!Array.isArray(item.availableLocales)) throw new Error(invalid);
      if (!item.availableLocales.includes("en") || !item.copy.en) continue;
    }
    const copy = item.copy[locale];
    if (!copy) throw new Error(invalid);
    const entry: BriefSearchEntry = {
      editionId: item.editionId,
      issueNumber: item.issue,
      ...(item.tracking ? { tracking: true } : {}),
      date: item.date,
      period: item.period,
      entryId: item.entryId,
      titleKey: item.titleKey,
      section: item.section,
      titleStatus: item.titleStatus,
      titleZhCn: item.titleZhCn,
      titleEn: item.titleEn ?? item.copy.en?.subject ?? copy.subject,
      headline: copy.headline,
      summary: copy.summary,
      platforms: item.platforms,
      region: item.region,
      factStatus: item.factStatus,
    };
    if (!readable(entry)) throw new Error(invalid);
    entries.push(entry);
  }
  return { schemaVersion: 1, updatedAt: index.updatedAt, entries };
}
