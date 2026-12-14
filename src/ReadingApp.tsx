import { useCalendarFocus } from "./lib/calendar-focus";
import { editionsNewestFirst } from "./lib/edition-order";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, CaretDown } from "@phosphor-icons/react";
import { useArchiveData } from "./lib/useArchiveData";
import { readEdition, type EnglishCatalogue } from "./lib/reader-edition";
import { fragment, primaryClick, releaseAnchor } from "./lib/reader-location";
import { readingPlan } from "./press/readingPlan";
import { ReadingArchive } from "./components/ReadingArchive";
import { loadReadingCalendar, type ReadingCalendar } from "./lib/reading-calendar";
import { readingHref, readingLanguageHref, readingWindow } from "./lib/reading";
import type { BriefEdition, BriefManifest, BriefSearchIndex } from "./types";
import "./reading.css";
import { catchupLanguageHref } from "./lib/catchup-location";
import { Catchup } from "./components/Catchup";
import { EditionLoading } from "./components/EditionLoading";
import { ReadingFrame } from "./components/ReadingFrame";
import { listHeadline } from "./press/typography";
import { Headline, Lead, Story, StoryReader, sectionNames, type ReadStory } from "./press/News";
import { ReleaseIndex, Releases } from "./press/Releases";
import { OutlookSection } from "./press/OutlookSection";
import { outlookDate } from "./outlook";
import { SectionNav } from "./press/SectionNav";
import { useSectionPosition } from "./press/useSectionPosition";

const label = (pair: [string, string], english: boolean) => pair[english ? 1 : 0];

export interface ReadingProps {
  english?: boolean;
  initialEdition?: BriefEdition;
  initialManifest?: BriefManifest;
  initialSearchIndex?: BriefSearchIndex;
}

export default function ReadingApp({ english = false, initialEdition, initialManifest, initialSearchIndex }: ReadingProps) {
  const [{ location, readingStory }, setPage] = useState(() => ({
    location: new URL(window.location.href),
    readingStory: Boolean(window.history.state?.readingStory),
  }));
  const setLocation = useCallback((url: URL) => {
    const story = Boolean(window.history.state?.readingStory);
    // popstate and hashchange can describe the same traversal. A state-only
    // change at an identical address is still a distinct history entry.
    setPage((current) =>
      current.location.href === url.href && current.readingStory === story ? current : { location: url, readingStory: story }
    );
  }, []);
  const syncLocation = () => setLocation(new URL(window.location.href));
  const catchupOpen = location.searchParams.get("catchup") === "1";
  const pinnedId = location.searchParams.get("edition");
  const [loadedEdition, setLoadedEdition] = useState<{ value: BriefEdition; requestedId: string | null; english: boolean }>();
  // A story opened on the home page pins the address to today's issue for
  // sharing. Reuse only that live home response. A reload reads the archive.
  const requestedId = readingStory && loadedEdition?.requestedId === null && loadedEdition.value.id === pinnedId ? null : pinnedId;
  // A changed URL/language must never render the preceding request's content.
  const edition =
    initialEdition ??
    (loadedEdition?.requestedId === requestedId && loadedEdition.english === english ? loadedEdition.value : undefined);
  const { archiveRef, manifest, manifestState, retryManifest, searchIndex, requestSearch, searchError, retrySearch } =
    useArchiveData({
      english,
      editionId: edition?.id,
      injected: Boolean(initialEdition),
      initialManifest,
      initialSearchIndex,
      searchOnOpen: Boolean(location.searchParams.get("q")?.trim() || catchupOpen),
    });
  const [englishCatalogue, setEnglishCatalogue] = useState<EnglishCatalogue>();
  const englishIndex = englishCatalogue?.index;
  const [calendar, setCalendar] = useState<ReadingCalendar>();
  const [calendarState, setCalendarState] = useState<"loading" | "ready" | "error">("loading");
  const [calendarRetry, setCalendarRetry] = useState(0);
  const upcoming = edition?.upcoming.length ? edition.upcoming : (calendar?.items ?? []);
  // On the unpinned home page the edition came from latest.json. The focus
  // resolver still checks its full calendar snapshot before selecting rows.
  const homeId = !initialEdition && !requestedId && !english ? edition?.id : undefined;
  const calendarFocus = useCalendarFocus(upcoming, edition?.id, manifest?.latest ?? homeId);
  const calendarGroups = calendarFocus.cards;
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);
  const archiveOffset = useRef<number | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const searchPending = useRef(false);
  const positionSection = useSectionPosition();
  const pendingCatchupNavigation = useRef<{ open: boolean; anchor: string } | null>(null);
  const t = (zh: string, en: string) => (english ? en : zh);

  const toggleCatchup = (open: boolean, anchor = "top") => {
    if (open) requestSearch();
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
      if (navigation.anchor === "archive" && archiveRef.current?.contains(document.activeElement)) return;
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "start" });
      positionSection(navigation.anchor);
    }
  }, [catchupOpen, positionSection]);
  const focusSearch = useCallback(() => {
    const archive = archiveRef.current;
    archive?.querySelector("input")?.focus({ preventScroll: true });
    archive?.scrollIntoView({ block: "start", behavior: "instant" });
    positionSection("archive");
  }, [archiveRef, positionSection]);
  useLayoutEffect(() => {
    if (catchupOpen || !searchPending.current) return;
    searchPending.current = false;
    focusSearch();
  }, [catchupOpen, focusSearch]);

  function openSearch() {
    requestSearch();
    if (catchupOpen) {
      searchPending.current = true;
      toggleCatchup(false, "archive");
      return;
    }
    if (window.location.hash !== "#archive") {
      window.history.pushState(null, "", "#archive");
      syncLocation();
    }
    // Refocusing a previously visited search must also work at the same URL.
    focusSearch();
  }
  useEffect(() => {
    const restore = () => {
      pendingCatchupNavigation.current = null;
      searchPending.current = false;
      const url = new URL(window.location.href);
      setLocation(url);
      if (url.searchParams.get("catchup") === "1" || url.searchParams.get("q")) requestSearch();
    };
    window.addEventListener("popstate", restore);
    window.addEventListener("hashchange", restore);
    return () => {
      window.removeEventListener("popstate", restore);
      window.removeEventListener("hashchange", restore);
    };
  }, [requestSearch, setLocation]);
  // A late manifest can replace the full calendar with a shorter selection and insert the pager.
  // Keep the archive in place only while the reader is actually there.
  useLayoutEffect(() => {
    const archive = archiveRef.current;
    if (!archive || archiveOffset.current === null || window.location.hash !== "#archive" || archive.closest("[hidden]")) return;
    const shift = archive.getBoundingClientRect().top - archiveOffset.current;
    if (Math.abs(shift) > 1) window.scrollBy({ top: shift, behavior: "instant" });
  }, [manifestState, calendarState]);

  useEffect(() => {
    if (initialEdition) return;
    const controller = new AbortController();
    setLoadError("");
    setLoadedEdition(undefined);
    setEnglishCatalogue(undefined);
    void readEdition(requestedId, english, controller.signal, setEnglishCatalogue)
      .then((value) => {
        if (!controller.signal.aborted) setLoadedEdition({ value, requestedId, english });
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setLoadError(error instanceof Error ? error.message : t("简报暂时无法读取。", "The edition could not be loaded."));
        }
      });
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
    if (!edition) return;
    const publication = t("游戏圈动态", "Daily Game Brief");
    document.title = edition.archiveTitle ? edition.archiveTitle + " · " + publication : publication;
    const url = new URL(window.location.href);
    const id = outlookDate(url.hash) !== null ? "outlook" : fragment(url);
    if (
      !id ||
      releaseAnchor(id) || // Releases first reveals variants hidden by the featured filter.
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

  const { lead, sections, showcases, stories, positions } = useMemo(() => readingPlan(edition), [edition]);
  const currentStory = catchupOpen ? -1 : (positions.get(fragment(location)) ?? -1);

  const openStory: ReadStory = (event, id) => {
    if (!primaryClick(event)) return;
    event.preventDefault();
    const url = new URL(window.location.href);
    if (edition) url.searchParams.set("edition", edition.id);
    url.hash = encodeURIComponent(id);
    window.history.pushState({ readingStory: true }, "", url);
    setLocation(url);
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
  const switchHref =
    catchupOpen && edition ? catchupLanguageHref(location.search, !english) : readingLanguageHref(location, currentId, !english);
  const alternative = englishIndex?.editions.find(
    (item) => item.editionId === englishIndex.latestAvailableEditionId && item.editionId !== currentId
  );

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
          <SectionNav
            english={english}
            catchupOpen={catchupOpen}
            search={location.search}
            editionId={edition.id}
            archiveOffset={archiveOffset}
            positionSection={positionSection}
            onExit={(id) => toggleCatchup(false, id)}
          />
        )
      }
    >
      {!edition ? (
        <main className="r-loading r-container" id="top" tabIndex={-1}>
          {loadError ? (
            <div className="r-recovery" role="alert">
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
                <a className="r-english-alternative" href={readingLanguageHref(location, alternative.editionId, true)}>
                  <span>
                    Latest available English edition ·{" "}
                    <time dateTime={alternative.editionId.slice(0, 10)}>{alternative.editionId.slice(0, 10)}</time>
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
        <main className="r-container" id="top" tabIndex={-1}>
          {catchupOpen && (
            <Catchup
              index={searchIndex}
              english={english}
              error={searchError}
              onRetry={retrySearch}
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
                  {sections.map(({ key, id, entries }) => (
                    <section
                      className="r-department"
                      id={id}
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
            {showcases.map(({ group: showcase, rows }) => (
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
                {rows.map(({ entry, full }) =>
                  full ? (
                    <Story key={entry.id} entry={entry} editionId={edition.id} english={english} open={openStory} />
                  ) : (
                    <p className="r-showcase-link" key={entry.id}>
                      <a
                        href={readingHref(edition.id, entry.id, english)}
                        aria-haspopup="dialog"
                        onClick={(event) => openStory(event, entry.id)}
                      >
                        {listHeadline(entry, english, edition.id)}
                        <ArrowUpRight aria-hidden="true" />
                      </a>
                    </p>
                  )
                )}
              </section>
            ))}

            <Releases
              positionSection={positionSection}
              edition={edition}
              groups={calendarGroups}
              calendar={calendar}
              focus={calendarFocus}
              state={calendarState}
              english={english}
              retry={
                !initialEdition || manifest
                  ? () => (manifest ? setCalendarRetry((value) => value + 1) : retryManifest())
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

            {manifest && position >= 0 && (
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
              manifestState={manifestState === "ready" && position < 0 ? "error" : manifestState}
              retryManifest={initialEdition ? undefined : retryManifest}
              searchIndex={searchIndex}
              searchError={searchError}
              requestSearch={requestSearch}
              retrySearch={retrySearch}
              search={location.search}
              onLocationChange={syncLocation}
            />

            <details className="r-edition-directory" id="edition-directory">
              <summary>
                {t(`本期 ${edition.entries.length} 条新闻 · 浏览目录`, `${edition.entries.length} stories · Browse contents`)}
                <CaretDown aria-hidden="true" />
              </summary>
              {(sections.length > 0 || showcases.length > 0) && (
                <nav className="r-section-nav" aria-label={t("本期栏目", "Edition sections")}>
                  {sections.map(({ key, id, entries }) => (
                    <a key={key} href={`#${id}`}>
                      {label(sectionNames[key], english)}
                      <span>{entries.length}</span>
                    </a>
                  ))}
                  {showcases.map(({ group: showcase }) => (
                    <a key={showcase.id} href={`#${showcase.id}`}>
                      {english ? showcase.titleEn : showcase.title}
                    </a>
                  ))}
                </nav>
              )}
              <nav aria-label={t("本期新闻目录", "Edition contents")}>
                <ol>
                  {stories.map((entry) => (
                    <li key={entry.id}>
                      <a
                        href={readingHref(edition.id, entry.id, english)}
                        aria-haspopup="dialog"
                        onClick={(event) => openStory(event, entry.id)}
                      >
                        {listHeadline(entry, english, edition.id)}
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
