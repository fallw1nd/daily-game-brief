import { calendarCards } from "./lib/calendar-cards";
import { useCalendarFocus } from "./lib/calendar-focus";
import { editionsNewestFirst } from "./lib/edition-order";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, CaretDown } from "@phosphor-icons/react";
import {
  loadArchivedEdition,
  loadBriefManifest,
  loadEnglishLocaleIndex,
  loadEnglishOverlay,
  loadLatestEdition,
  loadSearchIndex,
} from "./data/briefLoader";
import { loadEnglishSearchIndex } from "./data/englishLoader";
import { ReadingArchive } from "./components/ReadingArchive";
import { projectEnglishEdition } from "./lib/english-render";
import { validateEnglishOverlayForRender } from "./lib/locale";
import { loadReadingCalendar, type ReadingCalendar } from "./lib/reading-calendar";
import { readingHref, readingLanguageHref, readingLead, readingWindow } from "./lib/reading";
import type { BriefEdition, BriefEntry, BriefManifest, BriefSearchIndex, EnglishLocaleIndex } from "./types";
import "./reading.css";
import { catchupExitHref, catchupLanguageHref } from "./lib/catchup-location";
import { Catchup } from "./components/Catchup";
import { EditionLoading } from "./components/EditionLoading";
import { ReadingFrame } from "./components/ReadingFrame";
import { Headline, Lead, Story, StoryReader, sectionNames, type ReadStory } from "./press/News";
import { ReleaseIndex, Releases } from "./press/Releases";
import { OutlookSection } from "./press/OutlookSection";
import { outlookDate } from "./outlook";
import { useSectionPosition } from "./press/useSectionPosition";

const label = (pair: [string, string], english: boolean) => pair[english ? 1 : 0];
function fragment(url: URL) {
  try {
    return decodeURIComponent(url.hash.slice(1));
  } catch {
    return "";
  }
}

export interface ReadingProps {
  english?: boolean;
  initialEdition?: BriefEdition;
  initialManifest?: BriefManifest;
  initialSearchIndex?: BriefSearchIndex;
}

export default function ReadingApp({ english = false, initialEdition, initialManifest, initialSearchIndex }: ReadingProps) {
  const [location, setLocation] = useState(() => new URL(window.location.href));
  const syncLocation = () => setLocation(new URL(window.location.href));
  const catchupOpen = location.searchParams.get("catchup") === "1";
  const requestedId = location.searchParams.get("edition");
  const [loadedEdition, setLoadedEdition] = useState<{ value: BriefEdition; requestedId: string | null; english: boolean }>();
  // A changed URL/language must never render the preceding request's content.
  const edition =
    initialEdition ??
    (loadedEdition?.requestedId === requestedId && loadedEdition.english === english ? loadedEdition.value : undefined);
  const [manifest, setManifest] = useState(initialManifest);
  const [manifestState, setManifestState] = useState<"loading" | "ready" | "error">(
    initialManifest ? "ready" : initialEdition ? "error" : "loading"
  );
  const [manifestRetry, setManifestRetry] = useState(0);
  const [searchIndex, setSearchIndex] = useState(initialSearchIndex);
  const [englishCatalogue, setEnglishCatalogue] = useState<{ canonicalId: string; index: EnglishLocaleIndex }>();
  const englishIndex = englishCatalogue?.index;
  const [calendar, setCalendar] = useState<ReadingCalendar>();
  const [calendarState, setCalendarState] = useState<"loading" | "ready" | "error">("loading");
  const [calendarRetry, setCalendarRetry] = useState(0);
  const upcoming = edition?.upcoming.length ? edition.upcoming : (calendar?.items ?? []);
  // On the unpinned home page the edition came from latest.json. The focus
  // resolver still checks its full calendar snapshot before selecting rows.
  const homeId = !initialEdition && !requestedId && !english ? edition?.id : undefined;
  const calendarFocus = useCalendarFocus(upcoming, edition?.id, manifest?.latest ?? homeId);
  const calendarGroups = calendarCards(calendarFocus.items);
  const [loadError, setLoadError] = useState("");
  const [searchError, setSearchError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [searchRetry, setSearchRetry] = useState(0);
  const [searchRequested, setSearchRequested] = useState(() => Boolean(location.searchParams.get("q") || catchupOpen));
  const archiveRef = useRef<HTMLElement>(null);
  const archiveOffset = useRef<number | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const [activeArea, setActiveArea] = useState("content");
  const searchPending = useRef(false);
  const positionSection = useSectionPosition();
  const pendingCatchupNavigation = useRef<{ open: boolean; anchor: string } | null>(null);
  const t = (zh: string, en: string) => (english ? en : zh);

  const toggleCatchup = (open: boolean, anchor = "top") => {
    if (open) setSearchRequested(true);
    const url = new URL(window.location.href);
    if (open) url.searchParams.set("catchup", "1");
    else url.searchParams.delete("catchup");
    url.hash = open ? "catchup" : anchor;
    pendingCatchupNavigation.current = { open, anchor };
    window.history.pushState({ ...window.history.state, catchupPosition: null, readingSearch: null }, "", url);
    setLocation(url);
    if (open || anchor === "top") window.scrollTo({ top: 0 });
  };
  useEffect(() => {
    const navigation = pendingCatchupNavigation.current;
    if (!navigation || navigation.open !== catchupOpen) return;
    pendingCatchupNavigation.current = null;
    // Move only after React reveals the destination, never on initial load or Back.
    if (navigation.open) document.getElementById("cu-title")?.focus({ preventScroll: true });
    else if (navigation.anchor === "top") {
      const entry = pageRef.current?.querySelector<HTMLButtonElement>(".cu-entry button");
      (entry && getComputedStyle(entry.parentElement!).display !== "none"
        ? entry
        : pageRef.current?.querySelector<HTMLButtonElement>(".r-menu-open")
      )?.focus({ preventScroll: true });
    } else {
      const target = document.getElementById(navigation.anchor);
      if (!searchPending.current) target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "start" });
    }
  }, [catchupOpen]);
  useLayoutEffect(() => {
    if (catchupOpen || !searchPending.current) return;
    searchPending.current = false;
    const archive = archiveRef.current;
    archive?.querySelector("input")?.focus({ preventScroll: true });
    archive?.scrollIntoView({ block: "start", behavior: "instant" });
    positionSection("archive");
  }, [location, catchupOpen, positionSection]);

  function openSearch() {
    setSearchRequested(true);
    searchPending.current = true;
    if (catchupOpen) {
      toggleCatchup(false, "archive");
      return;
    }
    if (window.location.hash !== "#archive") window.history.pushState(null, "", "#archive");
    syncLocation();
  }
  useEffect(() => {
    const restore = () => {
      pendingCatchupNavigation.current = null;
      const url = new URL(window.location.href);
      setLocation(url);
      if (url.searchParams.get("catchup") || url.searchParams.get("q")) setSearchRequested(true);
    };
    window.addEventListener("popstate", restore);
    window.addEventListener("hashchange", restore);
    return () => {
      window.removeEventListener("popstate", restore);
      window.removeEventListener("hashchange", restore);
    };
  }, []);
  useEffect(() => {
    if (!edition || searchRequested || initialSearchIndex) return;
    if (typeof IntersectionObserver === "undefined") {
      setSearchRequested(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setSearchRequested(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" }
    );
    if (archiveRef.current) observer.observe(archiveRef.current);
    return () => observer.disconnect();
  }, [edition, searchRequested, initialSearchIndex]);
  useEffect(() => {
    if (!edition || !pageRef.current) return;
    const page = pageRef.current;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const remaining = document.documentElement.scrollHeight - window.innerHeight;
      page.style.setProperty("--r-progress", String(remaining > 0 ? Math.min(1, Math.max(0, window.scrollY / remaining)) : 0));
      const archiveTop = archiveRef.current?.getBoundingClientRect().top ?? Infinity;
      const calendarTop = document.getElementById("upcoming")?.getBoundingClientRect().top ?? Infinity;
      const outlookTop = document.getElementById("outlook")?.getBoundingClientRect().top ?? Infinity;
      const threshold = Math.min(210, (page.querySelector(".r-header")?.getBoundingClientRect().bottom ?? 100) + 34);
      archiveOffset.current = archiveTop <= threshold ? archiveTop : null;
      setActiveArea(
        archiveTop <= threshold
          ? "archive"
          : outlookTop <= threshold
            ? "outlook"
            : calendarTop <= threshold
              ? "upcoming"
              : "content"
      );
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null;
    resizeObserver?.observe(page);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      archiveOffset.current = null;
    };
  }, [edition?.id, catchupOpen]);

  // Move one rule between the actual labels. Their widths change with
  // language, user text size and the compact navigation layout.
  useLayoutEffect(() => {
    const link = pageRef.current?.querySelector<HTMLElement>(".r-header nav a[aria-current]");
    const nav = link?.parentElement;
    if (!link || !nav) return;
    const update = () => {
      nav.style.setProperty("--tab-left", link.offsetLeft + "px");
      nav.style.setProperty("--tab-width", String(link.offsetWidth));
      nav.style.setProperty("--tab-top", link.offsetTop + link.offsetHeight - 4 + "px");
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(nav);
    observer.observe(link);
    return () => observer.disconnect();
  }, [activeArea, edition?.id, english, catchupOpen]);

  // A late manifest can replace the full calendar with a shorter selection and insert the pager.
  // Keep the archive in place only while the reader is actually there.
  useLayoutEffect(() => {
    const archive = archiveRef.current;
    if (!archive || archiveOffset.current === null || window.location.hash !== "#archive" || archive.closest("[hidden]")) return;
    const shift = archive.getBoundingClientRect().top - archiveOffset.current;
    if (Math.abs(shift) > 1) window.scrollBy({ top: shift, behavior: "instant" });
  }, [manifestState, calendarState]);

  useEffect(() => {
    if (initialEdition || initialManifest) return;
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
  }, [initialEdition, initialManifest, manifestRetry]);

  useEffect(() => {
    if (initialEdition) return;
    const controller = new AbortController();
    setLoadError("");
    setLoadedEdition(undefined);
    setEnglishCatalogue(undefined);
    void (async () => {
      try {
        const locales = english ? await loadEnglishLocaleIndex(controller.signal) : undefined;
        if (controller.signal.aborted) return;
        // Only an unpinned English home link follows the latest readable translation.
        const targetId = requestedId ?? locales?.latestAvailableEditionId ?? null;
        const availability = locales?.editions.find((item) => item.editionId === targetId);
        if (locales && requestedId === null && availability?.status !== "available") {
          throw new Error("No English edition is currently available.");
        }
        let canonical: BriefEdition;
        if (targetId !== null) canonical = await loadArchivedEdition(targetId, controller.signal);
        else {
          const latest = await loadLatestEdition(controller.signal);
          if (latest.source === "fallback") throw new Error(t("暂时无法读取最新一期。", "The latest edition could not be loaded."));
          canonical = latest.edition;
        }
        if (locales) {
          if (controller.signal.aborted) return;
          // The locale index can lag behind latest.json. Keep the edition actually requested.
          setEnglishCatalogue({ canonicalId: canonical.id, index: locales });
          if (availability?.status !== "available") throw new Error(`The ${canonical.date} edition is unavailable in English.`);
          const overlay = await loadEnglishOverlay(canonical.id, controller.signal);
          const validation = await validateEnglishOverlayForRender(canonical, overlay);
          if (validation.status !== "available") throw new Error(validation.message);
          const projected = projectEnglishEdition(canonical, overlay);
          if (!projected) throw new Error("The English edition could not be displayed safely.");
          canonical = projected;
        }
        if (!controller.signal.aborted) setLoadedEdition({ value: canonical, requestedId, english });
      } catch (error) {
        if (!controller.signal.aborted)
          setLoadError(error instanceof Error ? error.message : t("简报暂时无法读取。", "The edition could not be loaded."));
      }
    })();
    return () => controller.abort();
  }, [english, initialEdition, requestedId, retry]);

  useEffect(() => {
    setCalendar(undefined);
    if (!edition) return;
    if (edition.upcoming.length) {
      setCalendarState("ready");
      return;
    }
    if (!manifest) {
      setCalendarState(manifestState === "error" ? "error" : "loading");
      return;
    }
    const controller = new AbortController();
    setCalendarState("loading");
    void loadReadingCalendar(edition, manifest, english, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) {
          setCalendar(value);
          setCalendarState("ready");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setCalendarState("error");
      });
    return () => controller.abort();
  }, [edition, manifest, manifestState, english, calendarRetry]);

  useEffect(() => {
    if (initialSearchIndex || !searchRequested) return;
    const controller = new AbortController();
    setSearchError(false);
    setSearchIndex(undefined);
    const load = english ? loadEnglishSearchIndex : loadSearchIndex;
    void load(controller.signal)
      .then((index) => {
        if (!controller.signal.aborted) setSearchIndex(index);
      })
      .catch(() => {
        if (!controller.signal.aborted) setSearchError(true);
      });
    return () => controller.abort();
  }, [english, initialSearchIndex, searchRetry, searchRequested]);

  useEffect(() => {
    if (!edition) return;
    document.title = `${edition.archiveTitle || t("游戏日报", "Daily Game Brief")} · ${t("游戏圈动态", "Daily Game Brief")}`;
    const url = new URL(window.location.href);
    const id = outlookDate(url.hash) !== null ? "outlook" : fragment(url);
    if (
      !id ||
      (id === "catchup" && window.history.state?.catchupPosition) ||
      (id === "archive" && window.history.state?.readingSearch)
    )
      return;
    if (id === "archive" || id === "outlook" || id === "upcoming") {
      positionSection(id);
      return;
    }
    const frame = requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "instant" }));
    return () => cancelAnimationFrame(frame);
  }, [edition, english, positionSection]);

  const lead = edition ? readingLead(edition) : undefined;
  const others = edition?.entries.filter((entry) => entry !== lead) ?? [];
  const sections = [...new Set(others.map((entry) => entry.section))]
    .map((key) => ({
      key,
      entries: others.filter(
        (entry) =>
          entry.section === key &&
          !(entry.showcaseBrief && edition?.showcases?.some((showcase) => showcase.entryIds.includes(entry.id)))
      ),
    }))
    .filter((section) => section.entries.length);
  const stories = [
    ...(lead ? [lead] : []),
    ...sections.flatMap((section) => section.entries),
    ...others.filter((entry) => entry.showcaseBrief && edition?.showcases?.some((s) => s.entryIds.includes(entry.id))),
  ];
  const currentStory = catchupOpen ? -1 : stories.findIndex((entry) => entry.id === fragment(location));

  const openStory: ReadStory = (event, id) => {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    window.history.pushState({ readingStory: true }, "", "#" + encodeURIComponent(id));
    syncLocation();
  };
  function moveStory(id: string) {
    window.history.replaceState(window.history.state, "", "#" + encodeURIComponent(id));
    syncLocation();
  }
  function closeStory() {
    if (window.history.state?.readingStory) {
      window.history.back();
      return;
    }
    // A shared deep link has no preceding reader entry. Close it in place.
    const url = new URL(window.location.href);
    url.hash = "";
    window.history.replaceState(window.history.state, "", url);
    setLocation(url);
    const target = document.getElementById(stories[currentStory]?.id)?.querySelector("h1 a, h3 a") as HTMLAnchorElement | null;
    requestAnimationFrame(() => {
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "center", behavior: "instant" });
    });
  }
  const archives = useMemo(() => {
    const items = editionsNewestFirst(manifest?.editions ?? []);
    if (!english) return items;
    const titles = new Map(
      englishIndex?.editions.flatMap((item) => (item.status === "available" ? [[item.editionId, item.archiveTitle] as const] : []))
    );
    return items.filter((item) => titles.has(item.id)).map((item) => ({ ...item, archiveTitle: titles.get(item.id) }));
  }, [english, englishIndex, manifest]);
  const position = archives.findIndex((item) => item.id === edition?.id);
  const previous = position >= 0 ? archives[position + 1] : undefined;
  const next = position > 0 ? archives[position - 1] : undefined;
  const newerChinese =
    english && position === 0 && edition?.id !== manifest?.latest
      ? manifest?.editions.find((item) => item.id === manifest.latest)
      : undefined;
  const currentId = edition?.id || requestedId || englishCatalogue?.canonicalId;
  const switchHref = catchupOpen
    ? catchupLanguageHref(location.search, !english)
    : readingLanguageHref(location, currentId, !english);
  const alternative = englishIndex?.editions.find(
    (item) => item.editionId === englishIndex.latestAvailableEditionId && item.editionId !== currentId
  );
  const fallbackLocation = new URL(location);
  // A story in the requested issue does not necessarily exist in a different issue.
  if (outlookDate(location.hash) === null && !["#archive", "#upcoming", "#catchup", "#content"].includes(location.hash))
    fallbackLocation.hash = "";

  return (
    <ReadingFrame
      english={english}
      pageRef={pageRef}
      switchHref={switchHref}
      edition={edition}
      onTopics={edition ? () => toggleCatchup(true) : undefined}
      onSearch={edition ? openSearch : undefined}
      skipHref={!edition ? "#top" : catchupOpen ? "#catchup" : "#content"}
      skipLabel={
        !edition
          ? t("跳到简报状态", "Skip to edition status")
          : catchupOpen
            ? t("跳到主题追踪", "Skip to topics")
            : t("跳到新闻正文", "Skip to news")
      }
      navigation={
        edition && (
          <nav aria-label={t("主导航", "Main navigation")}>
            {[
              ["content", t("内容", "News")],
              ["upcoming", t("日历", "Calendar")],
              ["outlook", t("风向", "Outlook")],
              ["archive", t("往期", "Archive")],
            ].map(([id, name]) => (
              <a
                key={id}
                href={catchupOpen ? catchupExitHref(location.search, id) : `#${id}`}
                onClick={(event) => {
                  if (
                    event.defaultPrevented ||
                    event.button !== 0 ||
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey
                  )
                    return;
                  if (!catchupOpen) {
                    positionSection(id);
                    return;
                  }
                  event.preventDefault();
                  toggleCatchup(false, id);
                }}
                aria-current={!catchupOpen && activeArea === id ? "location" : undefined}
              >
                {name}
              </a>
            ))}
          </nav>
        )
      }
    >
      {!edition ? (
        <main className="r-loading r-container" id="top" tabIndex={-1} aria-live="polite">
          {loadError ? (
            <div className="r-recovery">
              <h1>{t("暂时无法打开这份简报", "This edition is unavailable")}</h1>
              <p>{loadError}</p>
              <div className="r-recovery-actions">
                <button className="r-button" onClick={() => setRetry((value) => value + 1)}>
                  {t("重试", "Try again")}
                </button>
                <a href={english ? switchHref : readingHref(archives[0]?.id)}>
                  {t(archives.length ? "查看最近归档" : "返回最新一期", "Read in Chinese")}
                  <ArrowRight />
                </a>
              </div>
              {english && alternative?.status === "available" && (
                <a className="r-english-alternative" href={readingLanguageHref(fallbackLocation, alternative.editionId, true)}>
                  <span>
                    Latest available English edition · <time>{alternative.editionId.slice(0, 10)}</time>
                  </span>
                  <strong>{alternative.archiveTitle}</strong>
                  <ArrowRight />
                </a>
              )}
            </div>
          ) : (
            <EditionLoading english={english} />
          )}
        </main>
      ) : (
        <main className="r-container" id="top">
          {catchupOpen && (
            <Catchup
              index={searchIndex}
              english={english}
              error={searchError}
              onRetry={() => setSearchRetry((value) => value + 1)}
              onClose={() => toggleCatchup(false)}
              onLocationChange={syncLocation}
            />
          )}
          <div hidden={catchupOpen}>
            <section className="r-lead" id="content" tabIndex={-1} aria-labelledby="r-edition-title">
              {lead ? (
                <Lead entry={lead} edition={edition} english={english} open={openStory} />
              ) : (
                <>
                  <h1 id="r-edition-title">{edition.archiveTitle || t("游戏日报", "Daily Game Brief")}</h1>
                  <p>{t("本期暂无新闻条目。", "There are no stories in this edition.")}</p>
                </>
              )}
            </section>
            {sections.length > 0 && (
              <div className="r-news-layout">
                <div className="r-news-flow">
                  {sections.map(({ key, entries }) => (
                    <section
                      className="r-department"
                      id={key === "focus" ? "focus-news" : key === "upcoming" ? "release-news" : key}
                      tabIndex={-1}
                      aria-label={label(sectionNames[key], english)}
                      key={key}
                    >
                      <h2 className="r-sr-only">{label(sectionNames[key], english)}</h2>
                      {entries.map((entry) => (
                        <Story key={entry.id} entry={entry} editionId={edition.id} english={english} open={openStory} />
                      ))}
                    </section>
                  ))}
                </div>
                <ReleaseIndex groups={calendarGroups} english={english} />
              </div>
            )}
            {edition.showcases?.map((showcase) => (
              <section
                className="r-department r-showcase"
                id={showcase.id}
                tabIndex={-1}
                key={showcase.id}
                aria-labelledby={`heading-${showcase.id}`}
              >
                <header>
                  <h2 id={`heading-${showcase.id}`}>{english ? showcase.titleEn : showcase.title}</h2>
                  <span>{showcase.covered}</span>
                </header>
                <p className="r-department-note">
                  {showcase.status === "complete"
                    ? t(
                        "本场实质公告已全部收录；重复展示已合并。",
                        "All substantive announcements covered; repeated presentations merged."
                      )
                    : t(
                        "本场内容尚在补齐，地区版本与未核验公告仍在核对。",
                        "Coverage is still being completed, including regional broadcasts and unverified announcements."
                      )}
                </p>
                {showcase.entryIds
                  .map((id) => edition.entries.find((entry) => entry.id === id))
                  .filter((entry): entry is BriefEntry => Boolean(entry))
                  .map((entry) =>
                    entry.showcaseBrief &&
                    entry.id !== lead?.id &&
                    edition.showcases?.find((group) => group.entryIds.includes(entry.id))?.id === showcase.id ? (
                      <Story key={entry.id} entry={entry} editionId={edition.id} english={english} open={openStory} />
                    ) : (
                      <p className="r-showcase-link" key={entry.id}>
                        <a
                          href={"#" + encodeURIComponent(entry.id)}
                          aria-haspopup="dialog"
                          onClick={(event) => openStory(event, entry.id)}
                        >
                          {entry.headline}
                          <ArrowUpRight aria-hidden="true" />
                        </a>
                      </p>
                    )
                  )}
              </section>
            ))}

            <Releases
              edition={edition}
              groups={calendarGroups}
              calendar={calendar}
              focus={calendarFocus}
              state={calendarState}
              english={english}
              retry={
                !initialEdition || manifest
                  ? () => (manifest ? setCalendarRetry((value) => value + 1) : setManifestRetry((value) => value + 1))
                  : undefined
              }
            />
            <OutlookSection english={english} />
            {currentStory >= 0 && (
              <StoryReader
                index={currentStory}
                entries={stories}
                edition={edition}
                english={english}
                move={moveStory}
                close={closeStory}
              />
            )}

            {manifest && (
              <nav className="r-pager" aria-label={t("期次导航", "Edition navigation")}>
                {previous ? (
                  <a href={readingHref(previous.id, undefined, english)}>
                    <small>
                      {t("上一期", "Previous edition")} · {previous.date}
                    </small>
                    <span>
                      <ArrowLeft />
                      <Headline text={previous.archiveTitle || t("上期简报", "Previous edition")} period />
                    </span>
                  </a>
                ) : (
                  <span className="r-pager-boundary">{t("已是最早一期", "First edition")}</span>
                )}
                {next ? (
                  <a href={readingHref(next.id, undefined, english)}>
                    <small>
                      {t("下一期", "Next edition")} · {next.date}
                    </small>
                    <span>
                      <Headline text={next.archiveTitle || t("下期简报", "Next edition")} period />
                      <ArrowRight />
                    </span>
                  </a>
                ) : newerChinese ? (
                  <a href={readingHref(newerChinese.id)}>
                    <small>Latest available in English · {edition.date}</small>
                    <span>
                      Read the latest in Chinese · {newerChinese.date}
                      <ArrowRight />
                    </span>
                  </a>
                ) : (
                  <span className="r-pager-boundary">
                    {t("已是最新一期", "Latest edition")}
                    <small>
                      {t("下期计划：", "Next scheduled: ")}
                      {edition.nextEditionAt}
                    </small>
                  </span>
                )}
              </nav>
            )}

            <ReadingArchive
              ref={archiveRef}
              english={english}
              editionId={edition.id}
              editions={archives}
              manifestState={manifestState}
              retryManifest={initialEdition ? undefined : () => setManifestRetry((value) => value + 1)}
              searchIndex={searchIndex}
              searchError={searchError}
              requestSearch={() => setSearchRequested(true)}
              retrySearch={() => setSearchRetry((value) => value + 1)}
              search={location.search}
              onLocationChange={syncLocation}
            />

            <details className="r-edition-directory" id="edition-directory">
              <summary>
                {t(`本期 ${edition.entries.length} 条新闻 · 浏览目录`, `${edition.entries.length} stories · Browse contents`)}
                <CaretDown />
              </summary>
              {(sections.length > 0 || Boolean(edition.showcases?.length)) && (
                <nav className="r-section-nav" aria-label={t("本期栏目", "Edition sections")}>
                  {sections.map(({ key, entries }) => (
                    <a key={key} href={`#${key === "focus" ? "focus-news" : key === "upcoming" ? "release-news" : key}`}>
                      {label(sectionNames[key], english)}
                      <span>{entries.length}</span>
                    </a>
                  ))}
                  {edition.showcases?.map((showcase) => (
                    <a key={showcase.id} href={`#${showcase.id}`}>
                      {english ? showcase.titleEn : showcase.title}
                    </a>
                  ))}
                </nav>
              )}
              <nav aria-label={t("本期新闻目录", "Edition contents")}>
                <ol>
                  {edition.entries.map((entry) => (
                    <li key={entry.id}>
                      <a
                        href={"#" + encodeURIComponent(entry.id)}
                        aria-haspopup="dialog"
                        onClick={(event) => openStory(event, entry.id)}
                      >
                        {entry.headline}
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
            </details>
            <details className="r-edition-note" id="edition-note">
              <summary>
                {t("本期说明与检索记录", "Edition details & source report")}
                <CaretDown aria-hidden="true" />
              </summary>
              <div>
                <dl>
                  <div>
                    <dt>{t("信息窗口", "Evidence window")}</dt>
                    <dd>{readingWindow(edition)}</dd>
                  </div>
                  <div>
                    <dt>{t("计划发布", "Scheduled release")}</dt>
                    <dd>{edition.plannedAt}</dd>
                  </div>
                  <div>
                    <dt>{t("生成时间", "Generated")}</dt>
                    <dd>{edition.generatedAt}</dd>
                  </div>
                </dl>
                {edition.sourceReport && (
                  <>
                    <h3>{t("已检查来源", "Sources checked")}</h3>
                    <p>{edition.sourceReport.checked.join(" / ")}</p>
                    <h3>{t("访问受限", "Limited access")}</h3>
                    <p>{edition.sourceReport.limited.join(" / ") || t("无", "None")}</p>
                    <p>{edition.sourceReport.note}</p>
                  </>
                )}
              </div>
            </details>
          </div>
        </main>
      )}
      <footer className="r-footer r-container">
        <div>
          <strong>{t("游戏圈动态", "Daily Game Brief")}</strong>
          <p>{t("编辑与维护 · Fallw1nd-津秋", "Edited and maintained by Fallw1nd-津秋")}</p>
        </div>
        <div>
          <a href="https://space.bilibili.com/11108421" target="_blank" rel="noreferrer">
            B站
            <ArrowUpRight aria-hidden="true" />
          </a>
          <a href="https://xiaoheihe.cn/app/user/profile/16936553" target="_blank" rel="noreferrer">
            {t("小黑盒", "HeyBox")}
            <ArrowUpRight aria-hidden="true" />
          </a>
          <span>{t("公众号 · 芳墨集", "WeChat · 芳墨集")}</span>
          <a href="#top">
            {t("返回顶部", "Back to top")}
            <ArrowUp />
          </a>
        </div>
      </footer>
    </ReadingFrame>
  );
}
