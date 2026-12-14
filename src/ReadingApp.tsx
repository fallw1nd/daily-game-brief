import { useCalendarFocus } from "./lib/calendar-focus";
import { sameYear } from "./lib/calendar-dates";
import { editionsNewestFirst } from "./lib/edition-order";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, CaretDown } from "@phosphor-icons/react";
import { needsArchiveIndex } from "./lib/archive-lookup";
import { useArchiveData } from "./lib/useArchiveData";
import { readEdition, type EnglishCatalogue } from "./lib/reader-edition";
import { fragment, primaryClick, releaseAnchor } from "./lib/reader-location";
import { readingPlan } from "./press/readingPlan";
import { ReadingArchive } from "./components/ReadingArchive";
import { loadReadingCalendar, type ReadingCalendar } from "./lib/reading-calendar";
import { readingHref, readingLanguageHref, readingWindow } from "./lib/reading";
import type { BriefEdition, BriefManifest, BriefManifestItem, BriefSearchIndex } from "./types";
import "./reading.css";
import { catchupLanguageHref } from "./lib/catchup-location";
import { Catchup } from "./components/Catchup";
import { EditionLoading } from "./components/EditionLoading";
import { ReadingFrame } from "./components/ReadingFrame";
import { listHeadline } from "./press/typography";
import { Lead, Story, StoryReader, sectionNames } from "./press/News";
import { EditionDirectory } from "./press/EditionDirectory";
import { LinkedStory } from "./press/LinkedStory";
import { useReaderPage } from "./press/useReaderPage";
import { useTopicNavigation } from "./press/useTopicNavigation";
import { Releases } from "./press/Releases";
import { OutlookSection } from "./press/OutlookSection";
import { outlookDate } from "./outlook";
import { SectionNav } from "./press/SectionNav";

export interface ReadingProps {
  english?: boolean;
  initialEdition?: BriefEdition;
  initialManifest?: BriefManifest;
  initialSearchIndex?: BriefSearchIndex;
}

export default function ReadingApp({ english = false, initialEdition, initialManifest, initialSearchIndex }: ReadingProps) {
  const { location, overlay, positionSection, syncLocation, setLocation, openDirectory, openStory, moveStory } = useReaderPage();
  const catchupOpen = location.searchParams.get("catchup") === "1";
  const viewEnglish = catchupOpen ? location.searchParams.get("lang") === "en" : english;
  const requestedId = location.searchParams.get("edition");
  const [week, setWeek] = useState<string>();
  const [loadedEdition, setLoadedEdition] = useState<{ value: BriefEdition; requestedId: string | null; english: boolean }>();
  // A changed URL/language must never render the preceding request's content.
  const edition =
    initialEdition ??
    (loadedEdition?.requestedId === requestedId && loadedEdition.english === english ? loadedEdition.value : undefined);
  const { archiveRef, manifest, manifestState, retryManifest, searchIndex, requestSearch, searchError, retrySearch } =
    useArchiveData({
      english: viewEnglish,
      injected: Boolean(initialEdition),
      initialManifest,
      initialSearchIndex,
      searchOnOpen: catchupOpen || needsArchiveIndex(location.searchParams.get("q")),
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
  const topics = useTopicNavigation(location, setLocation, positionSection);
  const t = (zh: string, en: string) => (viewEnglish ? en : zh);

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
      topics.leave("archive");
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
      searchPending.current = false;
      syncLocation();
    };
    window.addEventListener("popstate", restore);
    window.addEventListener("hashchange", restore);
    return () => {
      window.removeEventListener("popstate", restore);
      window.removeEventListener("hashchange", restore);
    };
  }, [syncLocation]);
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
    const url = new URL(window.location.href);
    const id = outlookDate(url.hash) !== null ? "outlook" : fragment(url);
    if (
      !id ||
      id === "edition-directory" ||
      releaseAnchor(id) || // Releases first reveals variants hidden by the featured filter.
      (id === "catchup" && window.history.state?.catchupPosition) ||
      (id === "archive" && window.history.state?.readingSearch)
    )
      return;
    if (id === "edition-note") {
      const note = document.querySelector<HTMLDetailsElement>("#edition-note");
      if (note) note.open = true;
    }
    if (id === "archive" || id === "outlook" || id === "upcoming") {
      positionSection(id);
      return;
    }
    const frame = requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "instant" }));
    return () => cancelAnimationFrame(frame);
  }, [edition, english, positionSection]);

  useLayoutEffect(() => {
    if (!edition) return;
    const publication = viewEnglish ? "Daily Game Brief" : "游戏圈动态";
    const title = catchupOpen ? (viewEnglish ? "Topics" : "主题追踪") : edition.archiveTitle;
    document.title = title ? title + " · " + publication : publication;
  }, [edition, viewEnglish, catchupOpen]);

  const plan = useMemo(() => readingPlan(edition), [edition]);
  const { lead, sections, showcases, stories, positions } = plan;
  const storyId = fragment(overlay ?? location);
  const linkedEdition = overlay?.searchParams.get("edition");
  const linkedEnglish = overlay?.searchParams.get("lang") === "en";
  const directory = !catchupOpen && storyId === "edition-directory" && stories.length > 0;
  const currentStory = catchupOpen && !overlay ? -1 : (positions.get(storyId) ?? -1);
  const storyTopics = catchupOpen ? false : topics.enter;
  const dismissFocus = useRef<{ section?: string; story?: string } | null>(null);

  function closeSheet() {
    if (overlay) {
      window.history.back();
      return;
    }
    // Direct permalinks may have no previous reader page. Never send a
    // visitor back to another site when dismissing one of these sheets.
    dismissFocus.current = { story: directory ? undefined : storyId };
    const url = new URL(window.location.href);
    url.hash = "";
    window.history.replaceState(null, "", url);
    setLocation(url);
  }

  function jumpFromDirectory(id: string) {
    dismissFocus.current = { section: id };
    window.history.replaceState(null, "", "#" + encodeURIComponent(id));
    syncLocation();
  }

  useLayoutEffect(() => {
    const focus = dismissFocus.current;
    if (!focus || directory || overlay || currentStory >= 0) return;
    dismissFocus.current = null;
    // A still-modal dialog makes the document inert until its cleanup runs.
    if (focus.section) {
      document.getElementById(focus.section)?.focus({ preventScroll: true });
      positionSection(focus.section);
    } else if (focus.story) {
      const link = document.getElementById(focus.story)?.querySelector<HTMLAnchorElement>("h1 a, h3 a");
      link?.focus({ preventScroll: true });
      link?.scrollIntoView?.({ block: "center", behavior: "instant" });
    } else {
      const link = pageRef.current?.querySelector<HTMLAnchorElement>(".r-header .r-contents");
      const trigger =
        link && getComputedStyle(link).display !== "none" ? link : pageRef.current?.querySelector<HTMLElement>(".r-menu-open");
      trigger?.focus({ preventScroll: true });
    }
  }, [directory, overlay, currentStory, positionSection]);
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
  const neighbour = (item: BriefManifestItem, direction: "prev" | "next" | "latest-zh") => {
    const period = item.period === "am" ? t("早报", "AM") : item.period === "pm" ? t("晚报", "PM") : "";
    const date = item.date.slice(edition && sameYear(item.date, edition.date) ? 5 : 0).replaceAll("-", ".");
    return (
      <a
        rel={direction === "latest-zh" ? undefined : direction}
        href={readingHref(item.id, undefined, direction !== "latest-zh" && english)}
        hrefLang={direction === "latest-zh" ? "zh-CN" : undefined}
        title={item.archiveTitle}
      >
        {direction === "prev" && <ArrowLeft />}
        <span>
          {direction === "latest-zh" ? "Latest in Chinese" : direction === "prev" ? t("上一期", "Previous") : t("下一期", "Next")}
        </span>
        <time dateTime={item.date}>{[date, period].filter(Boolean).join(" ")}</time>
        {direction !== "prev" && <ArrowRight />}
      </a>
    );
  };
  const currentId = edition?.id || requestedId || englishCatalogue?.canonicalId;
  const switchHref =
    catchupOpen && edition
      ? catchupLanguageHref(location.search, !viewEnglish)
      : readingLanguageHref(location, currentId, !english);
  const alternative = englishIndex?.editions.find(
    (item) => item.editionId === englishIndex.latestAvailableEditionId && item.editionId !== currentId
  );

  return (
    <ReadingFrame
      english={viewEnglish}
      pageRef={pageRef}
      switchHref={switchHref}
      edition={catchupOpen ? undefined : edition}
      topics={edition && !catchupOpen ? { href: topics.href, open: topics.enter } : undefined}
      onDirectory={stories.length && !catchupOpen ? openDirectory : undefined}
      onSearch={edition ? openSearch : undefined}
      skipHref={!edition ? "#top" : catchupOpen ? "#catchup" : "#content"}
      skipLabel={
        !edition
          ? t("跳到简报状态", "Skip to edition status")
          : catchupOpen
            ? viewEnglish
              ? "Skip to topics"
              : "跳到主题追踪"
            : t("跳到新闻正文", "Skip to news")
      }
      navigation={
        edition && (
          <SectionNav
            english={viewEnglish}
            catchupOpen={catchupOpen}
            search={topics.readerLocation.search}
            editionId={edition.id}
            archiveOffset={archiveOffset}
            positionSection={positionSection}
            onExit={topics.leave}
            origin={topics.origin}
            week={week}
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
              english={viewEnglish}
              error={searchError}
              onRetry={retrySearch}
              departureRef={topics.departure}
              onRead={openStory}
              onLocationChange={syncLocation}
            />
          )}
          <div hidden={catchupOpen}>
            <section className="r-lead" id="content" tabIndex={-1} aria-labelledby="r-edition-title">
              {lead ? (
                <Lead entry={lead} edition={edition} english={english} open={openStory} onTopic={topics.enter} />
              ) : (
                <>
                  <h1 id="r-edition-title">{edition.archiveTitle || t("游戏日报", "Daily Game Brief")}</h1>
                  <p>{t("本期暂无新闻条目。", "There are no stories in this edition.")}</p>
                </>
              )}
            </section>
            {sections.length > 0 && (
              <div
                className="r-news-layout"
                data-odd={sections.reduce((sum, group) => sum + group.entries.length, 0) % 2 === 1 || undefined}
              >
                {sections.map(({ key, id, entries }) => (
                  <section className="r-department" aria-label={sectionNames[key][english ? 1 : 0]} key={key}>
                    {entries.map((entry, index) => (
                      <div
                        key={entry.id}
                        className="r-news-item"
                        id={index === 0 ? id : undefined}
                        tabIndex={index === 0 ? -1 : undefined}
                      >
                        {index === 0 && <h2 className="r-sr-only">{sectionNames[key][english ? 1 : 0]}</h2>}
                        <Story entry={entry} editionId={edition.id} english={english} open={openStory} onTopic={topics.enter} />
                      </div>
                    ))}
                  </section>
                ))}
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
                    <Story
                      key={entry.id}
                      entry={entry}
                      editionId={edition.id}
                      english={english}
                      open={openStory}
                      onTopic={topics.enter}
                    />
                  ) : (
                    <p className="r-showcase-link" key={entry.id}>
                      <a
                        href={readingHref(edition.id, entry.id, english)}
                        aria-haspopup="dialog"
                        onClick={(event) => openStory(event)}
                      >
                        {listHeadline(entry, english, edition.id)}
                        <ArrowUpRight aria-hidden="true" />
                      </a>
                    </p>
                  )
                )}
              </section>
            ))}

            {manifest && position >= 0 && (
              <nav className="r-pager" aria-label={t("期次导航", "Edition navigation")}>
                {previous ? (
                  neighbour(previous, "prev")
                ) : (
                  <span className="r-pager-boundary">{t("已是最早一期", "First edition")}</span>
                )}
                {next ? (
                  neighbour(next, "next")
                ) : newerChinese ? (
                  neighbour(newerChinese, "latest-zh")
                ) : (
                  <span className="r-pager-boundary">
                    {t("下期计划", "Next scheduled")}
                    <time dateTime={edition.nextEditionAt.replace(" ", "T")}>{edition.nextEditionAt}</time>
                  </span>
                )}
              </nav>
            )}

            <Releases
              location={topics.readerLocation}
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
            <OutlookSection english={english} onWeekChange={setWeek} onOpenStory={openStory} />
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
              onRead={openStory}
              onLocationChange={syncLocation}
            />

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
          {directory && (
            <EditionDirectory
              edition={edition}
              english={english}
              plan={plan}
              open={openStory}
              jump={jumpFromDirectory}
              close={closeSheet}
            />
          )}
          {!directory && linkedEdition && (linkedEdition !== edition.id || linkedEnglish !== english) ? (
            <LinkedStory
              key={linkedEdition + ":" + linkedEnglish}
              editionId={linkedEdition}
              storyId={storyId}
              english={linkedEnglish}
              move={moveStory}
              close={closeSheet}
              onTopic={storyTopics}
            />
          ) : currentStory >= 0 ? (
            <StoryReader
              index={currentStory}
              entries={stories}
              edition={edition}
              english={english}
              move={moveStory}
              close={closeSheet}
              onTopic={storyTopics}
            />
          ) : null}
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
          <a
            href={catchupOpen ? "#catchup" : "#top"}
            onClick={(event) => {
              if (!catchupOpen || !primaryClick(event)) return;
              // Changing the fragment would discard the reader's return path.
              event.preventDefault();
              document.getElementById("cu-title")?.focus({ preventScroll: true });
              window.scrollTo({ top: 0 });
            }}
          >
            {t("返回顶部", "Back to top")}
            <ArrowUp />
          </a>
        </div>
      </footer>
    </ReadingFrame>
  );
}
