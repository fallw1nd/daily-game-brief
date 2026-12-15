import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { ArrowDownIcon as ArrowDown } from "@phosphor-icons/react/ArrowDown";
import { ArrowLeftIcon as ArrowLeft } from "@phosphor-icons/react/ArrowLeft";
import { ArrowUpRightIcon as ArrowUpRight } from "@phosphor-icons/react/ArrowUpRight";
import { CaretDownIcon as CaretDown } from "@phosphor-icons/react/CaretDown";
import { CaretRightIcon as CaretRight } from "@phosphor-icons/react/CaretRight";
import { CheckIcon as Check } from "@phosphor-icons/react/Check";
import { LinkIcon as Link } from "@phosphor-icons/react/Link";
import { SortAscendingIcon as SortAscending } from "@phosphor-icons/react/SortAscending";
import { SortDescendingIcon as SortDescending } from "@phosphor-icons/react/SortDescending";
import type { BriefSearchEntry } from "../types";
import type { TopicProps } from "./Catchup";
import {
  catchupCounts,
  catchupCoverage,
  catchupTopics,
  filterCatchup,
  newestEditionsFirst,
  platformNoteOnly,
  topicKey,
  topicLabel,
  validCatchupDate,
} from "../lib/catchup";
import { listHeadline } from "../press/typography";
import { readingHref, readingStatus } from "../lib/reading";
import { primaryClick } from "../lib/reader-location";
import {
  catchupLocationRange,
  catchupPageSize,
  catchupShareUrl,
  readCatchupLocation,
  writeCatchupLocation,
  type CatchupDays,
  type CatchupLocation,
} from "../lib/catchup-location";
import { TopicChooser, type TopicInput } from "./TopicChooser";
import { PinnedTopics } from "./PinnedTopics";
import { currentPosition, rememberPosition, restorePosition, topicDraft } from "./TopicTimeline.position";
import "./catchup.css";

function isRumor(item: BriefSearchEntry) {
  return item.factStatus === "unconfirmed" || item.section === "rumors";
}

function topicPage() {
  return { search: window.location.search, position: currentPosition() };
}

function initialFiltersOpen(location: CatchupLocation) {
  return currentPosition()?.open ?? !location.topic;
}

export default function TopicTimeline({
  index, english, error, onRetry, onLocationChange, departureRef, onRead,
}: TopicProps) {
  const t = (zh: string, en: string) => (english ? en : zh);
  const { stories, earliest, latest } = useMemo(() => catchupCoverage(index?.entries ?? []), [index]);
  const [{ search, position }, setPage] = useState(topicPage);
  const location = readCatchupLocation(search, stories.length);
  const { days, topic, limit, order } = location;
  const fromList = Boolean(topic && position?.returnToList);
  const range = catchupLocationRange(location, earliest, latest);
  const { start, end } = range;
  // A shared preset is a snapshot. Once coverage moves on, expose its actual
  // dates and leave the live presets available to request today's window.
  const activeDays = end !== latest || (days === "all" && start !== earliest) ? "custom" : days;
  const validStart = validCatchupDate(start);
  const validEnd = validCatchupDate(end);
  const reversed = validStart && validEnd && start > end;
  const valid = validStart && validEnd && !reversed;
  const [filtersOpen, setFiltersOpen] = useState(() => initialFiltersOpen(location));
  // An all-history link can omit either bound. Only the loaded index tells
  // us whether the resulting range is reversed.
  useLayoutEffect(() => {
    if (stories.length && !valid) setFiltersOpen(true);
  }, [stories.length, search, valid]);
  const topics = useMemo(() => catchupTopics(stories, english), [stories, english]);
  const selected = topics.find((item) => item.key === topic);
  const inRange = useMemo(() => filterCatchup(stories, { start, end }), [stories, start, end]);
  const counts = useMemo(() => catchupCounts(inRange), [inRange]);
  const results = useMemo(() => {
    const filtered = topic ? inRange.filter((item) => topicKey(item) === topic) : inRange;
    return order === "latest" ? newestEditionsFirst(filtered) : filtered;
  }, [topic, inRange, order]);
  const { uncertain, editions } = useMemo(() => {
    const issues = new Set<string>();
    let uncertain = 0;
    for (const story of results) {
      issues.add(story.editionId);
      if (isRumor(story)) uncertain++;
    }
    return { uncertain, editions: issues.size };
  }, [results]);
  const remaining = results.length - limit;
  const [shareStatus, setShareStatus] = useState<"" | "copied" | "manual">("");
  const copied = shareStatus === "copied";
  const [shareUrl, setShareUrl] = useState("");
  const copyAttempt = useRef(0);
  const manual = useRef<HTMLInputElement>(null);
  const timeline = useRef<HTMLDivElement>(null);
  const chooser = useRef<TopicInput>(null);
  const enterTarget = useRef<EventTarget | null>(null);
  const focusNext = useRef<"title" | number | null>(null);

  useImperativeHandle(departureRef, () => () => {
    if (timeline.current) rememberPosition(timeline.current, filtersOpen, chooser.current?.query ?? "");
  });

  function resetShare() {
    copyAttempt.current += 1;
    setShareStatus("");
    setShareUrl("");
  }

  function updateLocation(next: CatchupLocation, drill = false) {
    resetShare();
    const url = writeCatchupLocation(new URL(window.location.href), next);
    // Typing and filtering stay in the current entry. Opening a topic from a
    // specific report is navigation, so Back must lead to that report.
    const catchupPosition = next.topic && (fromList || drill) ? { search: url.search, returnToList: true } : null;
    const state = { ...window.history.state, catchupPosition };
    if (drill) {
      if (state.readerOrigin) state.readerOrigin = { ...state.readerOrigin, depth: state.readerOrigin.depth + 1 };
      window.history.pushState(state, "", url);
    } else {
      window.history.replaceState(state, "", url);
    }
    setPage(topicPage());
    onLocationChange?.(url.search);
  }
  useEffect(() => {
    const restore = () => {
      if (new URLSearchParams(window.location.search).get("catchup") !== "1") return;
      resetShare();
      chooser.current?.setQuery(topicDraft());
      setPage(topicPage());
      const next = readCatchupLocation(window.location.search);
      setFiltersOpen(initialFiltersOpen(next));
    };
    window.addEventListener("popstate", restore);
    return () => {
      window.removeEventListener("popstate", restore);
      copyAttempt.current += 1;
    };
  }, []);

  // Closing a report can revisit the same filter URL with a new reading
  // position, even though the topic timeline never unmounted.
  useEffect(() => {
    if (!index || typeof position?.y !== "number" || !Number.isFinite(position.y) || position.y < 0) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => restorePosition(timeline.current, position));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [index, position]);

  function savePosition(event: MouseEvent<HTMLAnchorElement>) {
    const link = event.currentTarget;
    const keyboard = event.detail === 0 || enterTarget.current === link;
    enterTarget.current = null;
    if (!primaryClick(event)) return;
    const url = writeCatchupLocation(new URL(window.location.href), { ...location, ...range });
    rememberPosition(timeline.current, filtersOpen, chooser.current?.query ?? "", link, keyboard, url);
    onLocationChange?.(url.search);
    onRead?.(event);
  }

  useLayoutEffect(() => {
    const next = focusNext.current;
    if (next === null) return;
    focusNext.current = null;
    const target =
      typeof next === "number"
        ? timeline.current?.querySelectorAll<HTMLElement>(".cu-story h3 a")[next]
        : document.getElementById("cu-results-title");
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: "start", behavior: "instant" });
  });

  async function copyLink() {
    const pinned = { ...location, ...range };
    updateLocation(pinned);
    const attempt = copyAttempt.current;
    const url = catchupShareUrl(new URL(window.location.href), pinned);
    try {
      await navigator.clipboard.writeText(url.href);
      if (attempt === copyAttempt.current) setShareStatus("copied");
    } catch {
      if (attempt === copyAttempt.current) {
        setShareUrl(url.href);
        setShareStatus("manual");
      }
    }
  }
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setShareStatus(""), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);
  useLayoutEffect(() => {
    if (shareUrl && document.activeElement?.closest(".cu-share")) manual.current?.focus();
  }, [shareUrl]);

  function chooseDays(value: CatchupDays) {
    if (value === activeDays) return;
    const next = { ...location, days: value, start: "", end: "", limit: catchupPageSize };
    const dates = value === "custom" ? range : catchupLocationRange(next, earliest, latest);
    updateLocation({ ...next, ...dates });
  }
  function editDate(bound: "start" | "end", value: string) {
    updateLocation({ ...location, ...range, days: "custom", [bound]: value, limit: catchupPageSize });
  }
  function chooseTopic(value: string) {
    if (!value && fromList) {
      window.history.back();
      return;
    }
    chooser.current?.setQuery("");
    if (value === topic) {
      // Accepting the current topic dismisses the popup without resetting pages.
      const title = document.getElementById("cu-results-title");
      title?.focus({ preventScroll: true });
      title?.scrollIntoView?.({ block: "start", behavior: "instant" });
      return;
    }
    if (!value) setFiltersOpen(true);
    focusNext.current = "title";
    updateLocation({ ...location, ...range, topic: value, limit: catchupPageSize });
  }
  function openTopic(event: MouseEvent<HTMLButtonElement>, key: string) {
    const button = event.currentTarget;
    const keyboard = event.detail === 0 || enterTarget.current === button;
    enterTarget.current = null;
    rememberPosition(timeline.current, filtersOpen, chooser.current?.query ?? "", button, keyboard);
    chooser.current?.setQuery("");
    setFiltersOpen(false);
    focusNext.current = "title";
    updateLocation({ ...location, ...range, topic: key, limit: catchupPageSize }, true);
  }
  const newest = order === "latest";
  const orderLabel = newest ? t("最新在前", "Newest first") : t("最早在前", "Oldest first");
  return error ? (
    <div className="cu-empty" role="alert">
      <h2>{t("主题索引暂时不可用", "The topic index is unavailable")}</h2>
      <p>{t("日报仍可正常阅读。", "You can still read the daily brief.")}</p>
      <button className="r-button" onClick={onRetry}>
        {t("重试", "Retry")}
      </button>
    </div>
  ) : !index ? (
    <p role="status" className="cu-empty">
      {t("主题加载中…", "Loading indexed stories…")}
    </p>
  ) : (
    <>
      <details
        className="cu-filters"
        open={filtersOpen}
        onToggle={(event) => {
          if (filtersOpen !== event.currentTarget.open) setFiltersOpen(event.currentTarget.open);
        }}
      >
        <summary>
          {t("时间与主题", "Dates and topic")}
          <CaretDown aria-hidden="true" />
        </summary>
        <div className="cu-controls">
          <fieldset>
            <legend className="cu-date-heading">{t("时间范围", "Dates")}</legend>
            <div className="cu-presets">
              {([7, 30, "all", "custom"] as const).map((value) => (
                <button key={value} aria-pressed={activeDays === value} onClick={() => chooseDays(value)}>
                  {value === "custom"
                    ? t("自定义", "Custom")
                    : value === "all"
                      ? t("全部收录", "All indexed")
                      : t(`近 ${value} 天`, `Last ${value} days`)}
                </button>
              ))}
            </div>
            {activeDays === "custom" && (
              <div className="cu-dates">
                <label>
                  {t("开始", "From")}
                  <input
                    type="date"
                    value={validStart ? start : ""}
                    aria-invalid={!validStart || reversed}
                    aria-describedby={!validStart || reversed ? "cu-range" : undefined}
                    onChange={(event) => editDate("start", event.target.value)}
                  />
                </label>
                <label>
                  {t("结束", "To")}
                  <input
                    type="date"
                    value={validEnd ? end : ""}
                    aria-invalid={!validEnd || reversed}
                    aria-describedby={!validEnd || reversed ? "cu-range" : undefined}
                    onChange={(event) => editDate("end", event.target.value)}
                  />
                </label>
              </div>
            )}
          </fieldset>
          <TopicChooser
            ref={chooser}
            stories={stories}
            topics={topics}
            counts={counts}
            topic={topic}
            english={english}
            onChoose={chooseTopic}
          />
        </div>
      </details>
      <div className="cu-layout">
        <div
          className="cu-timeline"
          ref={timeline}
          onKeyDown={(event) => {
            enterTarget.current = event.key === "Enter" || event.key === " " ? event.target : null;
          }}
          onPointerDown={() => {
            enterTarget.current = null;
          }}
        >
          <header className="cu-results-heading">
            <h2 id="cu-results-title" tabIndex={-1}>
              {selected?.label ?? (topic ? t("此主题未收录", "Topic not indexed") : t("新闻记录", "Stories"))}
            </h2>
            {topic && (
              <button className="cu-text-button" onClick={() => chooseTopic("")}>
                {fromList && <ArrowLeft aria-hidden="true" />}
                {fromList ? t("返回列表", "Back to list") : t("全部主题", "All topics")}
              </button>
            )}
          </header>
          <p className="cu-range" id="cu-range" role="status" data-invalid={(!valid && !!stories.length) || undefined}>
            {valid ? (
              <>
                <time dateTime={start}>{start}</time>
                {" — "}
                <time dateTime={end}>{end}</time>
                {" · "}
                {results.length} {t("条记录", results.length === 1 ? "story" : "stories")}
              </>
            ) : !stories.length ? (
              t("索引中暂无可用记录。", "No indexed stories are available.")
            ) : reversed ? (
              t("开始不能晚于结束。", "The start date must not follow the end date.")
            ) : (
              t("请选择有效的起止日期。", "Choose valid start and end dates.")
            )}
          </p>
          <div className="cu-actions">
            <PinnedTopics
              topics={topics}
              counts={counts}
              selected={selected}
              activeTopic={topic}
              english={english}
              onChoose={chooseTopic}
            />
            {editions > 1 && (
              <button
                className="cu-text-button cu-sort"
                aria-label={t(`时间排序，${orderLabel}`, `Sort by date, ${orderLabel}`)}
                onClick={() =>
                  updateLocation({ ...location, ...range, limit: catchupPageSize, order: newest ? undefined : "latest" })
                }
              >
                {newest ? <SortDescending aria-hidden="true" /> : <SortAscending aria-hidden="true" />}
                {orderLabel}
              </button>
            )}
            <div className="cu-share">
              <button className="cu-text-button" disabled={!valid} onClick={() => void copyLink()}>
                {copied ? <Check aria-hidden="true" /> : <Link aria-hidden="true" />}
                <span className="r-copy-caption">
                  <span aria-hidden={copied}>{t("复制链接", "Copy link")}</span>
                  {copied && <span>{t("已复制", "Copied")}</span>}
                </span>
              </button>
              <span role="status" className={copied ? "r-sr-only" : undefined}>
                {copied
                  ? t("链接已复制", "Link copied")
                  : shareStatus === "manual"
                    ? t("请复制下方链接", "Copy the link below")
                    : ""}
              </span>
              {shareUrl && (
                <input
                  ref={manual}
                  readOnly
                  aria-label={t("追踪链接", "Topic link")}
                  value={shareUrl}
                  onFocus={(event) => event.currentTarget.select()}
                />
              )}
            </div>
          </div>
          {valid && !results.length && (!topic || selected) && (
            <div className="cu-empty">
              <h3>{t("所选时段未收录相关报道", "No indexed stories in this window")}</h3>
              <button
                className="r-button"
                onClick={() => {
                  focusNext.current = "title";
                  chooseDays("all");
                }}
              >
                {t(`查看全部 ${selected?.count ?? stories.length} 条`, `View all ${selected?.count ?? stories.length}`)}
              </button>
            </div>
          )}
          {results.slice(0, limit).map((item) => {
            const headline = listHeadline(item, english, item.editionId);
            const rumor = isRumor(item);
            const key = topicKey(item);
            const linkLabel = onRead ? t("报道与来源", "Story & sources") : t("原期与来源", "Original edition & sources");
            return (
              <article className="cu-story" key={`${item.editionId}-${item.entryId}`}>
                <div className="cu-date">
                  <time dateTime={item.date}>{item.date.slice(5).replace("-", ".")}</time>
                  <span>{item.date.slice(0, 4)}</span>
                </div>
                <div className="cu-story-meta">
                  {!topic && key && <button onClick={(event) => openTopic(event, key)}>{topicLabel(item, english)}</button>}
                  {!english && item.titleStatus === "provisional_translation" && !headline.includes("暂译") && (
                    <span className="cu-rumor">暂译（非官方）</span>
                  )}
                  <span className={rumor ? "cu-rumor" : undefined}>
                    {rumor ? t("传闻 / 未证实", "Rumor / unconfirmed") : readingStatus(item.factStatus, english)}
                    {rumor && item.factStatus !== "unconfirmed" && " · " + readingStatus(item.factStatus, english)}
                  </span>
                </div>
                <div className="cu-story-copy">
                  <h3>
                    <a
                      href={readingHref(item.editionId, item.entryId, english)}
                      aria-label={headline + " · " + linkLabel}
                      aria-haspopup={onRead ? "dialog" : undefined}
                      onClick={savePosition}
                    >
                      <span>{headline}</span>
                      {onRead ? <CaretRight aria-hidden="true" /> : <ArrowUpRight aria-hidden="true" />}
                    </a>
                  </h3>
                  <p>{item.summary}</p>
                  <small className="cu-issue">
                    NO.{String(item.issueNumber).padStart(3, "0")}
                    {item.platforms.length && !platformNoteOnly(item) ? ` · ${item.platforms.join(" / ")}` : ""}
                  </small>
                </div>
              </article>
            );
          })}
          {remaining > 0 && (
            <button
              className="r-button cu-more"
              onClick={(event) => {
                if (event.detail === 0 || enterTarget.current === event.currentTarget) focusNext.current = limit;
                enterTarget.current = null;
                updateLocation({ ...location, ...range, limit: limit + catchupPageSize });
              }}
            >
              {remaining > catchupPageSize
                ? t(`再看 ${catchupPageSize} 条（剩余 ${remaining} 条）`, `Show ${catchupPageSize} more (${remaining} remaining)`)
                : t(`再看 ${remaining} 条`, `Show ${remaining} more`)}
              <ArrowDown aria-hidden="true" />
            </button>
          )}
        </div>
        <aside className="cu-sidebar" aria-labelledby={results.length > 1 ? "cu-counts" : "cu-coverage-title"}>
          {results.length > 1 && (
            <div className="cu-note">
              <h2 id="cu-counts">{t("统计", "Counts")}</h2>
              <dl>
                <div>
                  <dt>{t("来源期数", "Editions")}</dt>
                  <dd>{editions}</dd>
                </div>
                <div>
                  <dt>{t("传闻 / 未证实", "Rumor / unconfirmed")}</dt>
                  <dd>{uncertain}</dd>
                </div>
                {!topic && (
                  <div>
                    <dt>{t("期间主题", "Topics in period")}</dt>
                    <dd>{counts.size}</dd>
                  </div>
                )}
              </dl>
            </div>
          )}
          <details className="cu-coverage">
            <summary id="cu-coverage-title">
              {t("收录范围", "Coverage")}
              <CaretDown aria-hidden="true" />
            </summary>
            {earliest && (
              <p>
                {earliest} — {latest}
              </p>
            )}
            <p>{t("仅含当前语言已收录的新闻。", "Only stories indexed in this language are included.")}</p>
            <p>{t("仅合并已经核对的主题别名。", "Only reviewed topic aliases are grouped.")}</p>
          </details>
        </aside>
      </div>
    </>
  );
}
