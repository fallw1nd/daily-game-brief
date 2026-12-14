import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { ArrowDown, ArrowUpRight, CaretDown, Link, MagnifyingGlass, SortAscending, SortDescending, X } from "@phosphor-icons/react";
import type { BriefSearchEntry } from "../types";
import type { TopicProps } from "./Catchup";
import {
  catchupCounts,
  catchupCoverage,
  catchupTopics,
  createTopicFinder,
  filterCatchup,
  newestEditionsFirst,
  platformNoteOnly,
  topicKey,
  topicLabel,
  validCatchupDate,
  type CatchupTopic,
} from "../lib/catchup";
import { readingHref, readingStatus } from "../lib/reading";
import {
  catchupLocationRange,
  catchupPageSize,
  catchupShareUrl,
  readCatchupLocation,
  writeCatchupLocation,
  type CatchupDays,
  type CatchupLocation,
} from "../lib/catchup-location";
import { PinnedTopics } from "./PinnedTopics";
import "./catchup.css";

function isRumor(item: BriefSearchEntry) {
  return item.factStatus === "unconfirmed" || item.section === "rumors";
}

function initialFiltersOpen(location: CatchupLocation) {
  const saved = window.history.state?.catchupPosition;
  if (saved?.search === window.location.search && typeof saved.open === "boolean") return saved.open;
  return !location.topic;
}

// A query narrows the choices only. Keep typing local so the timeline and
// its position survive each keystroke, including IME pre-edit updates.
function TopicChooser({
  stories,
  topics,
  counts,
  topic,
  english,
  onChoose,
}: {
  stories: BriefSearchEntry[];
  topics: CatchupTopic[];
  counts: Map<string, number>;
  topic: string;
  english: boolean;
  onChoose: (key: string, reveal?: boolean) => void;
}) {
  const t = (zh: string, en: string) => (english ? en : zh);
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const select = useRef<HTMLSelectElement>(null);
  const find = useMemo(() => createTopicFinder(stories), [stories]);
  const matches = useMemo(() => (query.trim() ? find(query) : null), [find, query]);
  const options = useMemo(
    () =>
      topics.map(({ key, label }) =>
        !matches || matches.has(key) || key === topic ? (
          <option key={key} value={key}>
            {label} · {counts.get(key) ?? 0}
          </option>
        ) : null
      ),
    [topics, counts, matches, topic]
  );
  function clear() {
    setQuery("");
    search.current?.focus();
  }

  return (
    <div className="cu-topic-select">
      <div className="cu-topic-label">
        <label htmlFor="cu-topic-search">{t("查找主题", "Find a topic")}</label>
        <small id="cu-topic-matches" role="status">
          {matches
            ? t(`找到 ${matches.size} 个主题`, `${matches.size} matching ${matches.size === 1 ? "topic" : "topics"}`)
            : t(`共 ${topics.length} 个主题`, `${topics.length} topics`)}
        </small>
      </div>
      <div className="cu-query">
        <MagnifyingGlass aria-hidden="true" />
        <input
          id="cu-topic-search"
          ref={search}
          type="search"
          value={query}
          enterKeyHint="search"
          autoCapitalize="none"
          spellCheck={false}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
            if (event.key === "Escape" && query) {
              event.preventDefault();
              clear();
            } else if (event.key === "Enter" && matches?.size) {
              event.preventDefault();
              if (matches.size === 1) onChoose([...matches][0], true);
              else select.current?.focus();
            }
          }}
          placeholder={t("中文或英文名称", "Chinese or English name")}
          aria-controls="cu-topic-choice"
          aria-describedby="cu-topic-matches"
        />
        {query && (
          <button type="button" onClick={clear}>
            <X aria-hidden="true" />
            <span className="r-sr-only">{t("清除搜索", "Clear search")}</span>
          </button>
        )}
      </div>
      <label htmlFor="cu-topic-choice" className="r-sr-only">
        {t("选择主题", "Choose a topic")}
      </label>
      <select
        id="cu-topic-choice"
        ref={select}
        aria-describedby="cu-topic-matches"
        value={topic}
        onChange={(event) => onChoose(event.target.value)}
      >
        <option value="">{t("全部主题", "All topics")}</option>
        {topic && !topics.some((item) => item.key === topic) && (
          <option value={topic}>{t("此主题未收录", "Topic not indexed")}</option>
        )}
        {options}
      </select>
    </div>
  );
}

export default function TopicTimeline({ index, english, error, onRetry, onLocationChange }: TopicProps) {
  const t = (zh: string, en: string) => (english ? en : zh);
  const { stories, earliest, latest } = useMemo(() => catchupCoverage(index?.entries ?? []), [index]);
  const [search, setSearch] = useState(() => window.location.search);
  const location = readCatchupLocation(search, stories.length);
  const { days, topic, limit, order } = location;
  const range = catchupLocationRange(location, earliest, latest);
  const { start, end } = range;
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
  const uncertain = useMemo(() => results.filter(isRumor).length, [results]);
  const remaining = results.length - limit;
  const [shareStatus, setShareStatus] = useState<"" | "copied" | "manual">("");
  const [shareUrl, setShareUrl] = useState("");
  const copyAttempt = useRef(0);
  const manual = useRef<HTMLInputElement>(null);
  const timeline = useRef<HTMLDivElement>(null);
  const enterTarget = useRef<EventTarget | null>(null);
  const restorePending = useRef(true);
  const focusNext = useRef<"title" | "search" | number | null>(null);

  function resetShare() {
    copyAttempt.current += 1;
    setShareStatus("");
    setShareUrl("");
  }

  function updateLocation(next: CatchupLocation) {
    resetShare();
    const url = writeCatchupLocation(new URL(window.location.href), next);
    window.history.replaceState({ ...window.history.state, catchupPosition: null }, "", url);
    setSearch(url.search);
    onLocationChange?.(url.search);
  }
  useEffect(() => {
    const restore = () => {
      restorePending.current = true;
      resetShare();
      setSearch(window.location.search);
      const next = readCatchupLocation(window.location.search);
      setFiltersOpen(initialFiltersOpen(next));
    };
    window.addEventListener("popstate", restore);
    return () => {
      window.removeEventListener("popstate", restore);
      copyAttempt.current += 1;
    };
  }, []);

  useEffect(() => {
    if (!index || !restorePending.current) return;
    const saved = window.history.state?.catchupPosition;
    if (saved?.search !== window.location.search || !Number.isFinite(saved?.y) || saved.y < 0) {
      restorePending.current = false;
      return;
    }
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        restorePending.current = false;
        const row = Array.from(timeline.current?.querySelectorAll("a") ?? []).find((link) => link.href === saved.href);
        if (saved.keyboard) row?.focus({ preventScroll: true });
        // Older entries only have y. Prefer the original link if filters, fonts or pins have since changed height.
        const top = row && Number.isFinite(saved.top) ? window.scrollY + row.getBoundingClientRect().top - saved.top : saved.y;
        window.scrollTo({ top, behavior: "instant" });
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [index, search]);

  function savePosition(event: MouseEvent<HTMLAnchorElement>) {
    const link = event.currentTarget;
    const keyboard = event.detail === 0 || enterTarget.current === link;
    enterTarget.current = null;
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const url = writeCatchupLocation(new URL(window.location.href), { ...location, ...range });
    const catchupPosition = {
      search: url.search,
      y: window.scrollY,
      href: link.href,
      top: link.getBoundingClientRect().top,
      keyboard,
      open: filtersOpen,
    };
    window.history.replaceState({ ...window.history.state, catchupPosition }, "", url);
    onLocationChange?.(url.search);
  }

  useLayoutEffect(() => {
    const next = focusNext.current;
    if (next === null) return;
    focusNext.current = null;
    const target =
      typeof next === "number"
        ? timeline.current?.querySelectorAll<HTMLElement>(".cu-story h3")[next]
        : document.getElementById(next === "search" ? "cu-topic-search" : "cu-results-title");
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
  useLayoutEffect(() => {
    if (shareUrl && document.activeElement?.closest(".cu-share")) manual.current?.focus();
  }, [shareUrl]);

  function chooseDays(value: CatchupDays) {
    const next = { ...location, days: value, start: "", end: "", limit: catchupPageSize };
    updateLocation({ ...next, ...(value === "custom" ? range : catchupLocationRange(next, earliest, latest)) });
  }
  function chooseTopic(value: string, reveal = false) {
    if (!value) setFiltersOpen(true);
    if (reveal) focusNext.current = value ? "title" : "search";
    updateLocation({ ...location, ...range, topic: value, limit: catchupPageSize });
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
      <details className="cu-filters" open={filtersOpen} onToggle={(event) => setFiltersOpen(event.currentTarget.open)}>
        <summary>
          {t("时间与主题", "Dates and topic")}
          <CaretDown aria-hidden="true" />
        </summary>
        <div className="cu-controls">
          <fieldset>
            <legend className="cu-date-heading">{t("时间范围", "Dates")}</legend>
            <div className="cu-presets">
              {([7, 30, "all", "custom"] as const).map((value) => (
                <button key={value} aria-pressed={days === value} onClick={() => chooseDays(value)}>
                  {value === "custom"
                    ? t("自定义", "Custom")
                    : value === "all"
                      ? t("全部收录", "All indexed")
                      : t(`近 ${value} 天`, `Last ${value} days`)}
                </button>
              ))}
            </div>
            {days === "custom" && (
              <div className="cu-dates">
                <label>
                  {t("开始", "From")}
                  <input
                    type="date"
                    value={validStart ? start : ""}
                    aria-invalid={!validStart || reversed}
                    aria-describedby={!validStart || reversed ? "cu-range" : undefined}
                    onChange={(event) => updateLocation({ ...location, start: event.target.value, limit: catchupPageSize })}
                  />
                </label>
                <label>
                  {t("结束", "To")}
                  <input
                    type="date"
                    value={validEnd ? end : ""}
                    aria-invalid={!validEnd || reversed}
                    aria-describedby={!validEnd || reversed ? "cu-range" : undefined}
                    onChange={(event) => updateLocation({ ...location, end: event.target.value, limit: catchupPageSize })}
                  />
                </label>
              </div>
            )}
          </fieldset>
          <TopicChooser stories={stories} topics={topics} counts={counts} topic={topic} english={english} onChoose={chooseTopic} />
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
              <button className="cu-text-button" onClick={() => chooseTopic("", true)}>
                {t("全部主题", "All topics")}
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
              onChoose={(key) => chooseTopic(key, true)}
            />
            {results.length > 1 && (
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
                <Link aria-hidden="true" />
                {t("复制链接", "Copy link")}
              </button>
              <span role="status">
                {shareStatus === "copied"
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
          {valid && !results.length && (
            <div className="cu-empty">
              <h3>{t("本期内没有相关报道", "No indexed stories in this window")}</h3>
              <p>{t("不代表没有新消息。", "This does not mean nothing happened.")}</p>
              {(!topic || selected) && stories.length > 0 && (
                <button
                  className="r-button"
                  onClick={() => {
                    focusNext.current = "title";
                    chooseDays("all");
                  }}
                >
                  {t(`查看全部 ${selected?.count ?? stories.length} 条`, `View all ${selected?.count ?? stories.length}`)}
                </button>
              )}
            </div>
          )}
          {results.slice(0, limit).map((item) => {
            const rumor = isRumor(item);
            const key = topicKey(item);
            const linkLabel = t("原期与来源核验", "Original edition & sources");
            return (
              <article className="cu-story" key={`${item.editionId}-${item.entryId}`}>
                <div className="cu-date">
                  <time dateTime={item.date}>{item.date.slice(5).replace("-", ".")}</time>
                  <span>{item.date.slice(0, 4)}</span>
                </div>
                <div className="cu-story-meta">
                  {!topic && key && <button onClick={() => chooseTopic(key, true)}>{topicLabel(item, english)}</button>}
                  {!english && item.titleStatus === "provisional_translation" && !item.headline.includes("暂译") && (
                    <span className="cu-rumor">暂译（非官方）</span>
                  )}
                  <span className={rumor ? "cu-rumor" : undefined}>
                    {rumor ? t("传闻 / 未证实", "Rumor / unconfirmed") : readingStatus(item.factStatus, english)}
                    {rumor && item.factStatus !== "unconfirmed" && " · " + readingStatus(item.factStatus, english)}
                  </span>
                </div>
                <div className="cu-story-copy">
                  <h3 tabIndex={-1}>{item.headline}</h3>
                  <p>{item.summary}</p>
                  <div className="cu-story-links">
                    <a
                      href={readingHref(item.editionId, item.entryId, english)}
                      aria-label={linkLabel + " · " + item.headline}
                      onClick={savePosition}
                    >
                      {linkLabel}
                      <ArrowUpRight aria-hidden="true" />
                    </a>
                    <small>
                      NO.{String(item.issueNumber).padStart(3, "0")}
                      {item.platforms.length && !platformNoteOnly(item) ? ` · ${item.platforms.join(" / ")}` : ""}
                    </small>
                  </div>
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
        <aside className="cu-sidebar" aria-labelledby="cu-counts">
          <div className="cu-note">
            <h2 id="cu-counts">{t("统计", "Counts")}</h2>
            <dl>
              <div>
                <dt>{t("所选记录", "Selected stories")}</dt>
                <dd>{results.length}</dd>
              </div>
              <div>
                <dt>{t("传闻 / 未证实", "Rumor / unconfirmed")}</dt>
                <dd>{uncertain}</dd>
              </div>
              <div>
                <dt>{t("期间主题", "Topics in period")}</dt>
                <dd>{counts.size}</dd>
              </div>
            </dl>
          </div>
          <details className="cu-coverage">
            <summary>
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
