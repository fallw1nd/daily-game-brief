import { useCallback, useEffect, useRef, useState } from "react";
import { loadBriefManifest, loadSearchIndex } from "../data/briefLoader";
import { loadEnglishSearchIndex } from "../data/englishLoader";
import type { BriefManifest, BriefSearchIndex } from "../types";

interface Options {
  english: boolean;
  injected?: boolean;
  initialManifest?: BriefManifest | null;
  initialSearchIndex?: BriefSearchIndex | null;
  searchOnOpen?: boolean;
}

// The catalogue and the much larger search index are optional. A failure or
// retry of one must leave the edition, the other index and the viewport intact.
export function useArchiveData({
  english,
  injected,
  initialManifest,
  initialSearchIndex,
  searchOnOpen = false,
}: Options) {
  const archiveRef = useRef<HTMLElement>(null);
  const [manifest, setManifest] = useState(initialManifest ?? undefined);
  const [manifestState, setManifestState] = useState<"loading" | "ready" | "error">(
    initialManifest ? "ready" : injected ? "error" : "loading"
  );
  const [manifestRetry, setManifestRetry] = useState(0);
  const language = english ? "en" : "zh";
  const [requested, setRequested] = useState<"en" | "zh">();
  const requestSearch = useCallback(() => setRequested(language), [language]);
  const searchRequested = searchOnOpen || requested === language;
  // A Chinese source in the English Outlook can open Chinese coverage.
  // Keep the reader's original search intact throughout this round trip.
  const [indexes, setIndexes] = useState<Partial<Record<"zh" | "en", BriefSearchIndex | null>>>({});
  const result = initialSearchIndex ?? indexes[language];

  useEffect(() => {
    if (injected || initialManifest) return;
    const controller = new AbortController();
    setManifestState("loading");
    void loadBriefManifest(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) {
          setManifest(value);
          setManifestState("ready");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setManifestState("error");
      });
    return () => controller.abort();
  }, [injected, initialManifest, manifestRetry]);

  // Browsing editions only needs the manifest. Fetch full text on search
  // intent, an existing query or a topic visit, even without IntersectionObserver.
  useEffect(() => {
    if (result !== undefined || !searchRequested) return;
    const controller = new AbortController();
    const load = language === "en" ? loadEnglishSearchIndex : loadSearchIndex;
    const finish = (value: BriefSearchIndex | null) => {
      if (!controller.signal.aborted) setIndexes((prev) => ({ ...prev, [language]: value }));
    };
    void load(controller.signal).then(finish, () => finish(null));
    return () => controller.abort();
  }, [language, result, searchRequested]);

  return {
    archiveRef,
    manifest,
    manifestState,
    retryManifest: () => setManifestRetry((value) => value + 1),
    requestSearch,
    searchIndex: result ?? undefined,
    searchError: result === null,
    retrySearch: () => {
      requestSearch();
      setIndexes((prev) => ({ ...prev, [language]: undefined }));
    },
  };
}
