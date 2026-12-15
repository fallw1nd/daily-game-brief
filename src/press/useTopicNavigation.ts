import { useLayoutEffect, useRef, type MouseEvent } from "react";
import { catchupEntryHref, catchupExitHref } from "../lib/catchup-location";
import { fragment, primaryClick, readingRowShift } from "../lib/reader-location";
import { outlookDate } from "../outlook/location";

interface Origin {
  document: number;
  depth: number;
  readerHref: string;
  href: string;
  story: boolean;
}

interface Position {
  y: number;
  article?: string;
  linkTop?: number;
  sheet?: number;
  storyId?: string;
  archive?: number;
}

function entry() {
  const link = document.querySelector<HTMLElement>(".cu-entry a");
  return link && getComputedStyle(link.parentElement!).display !== "none"
    ? link
    : document.querySelector<HTMLElement>(".r-menu-open");
}

function align(position: Position) {
  const link = position.article && document.getElementById(position.article)?.querySelector<HTMLElement>(".r-topic-link");
  if (link && position.linkTop !== undefined) {
    const shift = readingRowShift(link, position.linkTop);
    if (Math.abs(shift) > 1) window.scrollBy({ top: shift, behavior: "instant" });
    return;
  }
  const top = document.getElementById("archive")?.getBoundingClientRect().top;
  const y = position.archive !== undefined && top !== undefined ? window.scrollY + top - position.archive : position.y;
  window.scrollTo({ top: y, behavior: "instant" });
}

// Topic filters describe a different view. The reader's entry owns its
// position. The topic entry owns the list, draft and active filter state.
export function useTopicNavigation(
  location: URL,
  setLocation: (url: URL) => void,
  positionSection: (id: string, restore?: () => void) => void
) {
  const open = location.searchParams.get("catchup") === "1";
  const previous = useRef(open);
  const pending = useRef<string | (() => void) | undefined>(undefined);
  const departure = useRef<(() => void) | null>(null);
  const saved = window.history.state?.readerOrigin as Origin | undefined;
  const origin = open && saved?.document === performance.timeOrigin ? saved : undefined;
  const href = catchupEntryHref(location.search);
  const readerLocation = origin ? new URL(origin.readerHref) : location;

  function enter(event?: MouseEvent<HTMLAnchorElement>) {
    if (event && !primaryClick(event)) return;
    event?.preventDefault();
    const link = event?.currentTarget;
    const current = window.history.state;
    const sheet = link?.closest<HTMLElement>(".r-sheet-body");
    const archive = document.getElementById("archive")?.getBoundingClientRect().top;
    const readerPosition: Position = {
      article: link?.closest("article")?.id,
      linkTop: link?.getBoundingClientRect().top,
      y: window.scrollY,
      sheet: sheet?.scrollTop,
      storyId: sheet ? fragment(window.location) : undefined,
      archive: window.scrollY > 0 && archive !== undefined && archive < window.innerHeight / 2 ? archive : undefined,
    };
    const readerOrigin: Origin = {
      document: performance.timeOrigin,
      depth: 1,
      readerHref: location.href,
      href: window.location.href,
      story: Boolean(sheet),
    };
    window.history.replaceState({ ...current, readerPosition }, "");
    const url = new URL(link ? catchupEntryHref(location.search, new URL(link.href)) : href, location);
    pending.current = "catchup";
    window.history.pushState({ readerOrigin }, "", url);
    setLocation(url);
  }

  function leave(target: string, onVisible?: () => void) {
    departure.current?.();
    if (target === "return" && origin && origin.depth > 0 && origin.depth < window.history.length) {
      window.history.go(-origin.depth);
      return;
    }
    const id = target === "return" ? "content" : target;
    const url = new URL(catchupExitHref(readerLocation.search, id), location);
    pending.current = onVisible ?? target;
    const state = { ...window.history.state, catchupPosition: null, readingSearch: null };
    for (const key of ["readerOrigin", "readerPosition", "readingBackground", "outlookCitation"]) {
      delete state[key];
    }
    window.history.pushState(state, "", url);
    setLocation(url);
  }

  useLayoutEffect(() => {
    if (previous.current === open) return;
    previous.current = open;
    const target = pending.current;
    pending.current = undefined;
    if (typeof target === "function") return target();
    if (target === "catchup") {
      window.scrollTo({ top: 0 });
      document.getElementById("cu-title")?.focus({ preventScroll: true });
    } else if (target === "return") {
      window.scrollTo({ top: 0 });
      document.getElementById("content")?.focus({ preventScroll: true });
    } else if (target) {
      const id = outlookDate("#" + target) !== null ? "outlook" : target;
      const section = document.getElementById(id);
      section?.focus({ preventScroll: true });
      section?.scrollIntoView?.({ block: "start", behavior: "instant" });
      positionSection(id);
    } else if (!open && window.history.state?.readerPosition) {
      // Chromium may clamp the native restoration to the shorter, outgoing
      // list before React has restored the archive and its expanded rows.
      const position: Position = window.history.state.readerPosition;
      if (position.article) {
        document.getElementById(position.article)?.querySelector<HTMLElement>(".r-topic-link")?.focus({ preventScroll: true });
      } else if (position.sheet === undefined) entry()?.focus({ preventScroll: true });
      align(position);
      positionSection("top", () => align(position));
    }
  }, [open, positionSection]);

  return { origin, href, enter, leave, departure, readerLocation };
}
