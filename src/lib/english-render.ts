import type { BriefEdition, BriefEntry, EnglishLocaleOverlay, ImageAsset, UpcomingEntry } from "../types";
import { assetKey } from "./locale-projection.js";
import { matchesEnglishEdition, resolveEnglishEntryLabels, resolveEnglishUpcomingLabels } from "./locale";

function translatedImage(
  ownerId: string,
  asset: ImageAsset,
  overlay: EnglishLocaleOverlay["entries"][number],
): ImageAsset {
  const key = overlay.mediaAlts?.length ? assetKey(ownerId, asset) : undefined;
  const translation = overlay.mediaAlts?.find((item) => item.assetKey === key);
  return {
    ...asset,
    alt: translation?.alt?.trim() ? translation.alt : `Image for: ${overlay.headline}`,
    ...(translation?.creditLabel?.trim() ? { credit: translation.creditLabel } : {}),
  };
}

function englishMediaNote(note: string | undefined, kind: "Image" | "Cover"): string {
  if (note?.trim()) {
    // Keep already translated notes; do not invent a translation of audit reasons.
    if (!/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(note)) return note;
    return `${kind} availability details are recorded in the Chinese edition.`;
  }
  return `Verified ${kind.toLowerCase()} unavailable.`;
}

function projectEntry(
  canonical: BriefEntry,
  overlay: EnglishLocaleOverlay["entries"][number],
): BriefEntry | null {
  const labels = resolveEnglishEntryLabels(canonical, overlay);
  if (!labels) return null;
  const mediaAlts = overlay.mediaAlts ?? [];
  if (!Array.isArray(mediaAlts) ||
      mediaAlts.some(item => typeof item?.assetKey !== "string" || typeof item.alt !== "string" ||
        (item.creditLabel !== undefined && typeof item.creditLabel !== "string"))) return null;
  return {
    ...canonical,
    title: {
      ...canonical.title,
      title_zh_cn: undefined,
    },
    ...(canonical.imageNote?.trim() || canonical.image_status === "unavailable"
      ? { imageNote: englishMediaNote(canonical.imageNote, "Image") } : {}),
    headline: overlay.headline,
    summary: overlay.summary,
    verification: overlay.verification,
    timeNote: overlay.timeNote,
    region: labels.regionLabel,
    ...(labels.releaseTypeLabel ? { releaseType: labels.releaseTypeLabel } : { releaseType: undefined }),
    sources: labels.sources,
    ...(canonical.images ? {
      images: canonical.images.map((asset) => translatedImage(canonical.id, asset, overlay)),
    } : {}),
  };
}

function projectUpcoming(
  canonical: UpcomingEntry,
  overlay: EnglishLocaleOverlay["upcoming"][number],
): UpcomingEntry | null {
  const labels = resolveEnglishUpcomingLabels(canonical, overlay);
  if (!labels || (overlay.coverAlt !== undefined && typeof overlay.coverAlt !== "string")) return null;
  return {
    ...canonical,
    title: {
      ...canonical.title,
      title_zh_cn: undefined,
    },
    region: labels.regionLabel,
    releaseType: labels.releaseTypeLabel,
    source: { ...canonical.source, label: labels.sourceLabel },
    ...(canonical.coverNote?.trim() || canonical.cover_status === "unavailable"
      ? { coverNote: englishMediaNote(canonical.coverNote, "Cover") } : {}),
    ...(canonical.cover
      ? { cover: { ...canonical.cover, alt: overlay.coverAlt?.trim() ? overlay.coverAlt : `${canonical.title.title_en?.trim() || "Game"} cover art` } }
      : {}),
  };
}

export function projectEnglishEdition(
  canonical: BriefEdition,
  overlay: EnglishLocaleOverlay,
): BriefEdition | null {
  if (!matchesEnglishEdition(canonical, overlay)) return null;
  const entries: BriefEntry[] = [];
  for (const [index, entry] of canonical.entries.entries()) {
    const translated = projectEntry(entry, overlay.entries[index]);
    if (!translated) return null;
    entries.push(translated);
  }
  const upcoming: UpcomingEntry[] = [];
  for (const [index, release] of canonical.upcoming.entries()) {
    const translated = projectUpcoming(release, overlay.upcoming[index]);
    if (!translated) return null;
    upcoming.push(translated);
  }
  const calendarReview = canonical.sourceReport?.calendarReview;
  return {
    ...canonical,
    archiveTitle: overlay.archiveTitle,
    entries,
    upcoming,
    sourceReport: overlay.sourceReport
      ? { ...overlay.sourceReport, calendarReview }
      : calendarReview ? { checked: [], limited: [], note: "", calendarReview } : undefined,
  };
}
