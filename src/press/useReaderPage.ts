import { useCallback, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { fragment, primaryClick, readingRowShift } from "../lib/reader-location";
import { useSectionPosition } from "./useSectionPosition";

interface Background {
  document: number;
  href: string;
  resumeAutoScroll?: boolean;
  opener?: { href: string; top: number; section: string };
}
type Route = { location: URL; overlay?: URL; background?: Background };

// Keep the page that opened the sheet mounted. The address in the browser
// is still the real, independently readable permalink. A new tab, refresh
// or copied link has no live background document to reuse.
function route(url: URL): Route {
  const background = window.history.state?.readingBackground as Background | undefined;
  if (background?.document === performance.timeOrigin && typeof background.href === "string") {
    const source = new URL(background.href, url);
    if (url.hash && source.origin === url.origin && source.pathname === url.pathname) {
      return { location: source, overlay: url, background };
    }
  }
  return { location: url };
}

export function useReaderPage() {
  const positionSection = useSectionPosition();
  const [page, setPage] = useState(() => route(new URL(window.location.href)));
  const setLocation = useCallback((url: URL) => {
    const next = route(url);
    // popstate and hashchange may describe the same traversal. Conversely,
    // identical addresses can belong to a sheet and a standalone page.
    setPage((current) =>
      current.location.href === next.location.href && current.overlay?.href === next.overlay?.href ? current : next
    );
  }, []);
  const syncLocation = useCallback(() => setLocation(new URL(window.location.href)), [setLocation]);

  const prior = useRef<Background | undefined>(undefined);
  useLayoutEffect(() => {
    const exited = prior.current;
    prior.current = page.background;
    if (page.overlay || exited?.href !== page.location.href || !exited.opener) return;
    if (exited.resumeAutoScroll) window.history.scrollRestoration = "auto";
    const { opener } = exited;
    // A detour through Topics can destroy the first native dialog's
    // remembered opener. Restore the actual result, even after paging.
    const origin = document.getElementById(opener.section);
    if (!origin || origin.closest("[hidden]")) return;
    const link = Array.from(origin.querySelectorAll("a")).find((item) => item.href === opener.href);
    if (!link) return;
    let restored = false;
    return positionSection(opener.section, () => {
      if (!link.isConnected || document.querySelector("dialog[open]")) return;
      if (!restored) {
        link.focus({ preventScroll: true });
        restored = true;
      }
      // A native traversal may align #archive after the sheet is removed.
      // Keep the row in place, including while artwork above it settles.
      const shift = readingRowShift(link, opener.top);
      if (Math.abs(shift) > 1) window.scrollBy({ top: shift, behavior: "instant" });
    });
  }, [page, positionSection]);

  function present(url: URL, opener?: Background["opener"]) {
    const history = window.history;
    const readerOrigin = history.state?.readerOrigin;
    const readingBackground: Background = { document: performance.timeOrigin, href: page.location.href, opener };
    // Scroll restoration belongs to each history entry. Firefox can replay
    // the portrait Y offset *after* our row has been realigned in landscape.
    // Only the originating entry has a row bookmark. Keep native scrolling
    // on the new entry, and give it back to the origin on return.
    if (opener && history.scrollRestoration === "auto") {
      readingBackground.resumeAutoScroll = true;
      history.scrollRestoration = "manual";
    }
    history.pushState({ readingBackground, readerOrigin }, "", url);
    if (readingBackground.resumeAutoScroll) history.scrollRestoration = "auto";
    setLocation(url);
  }

  function openStory(event: MouseEvent<HTMLAnchorElement>) {
    if (!primaryClick(event)) return;
    const link = event.currentTarget;
    const url = new URL(link.href);
    if (!url.hash || url.origin !== window.location.origin || url.pathname !== window.location.pathname) return;
    event.preventDefault();
    if (fragment(page.overlay ?? page.location) === "edition-directory") {
      window.history.replaceState({ ...window.history.state, directoryItem: fragment(url) }, "");
    }
    // The directory, topic timeline and weekly citations have their own bookmarks.
    const section = link.closest(".r-story, .r-lead-grid, .r-showcase, #archive")?.id;
    present(url, section ? { href: url.href, top: link.getBoundingClientRect().top, section } : undefined);
  }

  function moveStory(id: string) {
    const state = { ...window.history.state };
    delete state.readerPosition;
    window.history.replaceState(state, "", "#" + encodeURIComponent(id));
    syncLocation();
  }

  function openDirectory() {
    present(new URL("#edition-directory", page.location));
  }

  return { ...page, positionSection, setLocation, syncLocation, openStory, moveStory, openDirectory };
}
