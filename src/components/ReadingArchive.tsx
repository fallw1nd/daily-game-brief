import { useEffect, useMemo, useRef, useState, type MouseEvent, type RefObject } from "react";
import { ArrowDown, ArrowRight, ArrowUp, CalendarBlank, CaretDown, MagnifyingGlass, X } from "@phosphor-icons/react";
import { initialEditions, pageSize, readArchiveFilters, writeArchiveFilters, type ArchiveFilters } from "../lib/archive-location";
import { archiveEditionQuery } from "../lib/archive-lookup";
import { primaryClick, readingRowShift } from "../lib/reader-location";
import { normalizeArchiveText, searchArchiveEntries } from "../lib/brief";
import { Headline } from "../press/News";
import { useSectionPosition } from "../press/useSectionPosition";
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
  onRead?: (event: MouseEvent<HTMLAnchorElement>) => void;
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

function keepTop(element: HTMLElement, top: number) {
  const shift = readingRowShift(element, top);
  if (Math.abs(shift) > 1) window.scrollTo({ top: window.scrollY + shift, behavior: "instant" });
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
  onRead,
}: ArchiveProps) {
  const t = (zh: string, en: string) => (english ? en : zh);
  const input = useRef<HTMLInputElement>(null);
  const positionSection = useSectionPosition();
  const nextRow = useRef<number | null>(null);
  const pendingEnter = useRef<string | null>(null);
  const enterTarget = useRef<EventTarget | null>(null);
  const filters = readArchiveFilters(search);
  const { query, month, editionLimit, resultLimit } = filters;
  const [draft, setDraft] = useState<string | null>(null);
  const term = normalizeArchiveText(query).trim();
  const lookup = archiveEditionQuery(term);
  const searching = Boolean(term) && lookup === undefined;
  const { months, monthMissing } = useMemo(() => {
    // During a catalogue outage a published localised index can still filter stories.
    const source = manifestState === "ready" ? editions : (searchIndex?.entries ?? editions);
    const months = [...new Set(source.map((item) => item.date.slice(0, 7)))];
    const monthMissing = Boolean(month && !months.includes(month));
    if (monthMissing) months.unshift(month);
    return { months, monthMissing };
  }, [editions, manifestState, month, searchIndex]);

  // Search once across all months so the empty state can offer a real result.
  const matchingStories = useMemo(
    () => (searching && searchIndex ? searchArchiveEntries(searchIndex.entries, term) : []),
    [searching, searchIndex, term]
  );
  const results = useMemo(
    () => (month ? matchingStories.filter((item) => item.date.startsWith(month)) : matchingStories),
    [matchingStories, month]
  );
  const matchingEditions = useMemo(
    () => lookup === undefined ? editions : editions.filter((item) => item.date === lookup || item.issueNumber === lookup),
    [editions, lookup]
  );
  const issues = useMemo(
    () => (month ? matchingEditions.filter((item) => item.date.startsWith(month)) : matchingEditions),
    [matchingEditions, month]
  );
  const count = searching ? results.length : issues.length;
  const allMonthsCount = searching ? matchingStories.length : matchingEditions.length;
  const failed = searching ? searchError : manifestState === "error";
  const loading = searching ? !searchIndex && !searchError : manifestState === "loading";

  function update(changes: Partial<ArchiveFilters>) {
    const url = writeArchiveFilters(new URL(window.location.href), { ...filters, ...changes });
    window.history.replaceState({ ...window.history.state, readingSearch: null }, "", url);
    onLocationChange(url.search);
  }

  function commitQuery(value: string) {
    pendingEnter.current = null;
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
    if (!primaryClick(event)) return;
    if (searching) onRead?.(event);
    // An in-place reader owns its own history and focus. Only a full page
    // navigation needs a restoration bookmark on the outgoing entry.
    if (event.defaultPrevented) return;
    const readingSearch = { search, href: row.href, top: row.getBoundingClientRect().top, keyboard };
    window.history.replaceState({ ...window.history.state, readingSearch }, "");
  }

  // A saved position bypasses the page's initial anchor scroll. Even a failed
  // request or a removed row must land in the archive, with a usable way out.
  useEffect(() => {
    const saved = window.history.state?.readingSearch;
    const archive = ref.current;
    if (!archive || archive.closest("[hidden]")) return;
    if (!saved) {
      // WebKit does not anchor the active input when the weekly issue above
      // finishes loading. Hold its current position only until the next gesture.
      const field = input.current;
      if (!field || document.activeElement !== field) return;
      const top = field.getBoundingClientRect().top;
      if (top < 0 || top >= window.innerHeight) return;
      return positionSection("archive", () => {
        if (document.activeElement === field) keepTop(field, top);
      });
    }
    if (saved.search !== search || !Number.isFinite(saved.top) || typeof saved.href !== "string") {
      // A previous reader stored only the query and document Y position.
      // Never apply that offset to a different edition or a shorter result set.
      if (window.location.hash !== "#archive") return;
      window.history.replaceState({ ...window.history.state, readingSearch: null }, "");
      return positionSection("archive");
    }
    const row = Array.from(archive.querySelectorAll("a")).find((link) => link.href === saved.href);
    let restored = false;
    return positionSection("archive", () => {
      if (!restored) {
        if (window.history.state?.readingSearch?.href !== saved.href) return;
        if (saved.keyboard && !loading) {
          const retry = archive.querySelector<HTMLButtonElement>(".r-archive-retry");
          (row ?? retry ?? input.current)?.focus({ preventScroll: true });
        }
        if (!failed && !loading) {
          window.history.replaceState({ ...window.history.state, readingSearch: null }, "");
        }
        restored = true;
      }
      if (!row) {
        archive.scrollIntoView?.({ block: "start", behavior: "instant" });
      } else if (row.isConnected) {
        keepTop(row, saved.top);
      }
    });
  }, [failed, loading, positionSection, ref, search]);

  function showMore(event: MouseEvent<HTMLButtonElement>) {
    const limit = searching ? resultLimit : editionLimit;
    if (event.detail === 0 || enterTarget.current === event.currentTarget) nextRow.current = limit;
    enterTarget.current = null;
    update(searching ? { resultLimit: limit + pageSize } : { editionLimit: limit + pageSize });
  }

  function focusRow(index: number) {
    const links = ref.current?.querySelectorAll<HTMLAnchorElement>(".r-archive-list > a, .r-search-result");
    const target = links?.[index];
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: "start", behavior: "instant" });
  }

  useEffect(() => {
    if (loading) return;
    if (pendingEnter.current === search && document.activeElement === input.current) {
      if (failed) ref.current?.querySelector<HTMLButtonElement>(".r-archive-retry")?.focus();
      else focusRow(0);
    } else if (nextRow.current !== null) {
      focusRow(nextRow.current);
    }
    pendingEnter.current = null;
    nextRow.current = null;
  }, [search, failed, loading]);

  function retry() {
    // Keep a keyboard user's place while the temporary retry button disappears.
    (searching ? input.current : ref.current)?.focus({ preventScroll: true });
    if (searching) retrySearch();
    else retryManifest?.();
  }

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

  function countLabel(total: number) {
    return searching
      ? t(`${total} 条新闻`, `${total} ${total === 1 ? "story" : "stories"}`)
      : t(`${total} 期`, `${total} ${total === 1 ? "edition" : "editions"}`);
  }

  function status() {
    if (failed) {
      return searching
        ? t("搜索暂时不可用。", "Search is temporarily unavailable.")
        : t("归档目录暂时无法读取。", "The archive list could not be loaded.");
    }
    if (loading) {
      return searching
        ? t("正在搜索…", "Searching…")
        : t("正在读取归档目录…", "Loading archive list…");
    }
    if (count) return term ? countLabel(count) : null;
    if (searching && !searchIndex?.entries.length)
      return t("暂无可搜索的新闻。", "No indexed stories are available.");
    if (monthMissing && manifestState === "ready")
      return t("此月暂无可读简报。", "No editions available for this month.");
    if (month && allMonthsCount > 0 && term)
      return searching
        ? t("本月没有匹配的新闻。", "No matching stories this month.")
        : t("本月没有匹配的期次。", "No matching editions this month.");
    if (searching) return t("没有匹配的新闻。", "No matching stories.");
    if (term) return t("没有匹配的期次。", "No matching editions.");
    return t("暂无归档简报。", "No archived editions yet.");
  }

  const message = status();
  const emptyMonth = Boolean(month) && !count && !failed && !loading;
  const canBroaden = emptyMonth && allMonthsCount > 0;
  const canReset = emptyMonth && !allMonthsCount && monthMissing && manifestState === "ready" && editions.length > 0;

  return (
    <section
      ref={ref}
      id="archive"
      tabIndex={-1}
      className="r-archive"
      aria-busy={loading}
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
          {!term && count > 0 && manifestState === "ready" && <span>{countLabel(count)}</span>}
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
          aria-label={t("搜索游戏、平台、事件、日期或期号", "Search by game, platform, event, date or issue number")}
          placeholder={t("游戏、平台、日期或期号", "Game, date or issue no.")}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || draft !== null) return;
            if (event.key === "Escape" && query) {
              event.preventDefault();
              clearSearch();
            } else if (event.key === "Enter" && term) {
              event.preventDefault();
              if (loading) {
                pendingEnter.current = search;
                if (searching) requestSearch();
              } else if (failed) retry();
              else if (count) focusRow(0);
              else ref.current?.querySelector<HTMLButtonElement>(".r-archive-action")?.focus();
            }
          }}
          onBlur={() => {
            pendingEnter.current = null;
          }}
          onCompositionStart={(event) => {
            pendingEnter.current = null;
            setDraft(event.currentTarget.value);
          }}
          onCompositionEnd={(event) => commitQuery(event.currentTarget.value)}
          onChange={(event) => {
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
        <p className="r-result-count" role="status">{message}</p>
        {failed && (searching || retryManifest) && (
          <button type="button" className="r-button r-archive-retry" onClick={retry}>
            {searching ? t("重新加载", "Retry") : t("重试归档目录", "Retry archive list")}
          </button>
        )}
        {searching ? (
          <div className="r-search-results">
            {results.slice(0, resultLimit).map((item) => {
              const matched = matchingField(item, term, english);
              const uncertain = item.factStatus === "unconfirmed" || item.section === "rumors";
              const provisional = !english && item.titleStatus === "provisional_translation" && !item.headline.includes("暂译");
              return (
                <a
                  key={`${item.editionId}-${item.entryId}`}
                  className="r-search-result"
                  aria-haspopup={onRead ? "dialog" : undefined}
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
                  href={item.id === editionId ? "#content" : readingHref(item.id, undefined, english)}
                  onClick={item.id === editionId ? undefined : savePosition}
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
                  {item.id === editionId ? <ArrowUp aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
                </a>
              ))}
            </div>
            {more(issues.length, editionLimit, t("浏览更多期次", "More editions"))}
          </>
        )}
        {(canBroaden || canReset) && (
          <button
            type="button"
            className="r-archive-action"
            onClick={() => {
              nextRow.current = 0;
              update({ month: "", query: canReset ? "" : query, editionLimit: initialEditions, resultLimit: pageSize });
            }}
          >
            {canReset
              ? t("浏览全部往期", "Browse all editions")
              : term
                ? t(`查看全部月份的 ${countLabel(allMonthsCount)}`, `See ${countLabel(allMonthsCount)} across all months`)
                : t("查看全部月份", "Show all months")}
          </button>
        )}
      </div>
    </section>
  );
}
