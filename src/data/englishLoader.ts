import type { BriefSearchIndex } from "../types";
import { searchIndexUrl } from "./briefLoader";
import { fetchJson } from "./fetchJson";
import { normalizeSearchIndex } from "./searchIndex";

export async function loadEnglishSearchIndex(
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<BriefSearchIndex> {
  return normalizeSearchIndex(await fetchJson(searchIndexUrl(), signal, fetcher, "no-cache"), "en");
}
