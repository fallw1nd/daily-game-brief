import type { BriefEdition, BriefEntry, FactStatus } from "../types";

export function readingLead(edition: BriefEdition): BriefEntry | undefined {
  return edition.entries.find((entry) => entry.id === edition.leadEntryId)
    ?? edition.entries.find((entry) => entry.section === "focus")
    ?? edition.entries[0];
}

export function readingWindow(edition: BriefEdition): string {
  return `${edition.windowStart} → ${edition.windowEnd} (${edition.timezone})`;
}

export function readingHref(editionId?: string, entryId?: string, english = false): string {
  const params = new URLSearchParams({ view: "reading" });
  if (editionId) params.set("edition", editionId);
  if (english) params.set("lang", "en");
  return `${import.meta.env.BASE_URL}?${params}${entryId ? `#${encodeURIComponent(entryId)}` : ""}`;
}

const statusNames: Record<FactStatus, [string, string]> = {
  official: ["官方消息", "Official"], multi_source_verified: ["多源核实", "Verified by multiple sources"],
  media_report: ["媒体报道", "Media report"], media_relay_official: ["媒体转述官方", "Reported official statement"], unconfirmed: ["未经证实", "Unconfirmed"],
};

export function readingStatus(status: FactStatus, english: boolean) {
  return statusNames[status][english ? 1 : 0];
}
