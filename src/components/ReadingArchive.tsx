import { useEffect, useMemo, useRef, useState, type MouseEvent, type RefObject } from "react";
import { ArrowDown, ArrowRight, CalendarBlank, CaretDown, MagnifyingGlass, X } from "@phosphor-icons/react";
import { initialEditions, pageSize, readArchiveFilters, writeArchiveFilters, type ArchiveFilters } from "../lib/archive-location";
import { normalizeArchiveText, searchArchiveEntries } from "../lib/brief";
import { Headline } from "../press/News";
import { readingHref, readingStatus } from "../lib/reading";
import type { BriefManifestItem, BriefSearchEntry, BriefSearchIndex } from "../types";

interface ArchiveProps {
  ref: RefObject<HTMLElement | null>;
  english: boolean;
  editionId: string;
  editions: BriefManifestItem[];
  manifestState: "loading" | "ready" | "error";
  retryManifest?: () => void;
  searchIndex?: BriefSearchIndex;
  searchError: boolean;
  requestSearch: () => void;
  retrySearch: () => void;
  search: string;
  onLocationChange: (search: string) => void;
}

const graphemes = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : undefined;

// Map folded UTF-16 positions back to original graphemes only when needed.
// A ligature can expand by as many units as a neighboring space run loses.
function originalOffsets(text: string, folded: string) {
  if (folded.length === text.length && folded === text.toLowerCase()) return [];
  const offsets: { start: number; end: number }[] = [];
  const clusters =
    graphemes?.segment(text) ?? Array.from(text.matchAll(/.\p{M}*/gsu), (part) => ({ index: part.index!, segment: part[0] }));
  let space = false;
  for (const { index, segment } of clusters) {
    const span = { start: index, end: index + segment.length };
    const normalized = normalizeArchiveText(segment);
    for (let i = 0; i < normalized.length; i++) {
      const nextSpace = normalized[i] === " ";
      if (space && nextSpace) offsets[offsets.length - 1].end = span.end;
      else offsets.push(span);
      space = nextSpace;
    }
  }
  return offsets;
}

function highlight(text: string, term: string) {
  const folded = normalizeArchiveText(text);
  let at = folded.indexOf(term);
  if (at < 0 || !term) return text;
  const offsets = originalOffsets(text, folded);
  const parts = [];
  let cursor = 0;
  while (at !== -1) {
    const start = Math.max(cursor, offsets[at]?.start ?? at);
    const end = offsets[at + term.length - 1]?.end ?? at + term.length;
    if (end > start) {
      parts.push(text.slice(cursor, start), <mark key={start}>{text.slice(start, end)}</mark>);
      cursor = end;
    }
    at = folded.indexOf(term, at + term.length);
  }
  return [...parts, text.slice(cursor)];
}

// The index also matches names, platforms and regions that may be absent from the copy.
function matchingField(item: BriefSearchEntry, term: string, english: boolean) {
  const matches = (text?: string) => Boolean(text && normalizeArchiveText(text).includes(term));
  if (matches(item.headline) || matches(item.summary)) return;
  const title = [item.titleZhCn, item.titleEn].find(matches);
  if (title) return { label: english ? "Title" : "名称", value: title };
  const platform = item.platforms.find(matches);
  if (platform) return { label: english ? "Platform" : "平台", value: platform };
  if (matches(item.region)) return { label: english ? "Region" : "地区", value: item.region };
}

export function ReadingArchive({
  ref,
  english,
  editionId,
  editions,
  manifestState,
  retryManifest,
  searchIndex,
  searchError,
  requestSearch,
  retrySearch,
  search,
  onLocationChange,
}: ArchiveProps) {
  const t = (zh: string, en: string) => (english ? en : zh);
  const input = useRef<HTMLInputElement>(null);
  const nextRow = useRef<number | null>(null);
  const enterTarget = useRef<EventTarget | null>(null);
  const filters = readArchiveFilters(search);
  const { query, month, editionLimit, resultLimit } = filters;
  const [draft, setDraft] = useState<string | null>(null);
  const term = normalizeArchiveText(query).trim();
  const { months, issues } = useMemo(() => {
    const months = [...new Set(editions.map((item) => item.date.slice(0, 7)))];
    if (month && !months.includes(month)) months.unshift(month);
    return { months, issues: month ? editions.filter((item) => item.date.startsWith(month)) : editions };
  }, [editions, month]);
  const results = useMemo(() => {
    if (!term || !searchIndex) return [];
    const entries = month ? searchIndex.entries.filter((item) => item.date.startsWith(month)) : searchIndex.entries;
    return searchArchiveEntries(entries, term);
  }, [month, searchIndex, term]);

  function update(changes: Partial<ArchiveFilters>) {
    const url = writeArchiveFilters(new URL(window.location.href), { ...filters, ...changes });
    window.history.replaceState({ ...window.history.state, readingSearch: null }, "", url);
    onLocationChange(url.search);
  }

  function commitQuery(value: string) {
    setDraft(null);
    if (query !== value) update({ query: value, resultLimit: pageSize });
  }

  function clearSearch() {
    commitQuery("");
    input.current?.focus();
  }

  function savePosition(event: MouseEvent<HTMLAnchorElement>) {
    const row = event.currentTarget;
    // Firefox can report a click count of 1 for Enter on a link after a pointer action.
    const keyboard = event.detail === 0 || enterTarget.current === row;
    enterTarget.current = null;
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const readingSearch = { search, href: row.href, top: row.getBoundingClientRect().top, keyboard };
    window.history.replaceState({ ...window.history.state, readingSearch }, "");
  }

  // Restore the clicked row relative to the viewport, even if the calendar above has changed height.
  const listReady = term ? Boolean(searchIndex) : manifestState === "ready";
  useEffect(() => {
    const saved = window.history.state?.readingSearch;
    if (!listReady || saved?.search !== search || !Number.isFinite(saved.top) || ref.current?.closest("[hidden]")) return;
    const row = Array.from(ref.current?.querySelectorAll("a") ?? []).find((link) => link.href === saved.href);
    if (!row) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        if (saved.keyboard) row.focus({ preventScroll: true });
        window.scrollTo({ top: window.scrollY + row.getBoundingClientRect().top - saved.top, behavior: "instant" });
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [listReady, ref, search]);

  function showMore(event: MouseEvent<HTMLButtonElement>) {
    const limit = term ? resultLimit : editionLimit;
    if (event.detail === 0 || enterTarget.current === event.currentTarget) nextRow.current = limit;
    enterTarget.current = null;
    update(term ? { resultLimit: limit + pageSize } : { editionLimit: limit + pageSize });
  }

  useEffect(() => {
    if (nextRow.current === null) return;
    const links = ref.current?.querySelectorAll<HTMLAnchorElement>(".r-archive-list > a, .r-search-result");
    const target = links?.[nextRow.current];
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: "start", behavior: "instant" });
    nextRow.current = null;
  }, [editionLimit, resultLimit, ref]);

  const more = (count: number, limit: number, label: string) => {
    if (count <= limit) return null;
    const extra = Math.min(count - limit, pageSize);
    return (
      <div className="r-archive-more">
        <button
          className="r-button"
          onClick={showMore}
          aria-label={t(`${label}，再显示 ${extra} 条`, `${label}, show ${extra} more`)}
        >
          {label}
          <ArrowDown aria-hidden="true" />
        </button>
        <span aria-hidden="true">
          {limit} / {count}
        </span>
      </div>
    );
  };

  return (
    <section
      ref={ref}
      id="archive"
      tabIndex={-1}
      className="r-archive"
      aria-busy={term ? !searchIndex && !searchError : manifestState === "loading"}
      aria-labelledby="r-archive-title"
      onKeyDown={(event) => {
        enterTarget.current = event.key === "Enter" || event.key === " " ? event.target : null;
      }}
      onPointerDown={() => {
        enterTarget.current = null;
      }}
    >
      <header className="r-archive-heading r-section-heading">
        <div>
          <h2 id="r-archive-title">{t("往期简报", "Past editions")}</h2>
          {manifestState === "ready" && (
            <span>{t(`${issues.length} 期归档`, `${issues.length} edition${issues.length === 1 ? "" : "s"}`)}</span>
          )}
        </div>
        {months.length > 0 && (
          <label className="r-month">
            <CalendarBlank aria-hidden="true" />
            <span className="r-sr-only">{t("按月份筛选简报和新闻", "Filter editions and stories by month")}</span>
            <select
              value={month}
              onChange={(event) => update({ month: event.target.value, editionLimit: initialEditions, resultLimit: pageSize })}
            >
              <option value="">{t("全部月份", "All months")}</option>
              {months.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
            <CaretDown aria-hidden="true" />
          </label>
        )}
      </header>
      {manifestState !== "ready" && (
        <p className="r-result-count" role="status">
          {manifestState === "error" ? (
            <>
              {t(
                "归档目录暂时无法读取，当前简报仍可阅读。",
                "The archive list could not be loaded. You can still read this edition."
              )}
              {retryManifest && (
                <button className="r-button" onClick={retryManifest}>
                  {t("重试归档目录", "Retry archive list")}
                </button>
              )}
            </>
          ) : (
            t("正在读取归档目录…", "Loading archive list…")
          )}
        </p>
      )}
      <div className="r-search" role="search" aria-labelledby="r-archive-title">
        <MagnifyingGlass aria-hidden="true" />
        <input
          ref={input}
          type="search"
          value={draft ?? query}
          aria-controls="r-archive-entries"
          enterKeyHint="search"
          autoCapitalize="none"
          spellCheck={false}
          aria-label={t("搜索游戏、平台或事件", "Search games, platforms or events")}
          placeholder={t("搜索游戏、平台或事件", "Search past stories")}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || draft !== null) return;
            if (event.key === "Escape" && query) {
              event.preventDefault();
              clearSearch();
            } else if (event.key === "Enter" && term && results.length) {
              event.preventDefault();
              const first = ref.current?.querySelector<HTMLAnchorElement>(".r-search-result");
              first?.focus({ preventScroll: true });
              first?.scrollIntoView?.({ block: "start", behavior: "instant" });
            }
          }}
          onFocus={requestSearch}
          onCompositionStart={(event) => setDraft(event.currentTarget.value)}
          onCompositionEnd={(event) => commitQuery(event.currentTarget.value)}
          onChange={(event) => {
            requestSearch();
            if (draft !== null || (event.nativeEvent as InputEvent).isComposing) setDraft(event.target.value);
            else commitQuery(event.target.value);
          }}
        />
        {(draft ?? query) && (
          <button type="button" aria-label={t("清除搜索", "Clear search")} onClick={clearSearch}>
            <X aria-hidden="true" />
          </button>
        )}
      </div>
      <div id="r-archive-entries">
        {term ? (
          <div className="r-search-results">
            <p className="r-result-count" role="status">
              {searchError
                ? t("搜索暂时不可用。", "Search is temporarily unavailable.")
                : !searchIndex
                  ? t("正在读取搜索索引…", "Loading search…")
                  : !searchIndex.entries.length
                    ? t("索引中暂无可用记录。", "No indexed stories are available.")
                    : !results.length
                      ? t("没有匹配的新闻。", "No matching stories.")
                      : t(
                          `找到 ${results.length} 条新闻`,
                          `${results.length} matching ${results.length === 1 ? "story" : "stories"}`
                        )}
              {searchIndex && results.length > resultLimit && <span>{t(`已显示 ${resultLimit} 条`, `${resultLimit} shown`)}</span>}
            </p>
            {searchError && (
              <button className="r-button" onClick={retrySearch}>
                {t("重新加载", "Retry")}
              </button>
            )}
            {searchIndex && !results.length && (
              <button type="button" className="r-archive-action" onClick={clearSearch}>
                {t("清空关键词，浏览往期", "Clear search and browse editions")}
              </button>
            )}
            {results.slice(0, resultLimit).map((item) => {
              const matched = matchingField(item, term, english);
              const uncertain = item.factStatus === "unconfirmed" || item.section === "rumors";
              const provisional = !english && item.titleStatus === "provisional_translation" && !item.headline.includes("暂译");
              return (
                <a
                  key={`${item.editionId}-${item.entryId}`}
                  className="r-search-result"
                  onClick={savePosition}
                  href={readingHref(item.editionId, item.entryId, english)}
                >
                  <span className="r-archive-meta">
                    <time dateTime={item.date}>{item.date}</time>
                    <span>NO.{String(item.issueNumber).padStart(3, "0")}</span>
                    <small className={uncertain ? "r-warning" : undefined}>
                      {item.section === "rumors" && item.factStatus !== "unconfirmed" && t("传闻 · ", "Rumor · ")}
                      {readingStatus(item.factStatus, english)}
                    </small>
                    {provisional && <small className="r-warning">暂译</small>}
                    {item.tracking && <small>{t("持续跟踪", "Tracking")}</small>}
                  </span>
                  <div>
                    <h3>{highlight(item.headline, term)}</h3>
                    <p>{highlight(item.summary, term)}</p>
                    {matched && (
                      <small>
                        {matched.label} · {highlight(matched.value, term)}
                      </small>
                    )}
                  </div>
                  <ArrowRight aria-hidden="true" />
                </a>
              );
            })}
            {more(results.length, resultLimit, t("显示更多结果", "Show more results"))}
          </div>
        ) : (
          <>
            <div className="r-archive-list">
              {issues.slice(0, editionLimit).map((item) => (
                <a
                  href={readingHref(item.id, undefined, english)}
                  onClick={savePosition}
                  className={item.id === editionId ? "is-current" : ""}
                  key={item.id}
                  aria-current={item.id === editionId ? "page" : undefined}
                >
                  <span className="r-archive-meta">
                    <time dateTime={item.date}>{item.date}</time>
                    <span>NO.{String(item.issueNumber).padStart(3, "0")}</span>
                    {item.id === editionId && <small>{t("当前阅读", "Reading")}</small>}
                  </span>
                  <strong>
                    <Headline text={item.archiveTitle || t("本期简报", "Edition")} period />
                  </strong>
                  <ArrowRight aria-hidden="true" />
                </a>
              ))}
            </div>
            {manifestState === "ready" && !issues.length && (
              <p className="r-result-count" role="status">
                {month
                  ? t("此月暂无可读简报，请选择其他月份。", "No editions available for this month. Choose a different month.")
                  : t("暂无归档简报。", "No archived editions yet.")}
              </p>
            )}
            {more(issues.length, editionLimit, t("浏览更多期次", "More editions"))}
          </>
        )}
        {month &&
          (term ? Boolean(searchIndex?.entries.length) && !results.length : manifestState === "ready" && !issues.length) && (
            <button
              className="r-archive-action"
              onClick={() => {
                update({ month: "", editionLimit: initialEditions, resultLimit: pageSize });
                input.current?.focus();
              }}
            >
              {t("查看全部月份", "Show all months")}
            </button>
          )}
      </div>
    </section>
  );
}
