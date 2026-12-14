import type { BriefEdition } from "../types";
import { edition } from "./brief";
import { loadPublishedEdition } from "./briefLoader";

export type BriefLoadResult = {
  edition: BriefEdition;
  source: "remote" | "fallback";
  error?: string;
};

// This module is only loaded by the classic Chinese route. Its fallback must
// already be available if the network disappears after the app has loaded.
export async function loadLatestEdition(
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<BriefLoadResult> {
  try {
    return { edition: await loadPublishedEdition(signal, fetcher), source: "remote" };
  } catch (error) {
    if (signal?.aborted) throw error;
    return {
      edition,
      source: "fallback",
      error: error instanceof Error ? error.message : "unknown brief loading error",
    };
  }
}
