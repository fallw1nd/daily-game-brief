import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { ArrowLeft } from "@phosphor-icons/react";
import { outlookDate, outlookHash } from "../outlook/location";
import { catchupExitHref } from "../lib/catchup-location";
import { fragment, primaryClick } from "../lib/reader-location";

const tabs = [
  ["content", "内容", "News"],
  ["upcoming", "日历", "Calendar"],
  ["outlook", "风向", "Outlook"],
  ["archive", "往期", "Archive"],
] as const;

interface Props {
  english: boolean;
  catchupOpen: boolean;
  search: string;
  week?: string;
  origin?: { href: string; story?: boolean };
  editionId: string;
  archiveOffset: RefObject<number | null>;
  onExit: (id: string) => void;
  positionSection: (id: string) => void;
}

// Keep scroll state local to the four links. Reading a new section should not
// rerender the edition, reset the weekly reader or recalculate search results.
export function SectionNav({
  english,
  catchupOpen,
  search,
  editionId,
  week,
  origin,
  archiveOffset,
  onExit,
  positionSection,
}: Props) {
  const ref = useRef<HTMLElement>(null);
  const pendingAnchor = useRef<string | null>(null);
  const [active, setActive] = useState("content");

  useEffect(() => {
    const header = ref.current?.closest("header");
    const page = header?.parentElement;
    if (!page || !header) return;
    const progress = header.querySelector<HTMLElement>(".r-reading-progress");
    const calendar = document.getElementById("upcoming");
    const outlook = document.getElementById("outlook");
    const archive = document.getElementById("archive");
    let frame = 0;
    let lastRatio = -1;

    const measure = () => {
      frame = 0;
      const remaining = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = remaining > 0 ? Math.min(1, Math.max(0, window.scrollY / remaining)) : 0;
      if (!catchupOpen) {
        // A non-sticky header has already left the screen in landscape.
        const inset = Math.max(0, header.getBoundingClientRect().bottom);
        const threshold = Math.min(window.innerHeight * 0.45, inset + 34);
        const top = archive?.getBoundingClientRect().top ?? Infinity;
        const weekly = outlook?.getBoundingClientRect().top ?? Infinity;
        const releases = calendar?.getBoundingClientRect().top ?? Infinity;
        const end = remaining > 0 && window.scrollY >= remaining - 1;
        // A short filtered archive can leave two headings at the very same
        // scroll position. Honour the chosen heading if it cannot move any
        // higher. A weekly Back traversal may also restore a shorter page.
        const clamped = (y: number, section: Element | null) =>
          y >= inset && y < window.innerHeight &&
          (end || (document.activeElement === section && y - (remaining - window.scrollY) >= inset));
        const { hash } = window.location;
        archiveOffset.current = top <= threshold ? top : null;
        if (outlookDate(hash) !== null && clamped(weekly, outlook)) {
          setActive("outlook");
        } else if (hash === "#upcoming" && clamped(releases, calendar)) {
          setActive("upcoming");
        } else if (top <= threshold || (end && top < window.innerHeight)) {
          setActive("archive");
        } else if (weekly <= threshold) {
          setActive("outlook");
        } else if (releases <= threshold) {
          setActive("upcoming");
        } else {
          setActive("content");
        }
      }
      // Write after geometry reads, on the progress element only. Inheriting
      // this custom property from the page invalidated every article on scroll.
      if (lastRatio !== ratio) {
        progress?.style.setProperty("--r-progress", String(ratio));
        lastRatio = ratio;
      }
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("hashchange", schedule);
    page.addEventListener("focusin", schedule);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    for (const item of [page, header, calendar, outlook, archive]) {
      if (item) observer?.observe(item);
    }
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("hashchange", schedule);
      page.removeEventListener("focusin", schedule);
      cancelAnimationFrame(frame);
      observer?.disconnect();
      archiveOffset.current = null;
    };
  }, [editionId, catchupOpen, archiveOffset]);

  useEffect(() => {
    if (catchupOpen) return;
    const restore = (event: PopStateEvent) => {
      // Native history restores the scroll position but can leave keyboard
      // focus on the section just exited. Respect form and dialog restoration.
      const { hash } = window.location;
      const id = outlookDate(hash) !== null ? "outlook" : fragment(window.location);
      if (
        event.state?.readingSearch ||
        event.state?.catchupPosition ||
        event.state?.outlookCitation ||
        !tabs.some(([key]) => key === id)
      )
        return;
      const previous = document.activeElement;
      const target = document.getElementById(id);
      if (!target || target.closest("[hidden]") || document.querySelector("dialog[open]")) return;
      if (previous === document.body || tabs.some(([key]) => previous?.id === key && key !== id)) {
        target.focus({ preventScroll: true });
      }
    };
    // Firefox can run the next animation frame before committing a native
    // anchor click. Scrolling during that frame overwrites the location we
    // want Back to restore. Align only once the URL has actually changed.
    const landed = () => {
      const id = pendingAnchor.current;
      pendingAnchor.current = null;
      if (!id || window.location.hash !== "#" + id) return;
      const target = outlookDate(window.location.hash) !== null ? "outlook" : id;
      if (target !== id) document.getElementById(target)?.focus({ preventScroll: true });
      positionSection(target);
    };
    window.addEventListener("popstate", restore);
    window.addEventListener("hashchange", landed);
    return () => {
      pendingAnchor.current = null;
      window.removeEventListener("popstate", restore);
      window.removeEventListener("hashchange", landed);
    };
  }, [catchupOpen, positionSection]);

  // A translated neighbour or a loaded font can move a link without changing
  // its own size. Keep one rule under the text through every layout.
  useLayoutEffect(() => {
    const nav = ref.current;
    const link = nav?.querySelector<HTMLElement>("a[aria-current]");
    if (!link || !nav) return;
    const update = () => {
      const outer = nav.getBoundingClientRect();
      const rect = link.getBoundingClientRect();
      nav.style.setProperty("--tab-left", rect.left - outer.left + "px");
      nav.style.setProperty("--tab-width", String(rect.width));
      nav.style.setProperty("--tab-top", rect.bottom - outer.top - 4 + "px");
    };
    update();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(nav);
    nav.querySelectorAll("a").forEach((item) => observer?.observe(item));
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("resize", update);
      observer?.disconnect();
    };
  }, [active, english, catchupOpen]);

  return (
    <nav ref={ref} aria-label={english ? "Main navigation" : "主导航"} data-topics={catchupOpen || undefined}>
      {tabs.map(([id, zh, en]) => {
        const target = id === "outlook" ? outlookHash(week).slice(1) : id;
        const back = catchupOpen && id === "content";
        const href = back && origin ? origin.href : catchupOpen ? catchupExitHref(search, target) : "#" + target;
        return (
          <a
            key={id}
            href={href}
            className={back ? "cu-back" : undefined}
            onClick={(event) => {
              if (!primaryClick(event)) return;
              if (catchupOpen) {
                event.preventDefault();
                onExit(back ? "return" : target);
                return;
              }
              if (window.location.hash !== "#" + target) {
                pendingAnchor.current = target;
              } else {
                document.getElementById(id)?.focus({ preventScroll: true });
                positionSection(id);
              }
            }}
            aria-current={!catchupOpen && active === id ? "location" : undefined}
          >
            {back ? (
              <>
                <ArrowLeft />
                <span className="r-back-long">
                  {origin?.story ? (english ? "Back to story" : "返回报道") : english ? "Back to daily brief" : "回到日报"}
                </span>
                <span className="r-back-short">{origin?.story ? (english ? "Story" : "报道") : english ? "Daily" : "日报"}</span>
              </>
            ) : english ? (
              en
            ) : (
              zh
            )}
          </a>
        );
      })}
    </nav>
  );
}
