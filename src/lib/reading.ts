import type { BriefEdition, BriefEntry, FactStatus } from "../types";
import { outlookDate } from "../outlook/location";
import { validEditionId } from "./edition-order";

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

// Retain the reader's filters and the already-encoded fragment across language changes.
// An explicit null selects the unpinned homepage when an archive file fails.
export function readingLanguageHref(location: URL, editionId: string | null | undefined, english: boolean) {
  const params = new URLSearchParams(location.search);
  const current = params.get("edition");
  const target = editionId === undefined ? current : editionId;
  const valid = validEditionId(target);
  params.set("view", "reading");
  if (valid) params.set("edition", target);
  else params.delete("edition");
  if (english) params.set("lang", "en");
  else params.delete("lang");
  // An invalid deep link must not send the other language back into recovery.
  // Issue-specific story IDs cannot safely travel to a different edition.
  const changed = (current !== null && current !== target) || (target !== null && !valid);
  const section = ["#archive", "#upcoming", "#catchup", "#content", "#top"].includes(location.hash) ||
    outlookDate(location.hash) !== null;
  return `${import.meta.env.BASE_URL}?${params}${changed && !section ? "" : location.hash}`;
}

const statusNames: Record<FactStatus, [string, string]> = {
  official: ["官方消息", "Official"], multi_source_verified: ["多源核实", "Verified by multiple sources"],
  media_report: ["媒体报道", "Media report"], media_relay_official: ["媒体转述官方", "Reported official statement"], unconfirmed: ["未经证实", "Unconfirmed"],
};

export function readingStatus(status: FactStatus, english: boolean) {
  return statusNames[status][english ? 1 : 0];
}
