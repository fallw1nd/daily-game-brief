import { validateEdition } from "../lib/brief";
import { matchesEditionDate, validEditionId } from "../lib/edition-order";
import { fetchJson } from "./fetchJson";
import { normalizeSearchIndex } from "./searchIndex";
import type {
  BriefEdition,
  BriefManifest,
  BriefManifestItem,
  BriefSearchIndex,
  EnglishLocaleIndex,
  EnglishLocaleOverlay,
} from "../types";

function dataUrl(path: string, baseUrl = import.meta.env.BASE_URL): string {
  const base = baseUrl.endsWith("/") ? baseUrl : baseUrl + "/";
  return `${base}data/${path.replace(/^\/+/, "")}`;
}

export function latestBriefUrl(baseUrl = import.meta.env.BASE_URL): string {
  return dataUrl("latest.json", baseUrl);
}

export function manifestUrl(baseUrl = import.meta.env.BASE_URL): string {
  return dataUrl("manifest.json", baseUrl);
}

export function searchIndexUrl(baseUrl = import.meta.env.BASE_URL): string {
  return dataUrl("search-index.json", baseUrl);
}

export function englishLocaleIndexUrl(baseUrl = import.meta.env.BASE_URL): string {
  return dataUrl("locales/en/index.json", baseUrl);
}

export function englishOverlayUrl(
  editionId: string,
  baseUrl = import.meta.env.BASE_URL,
): string {
  return dataUrl(`locales/en/${archivePath(editionId)}`, baseUrl);
}

function archivePath(editionId: string): string {
  if (!validEditionId(editionId)) throw new Error("Invalid archive edition ID.");
  return `archive/${editionId.slice(0, 4)}/${editionId.slice(5, 7)}/${editionId}.json`;
}

export function archivedBriefUrl(
  item: Pick<BriefManifestItem, "id" | "path"> | string,
  baseUrl = import.meta.env.BASE_URL,
): string {
  const path = archivePath(typeof item === "string" ? item : item.id);
  if (typeof item !== "string" && item.path !== path && item.path !== "/" + path) {
    throw new Error("Archive path does not match the requested edition.");
  }
  return dataUrl(path, baseUrl);
}

export async function loadPublishedEdition(
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<BriefEdition> {
  const candidate = await fetchJson(latestBriefUrl(), signal, fetcher);
  const errors = validateEdition(candidate, { requireEnvelope: true });
  if (errors.length > 0) throw new Error(`brief validation failed: ${errors.join("; ")}`);
  return candidate as BriefEdition;
}

export async function loadBriefManifest(
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<BriefManifest> {
  const candidate = await fetchJson(manifestUrl(), signal, fetcher) as BriefManifest;
  if (candidate?.schemaVersion !== 1 || !Array.isArray(candidate.editions)) {
    throw new Error("brief manifest is invalid");
  }
  const ids = new Set<string>();
  for (const item of candidate.editions) {
    if (!item || !matchesEditionDate(item.id, item.date, item.period) || ids.has(item.id) ||
        !Number.isSafeInteger(item.issueNumber) || item.issueNumber < 1 ||
        (item.archiveTitle != null && typeof item.archiveTitle !== "string")) {
      throw new Error("brief manifest is invalid");
    }
    ids.add(item.id);
  }
  return candidate;
}

export async function loadSearchIndex(
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<BriefSearchIndex> {
  return normalizeSearchIndex(await fetchJson(searchIndexUrl(), signal, fetcher, "no-cache"), "zh-CN");
}

export async function loadEnglishLocaleIndex(
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<EnglishLocaleIndex> {
  const candidate = await fetchJson(englishLocaleIndexUrl(), signal, fetcher) as EnglishLocaleIndex;
  if (candidate?.schemaVersion !== 1 || candidate.locale !== "en" || !Array.isArray(candidate.editions)) {
    throw new Error("English locale index is invalid");
  }
  const ids = new Set<string>();
  for (const item of candidate.editions) {
    if (!validEditionId(item?.editionId) || ids.has(item.editionId) ||
        (item.status !== "unavailable" && item.status !== "available") ||
        (item.status === "available" && (typeof item.archiveTitle !== "string" || !item.archiveTitle.trim()))) {
      throw new Error("English locale index is invalid");
    }
    ids.add(item.editionId);
  }
  return candidate;
}

export async function loadEnglishOverlay(
  editionId: string,
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<EnglishLocaleOverlay> {
  const candidate = await fetchJson(englishOverlayUrl(editionId), signal, fetcher, "no-cache") as EnglishLocaleOverlay;
  if (candidate?.schemaVersion !== 1 || candidate.locale !== "en" || candidate.editionId !== editionId) {
    throw new Error("English locale overlay is invalid");
  }
  return candidate;
}

export async function loadArchivedEdition(
  item: Pick<BriefManifestItem, "id" | "path"> | string,
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<BriefEdition> {
  const candidate = await fetchJson(archivedBriefUrl(item), signal, fetcher, "no-cache");
  const errors = validateEdition(candidate, { requireEnvelope: true });
  if (errors.length > 0) throw new Error(`archived brief validation failed: ${errors.join("; ")}`);
  const requestedId = typeof item === "string" ? item : item.id;
  if ((candidate as BriefEdition).id !== requestedId) throw new Error("Archived edition does not match the requested edition.");
  return candidate as BriefEdition;
}
