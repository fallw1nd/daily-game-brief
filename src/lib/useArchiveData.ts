import { useCallback, useEffect, useRef, useState } from "react";
import { loadBriefManifest, loadSearchIndex } from "../data/briefLoader";
import { loadEnglishSearchIndex } from "../data/englishLoader";
import type { BriefManifest, BriefSearchIndex } from "../types";

interface Options {
  english: boolean;
  editionId?: string;
  injected?: boolean;
  initialManifest?: BriefManifest | null;
  initialSearchIndex?: BriefSearchIndex | null;
  searchOnOpen?: boolean;
}

// The catalogue and the much larger search index are optional. A failure or
// retry of one must leave the edition, the other index and the viewport intact.
export function useArchiveData({
  english,
  editionId,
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
  const [searchRetry, setSearchRetry] = useState(0);
  const [searchRequested, setSearchRequested] = useState(searchOnOpen);
  const [result, setResult] = useState<{ english: boolean; index?: BriefSearchIndex }>();
  const requestSearch = useCallback(() => setSearchRequested(true), []);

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

  useEffect(() => {
    const target = archiveRef.current;
    if (!target || !editionId || searchRequested || initialSearchIndex) return;
    if (typeof IntersectionObserver === "undefined") {
      requestSearch();
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          requestSearch();
          observer.disconnect();
        }
      },
      { rootMargin: "200px" }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [editionId, initialSearchIndex, requestSearch, searchRequested]);

  useEffect(() => {
    if (initialSearchIndex || !searchRequested) return;
    const controller = new AbortController();
    setResult(undefined);
    const load = english ? loadEnglishSearchIndex : loadSearchIndex;
    void load(controller.signal)
      .then((index) => {
        if (!controller.signal.aborted) setResult({ english, index });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ english });
      });
    return () => controller.abort();
  }, [english, initialSearchIndex, searchRetry, searchRequested]);

  return {
    archiveRef,
    manifest,
    manifestState,
    retryManifest: () => setManifestRetry((value) => value + 1),
    requestSearch,
    searchIndex: initialSearchIndex ?? (result?.english === english ? result.index : undefined),
    searchError: result?.english === english && !result.index,
    retrySearch: () => setSearchRetry((value) => value + 1),
  };
}
