import type { BriefEdition, EnglishEntryOverlay, EnglishLocaleOverlay, EnglishUpcomingOverlay, SourceLink } from "../types";
import { readableSourceReport } from "./brief";
import { factsProjection, localeProjection, stableJson, upcomingKey } from "./locale-projection.js";
import { programmaticRegionLabel, programmaticReleaseTypeLabel, programmaticSourceLabel } from "./locale-dictionary.js";

export type EnglishRenderState =
  | { status: "available"; warning?: string }
  | { status: "stale"; message: string }
  | { status: "invalid"; message: string };

async function sha256(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(stableJson(value));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return `sha256:${Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

function hasText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

// Index positions alone cannot bind translated labels to a story or a release.
// Retain the fallback key used by early calendar items without a stable ID.
export function matchesEnglishEdition(canonical: BriefEdition, overlay: EnglishLocaleOverlay): boolean {
  return overlay?.schemaVersion === 1 && overlay.locale === "en" &&
    overlay.editionId === canonical.id && overlay.baseSchemaVersion === (canonical.schemaVersion ?? 1) &&
    hasText(overlay.archiveTitle) &&
    Array.isArray(overlay.entries) && overlay.entries.length === canonical.entries.length &&
    canonical.entries.every((entry, index) => {
      const item = overlay.entries[index];
      return item?.entryId === entry.id && [item.headline, item.summary, item.verification, item.timeNote].every(hasText);
    }) &&
    Array.isArray(overlay.upcoming) && overlay.upcoming.length === canonical.upcoming.length &&
    canonical.upcoming.every((release, index) => {
      const item = overlay.upcoming[index];
      return (item?.upcomingId ?? item?.upcomingKey) === upcomingKey(canonical.id, release);
    }) &&
    (overlay.sourceReport === undefined || readableSourceReport(overlay.sourceReport));
}

export async function validateEnglishOverlayForRender(
  canonical: BriefEdition,
  overlay: EnglishLocaleOverlay,
): Promise<EnglishRenderState> {
  const message = "English version is temporarily unavailable for this edition.";
  if (!matchesEnglishEdition(canonical, overlay)) return { status: "invalid", message };
  try {
    // A Chinese copy edit alone does not invalidate a verified translation.
    const [facts, translation] = await Promise.all([
      sha256(factsProjection(canonical)),
      sha256(localeProjection(overlay)),
    ]);
    if (facts !== overlay.factsDigest) return { status: "stale", message };
    if (translation !== overlay.localeDigest) return { status: "invalid", message };
    return { status: "available" };
  } catch {
    // Web Crypto can be unavailable outside a secure context.
    return { status: "invalid", message };
  }
}

export function resolveEnglishEntryLabels(
  canonical: BriefEdition["entries"][number],
  overlay: EnglishEntryOverlay,
) {
  const sourceLabels = new Map<number, string>();
  const supplied = overlay.sourceLabels ?? [];
  if (!Array.isArray(supplied)) return null;
  for (const item of supplied) {
    if (!Number.isInteger(item?.sourceIndex) || !canonical.sources[item.sourceIndex] ||
        sourceLabels.has(item.sourceIndex) || !hasText(item.label)) return null;
    sourceLabels.set(item.sourceIndex, item.label);
  }
  const regionLabel = overlay.regionLabel ?? programmaticRegionLabel(canonical.region);
  const releaseTypeLabel = overlay.releaseTypeLabel ?? programmaticReleaseTypeLabel(canonical.releaseType);
  if (!hasText(regionLabel) || typeof releaseTypeLabel !== "string") return null;
  const sources: SourceLink[] = [];
  for (const [index, source] of canonical.sources.entries()) {
    const label = sourceLabels.get(index) ?? programmaticSourceLabel(source.label);
    if (!hasText(label)) return null;
    sources.push({ label, url: source.url, kind: source.kind });
  }
  return { regionLabel, releaseTypeLabel, sources };
}

export function resolveEnglishUpcomingLabels(
  canonical: BriefEdition["upcoming"][number],
  overlay: EnglishUpcomingOverlay,
) {
  const regionLabel = overlay.regionLabel ?? programmaticRegionLabel(canonical.region);
  const releaseTypeLabel = overlay.releaseTypeLabel ?? programmaticReleaseTypeLabel(canonical.releaseType);
  const sourceLabel = overlay.sourceLabel ?? programmaticSourceLabel(canonical.source.label);
  if (!hasText(regionLabel) || typeof releaseTypeLabel !== "string" || !hasText(sourceLabel)) return null;
  return { regionLabel, releaseTypeLabel, sourceLabel };
}
