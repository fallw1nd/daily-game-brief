import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, CaretDown, Link } from "@phosphor-icons/react";
import type { BriefSearchIndex, FactStatus } from "../types";
import { catchupTopics, matchingCatchupTopicKeys, filterCatchup, topicKey, topicLabel, validCatchupDate } from "../lib/catchup";
import { readingHref } from "../lib/reading";
import {
  catchupLocationRange,
  readCatchupLocation,
  writeCatchupLocation,
  type CatchupDays,
  type CatchupLocation,
} from "../lib/catchup-location";
import { PinnedTopics } from "./PinnedTopics";
import "./catchup.css";

export function Catchup({
  index,
  english,
  error,
  onRetry,
  onClose,
  onLocationChange,
  reviewOnly = false,
}: {
  reviewOnly?: boolean;
  index?: BriefSearchIndex;
  english: boolean;
  error: boolean;
  onRetry: () => void;
  onClose: () => void;
  onLocationChange?: (search: string) => void;
}) {
  const t = (zh: string, en: string) => (english ? en : zh);
  const entries = index?.entries ?? [];
  const latest = entries.reduce((max, entry) => (validCatchupDate(entry.date) && entry.date > max ? entry.date : max), "");
  const earliest = entries.reduce(
    (min, entry) => (validCatchupDate(entry.date) && (!min || entry.date < min) ? entry.date : min),
    ""
  );
  const [location, setLocation] = useState(() => readCatchupLocation(window.location.search));
  const { days, topic, limit } = location;
  const [filtersOpen, setFiltersOpen] = useState(() => !topic || reviewOnly);
  const range = catchupLocationRange(location, earliest, latest);
  const valid = validCatchupDate(range.start) && validCatchupDate(range.end) && range.start <= range.end;
  const topics = useMemo(() => catchupTopics(entries, english), [entries, english]);
  const [topicQuery, setTopicQuery] = useState("");
  const matchingKeys = useMemo(() => matchingCatchupTopicKeys(entries, topicQuery), [entries, topicQuery]);
  const matchingTopics = topics.filter((item) => matchingKeys.has(item.key));
  // Keep the active choice visible even when a new search does not match it.
  const visibleTopics = topics.filter((item) => matchingKeys.has(item.key) || item.key === topic);
  const inRange = filterCatchup(entries, range);
  const periodTopics = catchupTopics(inRange, english);
  const periodCounts = new Map(periodTopics.map((item) => [item.key, item.count]));
  const results = filterCatchup(entries, { ...range, topic });
  const selected = topics.find((item) => item.key === topic);
  const [shareStatus, setShareStatus] = useState<"" | "copied" | "manual">("");
  const [shareUrl, setShareUrl] = useState("");
  const copyAttempt = useRef(0);
  const restorePending = useRef(true);
  const locationChangeRef = useRef(onLocationChange);
  locationChangeRef.current = onLocationChange;
  function updateLocation(next: CatchupLocation) {
    copyAttempt.current += 1;
    setShareStatus("");
    setShareUrl("");
    setLocation(next);
    const url = writeCatchupLocation(new URL(window.location.href), next);
    window.history.replaceState({ ...window.history.state, catchupPosition: null }, "", url);
    locationChangeRef.current?.(url.search);
  }
  useEffect(() => {
    const restore = () => {
      restorePending.current = true;
      copyAttempt.current += 1;
      setShareStatus("");
      setShareUrl("");
      setLocation(readCatchupLocation(window.location.search));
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
        window.scrollTo({ top: saved.y, behavior: "instant" });
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [index, location]);
  function savePosition() {
    const pinned = { ...location, ...range };
    const url = writeCatchupLocation(new URL(window.location.href), pinned);
    window.history.replaceState({ ...window.history.state, catchupPosition: { search: url.search, y: window.scrollY } }, "", url);
    locationChangeRef.current?.(url.search);
  }
  async function copyLink() {
    const attempt = ++copyAttempt.current;
    const url = writeCatchupLocation(new URL(window.location.href), { ...location, ...range });
    window.history.replaceState(window.history.state, "", url);
    locationChangeRef.current?.(url.search);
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
  const uncertain = results.filter((item) => item.factStatus === "unconfirmed" || item.section === "rumors").length;
  const status: Record<FactStatus, string> = {
    official: t("官方消息", "Official"),
    multi_source_verified: t("多源核实", "Multi-source verified"),
    media_report: t("媒体报道", "Media report"),
    media_relay_official: t("媒体转述官方", "Reported official statement"),
    unconfirmed: t("未经证实", "Unconfirmed"),
  };
  function chooseDays(value: CatchupDays) {
    const next = { ...location, days: value, start: "", end: "", limit: 12 };
    updateLocation({ ...next, ...(value === "custom" ? range : catchupLocationRange(next, earliest, latest)) });
  }
  function chooseTopic(value: string) {
    if (!value) setFiltersOpen(true);
    updateLocation({ ...location, ...range, topic: value, limit: 12 });
  }
  return (
    <section className="cu" id="catchup" tabIndex={-1} aria-labelledby="cu-title">
      <header className="cu-intro">
        <h1 id="cu-title" tabIndex={-1}>
          {t("主题追踪", "Topics")}
        </h1>
        <div className="cu-top">
          <button className="cu-back" onClick={onClose}>
            <ArrowLeft />
            {t("回到日报", "Back to the daily brief")}
          </button>
          {reviewOnly && <span>{t("功能预览 · 独立审阅快照", "Feature preview · review snapshot")}</span>}
        </div>
      </header>
      {error ? (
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
              <CaretDown />
            </summary>
            <div className="cu-controls">
              <fieldset>
                <legend>{t("时间范围", "Dates")}</legend>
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
                        value={location.start}
                        onChange={(event) => updateLocation({ ...location, start: event.target.value, limit: 12 })}
                      />
                    </label>
                    <label>
                      {t("结束", "To")}
                      <input
                        type="date"
                        value={location.end}
                        onChange={(event) => updateLocation({ ...location, end: event.target.value, limit: 12 })}
                      />
                    </label>
                  </div>
                )}
              </fieldset>
              <div className="cu-topic-select">
                <label htmlFor="cu-topic-search">{t("查找主题", "Find a topic")}</label>
                <input
                  id="cu-topic-search"
                  type="search"
                  value={topicQuery}
                  onChange={(event) => setTopicQuery(event.target.value)}
                  placeholder={t("输入中文或英文名称", "Search Chinese or English names")}
                  aria-describedby="cu-topic-matches"
                />
                {topicQuery && (
                  <button
                    className="cu-text-button"
                    onClick={() => {
                      setTopicQuery("");
                      document.getElementById("cu-topic-search")?.focus();
                    }}
                  >
                    {t("清除搜索", "Clear search")}
                  </button>
                )}
                <label htmlFor="cu-topic-choice" className="cu-choice-label">
                  {t("选择主题", "Choose a topic")}
                </label>
                <select
                  id="cu-topic-choice"
                  aria-describedby="cu-topic-matches"
                  value={topic}
                  onChange={(event) => chooseTopic(event.target.value)}
                >
                  <option value="">{t("全部主题", "All topics")}</option>
                  {topic && !selected && <option value={topic}>{t("此主题未收录", "Topic not indexed")}</option>}
                  {visibleTopics.map((item) => (
                    <option key={item.key} value={item.key}>
                      {item.label} · {periodCounts.get(item.key) ?? 0}
                    </option>
                  ))}
                </select>
                <small id="cu-topic-matches" role="status">
                  {topicQuery.trim()
                    ? t(`找到 ${matchingTopics.length} 个主题`, `${matchingTopics.length} matching topics`)
                    : t(`共 ${topics.length} 个主题`, `${topics.length} topics`)}
                </small>
              </div>
            </div>
          </details>
          <div className="cu-layout">
            <div className="cu-timeline">
              <header className="cu-results-heading">
                <div>
                  <h2>{selected?.label ?? (topic ? t("此主题未收录", "Topic not indexed") : t("新闻记录", "Stories"))}</h2>
                </div>
                {topic && (
                  <button className="cu-text-button" onClick={() => chooseTopic("")}>
                    {t("全部主题", "All topics")}
                  </button>
                )}
              </header>
              <p className="cu-range" role="status">
                {valid
                  ? `${range.start} — ${range.end} · ${results.length} ${t("条记录", "stories")}`
                  : !entries.length
                    ? t("索引中暂无可用记录。", "No indexed stories are available.")
                    : t("请选择有效的起止日期，开始不能晚于结束。", "Choose valid dates, with the start no later than the end.")}
              </p>
              <div className="cu-actions">
                <PinnedTopics
                  compact={!reviewOnly}
                  topics={topics}
                  counts={periodCounts}
                  selected={selected}
                  activeTopic={topic}
                  english={english}
                  onChoose={chooseTopic}
                />
                <div className="cu-share">
                  <button className="cu-text-button" disabled={!valid} onClick={() => void copyLink()}>
                    <Link />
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
                  <BookOpen />
                  <h3>{t("本期内没有相关报道", "No indexed stories in this window")}</h3>
                  <p>
                    {t(
                      "不代表没有新消息。试试扩大日期范围，或切换到全部主题。",
                      "This does not mean nothing happened. Try a wider date range or all topics."
                    )}
                  </p>
                </div>
              )}
              {results.slice(0, limit).map((item) => {
                const rumor = item.factStatus === "unconfirmed" || item.section === "rumors";
                return (
                  <article className="cu-story" key={`${item.editionId}-${item.entryId}`}>
                    <div className="cu-date">
                      <time>{item.date.slice(5).replace("-", ".")}</time>
                      <span>{item.date.slice(0, 4)}</span>
                    </div>
                    <div>
                      <div className="cu-story-meta">
                        {!topic && <button onClick={() => chooseTopic(topicKey(item))}>{topicLabel(item, english)}</button>}
                        {!english && item.titleStatus === "provisional_translation" && (
                          <span className="cu-rumor">译名：助手暂译（非官方）</span>
                        )}
                        <span className={rumor ? "cu-rumor" : ""}>
                          {rumor ? t("传闻 / 未证实", "Rumor / unconfirmed") : status[item.factStatus]}
                        </span>
                      </div>
                      <h3>{item.headline}</h3>
                      <p>{item.summary}</p>
                      <div className="cu-story-links">
                        <a
                          href={readingHref(item.editionId, item.entryId, english)}
                          onClick={savePosition}
                          onAuxClick={savePosition}
                        >
                          {t("原期与来源核验", "Original edition & sources")}
                          <ArrowUpRight />
                        </a>
                        <small>
                          NO.{String(item.issueNumber).padStart(3, "0")}
                          {item.platforms.length ? ` · ${item.platforms.join(" / ")}` : ""}
                        </small>
                      </div>
                    </div>
                  </article>
                );
              })}
              {results.length > limit && (
                <button className="r-button" onClick={() => updateLocation({ ...location, ...range, limit: limit + 12 })}>
                  {t(`再看 12 条（剩余 ${results.length - limit} 条）`, `Show 12 more (${results.length - limit} remaining)`)}
                  <ArrowRight />
                </button>
              )}
            </div>
            <aside className="cu-sidebar">
              <div className="cu-note">
                <BookOpen />
                <h2>{t("统计", "Counts")}</h2>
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
                    <dd>{periodTopics.length}</dd>
                  </div>
                </dl>
              </div>
              <details className="cu-coverage">
                <summary>
                  {t("收录范围", "Coverage")}
                  <CaretDown />
                </summary>
                <p>
                  {earliest || "—"} — {latest || "—"}
                </p>
                <p>
                  {t(
                    "按日报日期从早到晚排列，仅含当前语言已收录的新闻。",
                    "Earliest editions first. Only stories indexed in this language are included."
                  )}
                </p>
                <p>{t("仅合并已经核对的主题别名。", "Only reviewed topic aliases are grouped.")}</p>
              </details>
            </aside>
          </div>
        </>
      )}
    </section>
  );
}
