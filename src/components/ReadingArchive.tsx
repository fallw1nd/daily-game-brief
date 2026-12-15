import { useEffect, useMemo, useRef, useState, type MouseEvent, type RefObject } from "react";
import { ArrowDown, ArrowRight, ArrowUp, CalendarBlank, CaretDown, MagnifyingGlass, X } from "@phosphor-icons/react";
import { initialEditions, pageSize, readArchiveFilters, writeArchiveFilters, type ArchiveFilters } from "../lib/archive-location";
import { archiveEditionHint, archiveEditionQuery } from "../lib/archive-lookup";
import { primaryClick, readingRowShift } from "../lib/reader-location";
import { searchKeyword } from "../lib/catchup";
import { normalizeArchiveText, searchArchiveEntries } from "../lib/brief";
import { editionsNewestFirst } from "../lib/edition-order";
import { listHeadline } from "../press/typography";
import { Headline } from "../press/News";
import { useSectionPosition } from "../press/useSectionPosition";
import { readingHref, readingStatus } from "../lib/reading";
import type { BriefManifestItem, BriefSearchEntry, BriefSearchIndex } from "../types";

interface ArchiveProps {
  ref: RefObject<HTMLElement | null>;
  english: boolean;
  editionId: string;
  editions: BriefManifestItem[];
  canonicalEditions?: BriefManifestItem[];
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
const words = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined, { granularity: "word" }) : undefined;
const sentences = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined, { granularity: "sentence" }) : undefined;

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

// Excerpt only when the summary is the reason for the match. A line clamp
// would hide late matches. Keep the original spelling and whole words.
function excerpt(text: string, term: string, english: boolean) {
  const context = english ? 78 : 32;
  if (!words || text.length <= context + term.length) return text;
  const folded = normalizeArchiveText(text);
  const at = folded.indexOf(term);
  const offsets = originalOffsets(text, folded);
  const start = offsets[at]?.start ?? at;
  const end = offsets[at + term.length - 1]?.end ?? at + term.length;
  const length = context + end - start;
  const sentence = sentences?.segment(text).containing(start);
  if (sentence && sentence.segment.length <= length && sentence.index + sentence.segment.length >= end) {
    return sentence.segment.trim();
  }
  const left = Math.max(0, Math.min(start - context / 2, text.length - length));
  const parts = words.segment(text);
  let from = parts.containing(left)?.index ?? 0;
  const open = text.lastIndexOf("《", from);
  if (open > text.lastIndexOf("》", from) && from - open < 16) from = open;
  const last = parts.containing(left + length - 1);
  const to = last ? last.index + last.segment.length : text.length;
  return (from > 0 ? "…" : "") + text.slice(from, to).trim() + (to < text.length ? "…" : "");
}

function preview(item: BriefSearchEntry, keyword: ReturnType<typeof searchKeyword>, english: boolean, text: string) {
  const match = (text: string) => keyword.spelling(normalizeArchiveText(text));
  const headline = match(text);
  if (headline) return { title: highlight(text, headline) };

  // Prefer the direct field over repeating a whole paragraph. Show one
  // reason for a hit even if the term occurs on several platforms.
  const field = (label: string, value?: string) => {
    const term = value && match(value);
    if (value && term) return <small>{label} · {highlight(value, term)}</small>;
  };
  const name = english ? "Title" : "名称";
  const detail =
    field(name, item.titleZhCn) ??
    field(name, item.titleEn) ??
    field(english ? "Platform" : "平台", item.platforms.find(match)) ??
    field(english ? "Region" : "地区", item.region);
  if (detail) return { title: text, detail };
  const term = match(item.summary);
  if (term) return { title: text, detail: <p>{highlight(excerpt(item.summary, term, english), term)}</p> };

  // Only a reviewed topic alias matched. Mark the actual published name,
  // never substitute the query into an archived headline.
  const subject = (!english && item.titleZhCn) || item.titleEn;
  if (subject) {
    const actual = normalizeArchiveText(subject);
    if (normalizeArchiveText(text).includes(actual)) return { title: highlight(text, actual) };
    return { title: text, detail: <small>{name} · <mark>{subject}</mark></small> };
  }
  return { title: text };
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
  canonicalEditions,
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
  const reference = lookup ?? archiveEditionHint(term);
  const searching = Boolean(term) && lookup === undefined;
  const keyword = useMemo(() => searchKeyword(term), [term]);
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
  const matchingEditions = useMemo<(BriefManifestItem & { chineseOnly?: boolean })[]>(() => {
    if (reference === undefined) return searching ? [] : editions;
    const matches = (item: BriefManifestItem) => typeof reference === "number"
      ? item.issueNumber === reference
      : item.date === reference || item.date.slice(5) === reference;
    const available = editions.filter(matches);
    // Only a requested date or issue can reveal untranslated editions.
    // Keep English links for every available issue, including AM/PM pairs.
    if (!english || !canonicalEditions) return available;
    const translated = new Set(available.map((item) => item.id));
    const originals = canonicalEditions
      .filter((item) => matches(item) && !translated.has(item.id))
      .map((item) => ({ ...item, chineseOnly: true }));
    return originals.length ? editionsNewestFirst([...available, ...originals]) : available;
  }, [canonicalEditions, editions, english, reference, searching]);
  const issues = useMemo(
    () => (month ? matchingEditions.filter((item) => item.date.startsWith(month)) : matchingEditions),
    [matchingEditions, month]
  );
  const count = results.length + issues.length;
  const allMonthsCount = matchingStories.length + matchingEditions.length;
  // A short date or number can match both sources. Keep the working rows
  // usable while the other source arrives, or retry just what failed.
  const needIssues = !searching || reference !== undefined;
  const listFailed = needIssues && manifestState === "error";
  const indexFailed = searching && searchError;
  const waitingForList = needIssues && manifestState === "loading";
  const waitingForIndex = searching && !searchIndex && !searchError;
  const failed = listFailed || indexFailed;
  const loading = waitingForList || waitingForIndex;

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

  function savePosition(event: MouseEvent<HTMLAnchorElement>, story = false) {
    const row = event.currentTarget;
    // Firefox can report a click count of 1 for Enter on a link after a pointer action.
    const keyboard = event.detail === 0 || enterTarget.current === row;
    enterTarget.current = null;
    if (!primaryClick(event)) return;
    if (story) onRead?.(event);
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

  function showMore(event: MouseEvent<HTMLButtonElement>, stories: boolean) {
    if (event.detail === 0 || enterTarget.current === event.currentTarget) {
      nextRow.current = stories ? Math.min(issues.length, editionLimit) + resultLimit : editionLimit;
    }
    enterTarget.current = null;
    update(stories ? { resultLimit: resultLimit + pageSize } : { editionLimit: editionLimit + pageSize });
  }

  function focusRow(index: number) {
    const links = ref.current?.querySelectorAll<HTMLAnchorElement>(".r-archive-list > a, .r-search-result");
    const target = links?.[index];
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: "start", behavior: "instant" });
  }

  function focusMatch() {
    if (count) focusRow(0);
    else ref.current?.querySelector<HTMLButtonElement>(".r-archive-action, .r-archive-retry")?.focus();
  }

  useEffect(() => {
    if (loading && !issues.length) return;
    if (pendingEnter.current === search && (document.activeElement === input.current || document.activeElement === ref.current)) {
      focusMatch();
    } else if (nextRow.current !== null) {
      focusRow(nextRow.current);
    }
    pendingEnter.current = null;
    nextRow.current = null;
  }, [search, failed, loading, issues.length]);

  function retry(event?: MouseEvent<HTMLButtonElement>) {
    // Keep focus while the button disappears without reopening a soft keyboard.
    ref.current?.focus({ preventScroll: true });
    if (!event || event.detail === 0 || enterTarget.current === event.currentTarget) pendingEnter.current = search;
    if (indexFailed) retrySearch();
    if (listFailed) retryManifest?.();
  }

  function more(kind: "stories" | "editions") {
    const stories = kind === "stories";
    const count = stories ? results.length : issues.length;
    const limit = stories ? resultLimit : editionLimit;
    const label = stories ? t("显示更多结果", "Show more results") : t("浏览更多期次", "More editions");
    if (count <= limit) return null;
    const extra = Math.min(count - limit, pageSize);
    return (
      <div className="r-archive-more">
        <button
          className="r-button"
          onClick={(event) => showMore(event, stories)}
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
  }

  function countLabel(editions: number, stories: number) {
    return [
      editions && t(`${editions} 期`, `${editions} ${editions === 1 ? "edition" : "editions"}`),
      stories && t(`${stories} 条新闻`, `${stories} ${stories === 1 ? "story" : "stories"}`),
    ].filter(Boolean).join(" · ");
  }

  function status() {
    if (failed) {
      const notice = listFailed && indexFailed
        ? t("归档目录和新闻搜索暂时不可用。", "Edition list and story search unavailable.")
        : listFailed
          ? t("归档目录暂时无法读取。", "The archive list could not be loaded.")
          : t("新闻搜索暂时不可用。", "Story search is temporarily unavailable.");
      return count ? countLabel(issues.length, results.length) + " · " + notice : notice;
    }
    if (loading && !count) {
      return waitingForIndex
        ? t("正在搜索…", "Searching…")
        : t("正在读取归档目录…", "Loading archive list…");
    }
    if (count) return term ? countLabel(issues.length, results.length) : null;
    if (searching && !searchIndex?.entries.length)
      return t("暂无可搜索的新闻。", "No indexed stories are available.");
    if (monthMissing && manifestState === "ready")
      return t("此月暂无可读简报。", "No editions available for this month.");
    if (month && allMonthsCount > 0 && term)
      return matchingStories.length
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
  const allLabel = countLabel(matchingEditions.length, matchingStories.length);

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
          {!term && count > 0 && manifestState === "ready" && <span>{countLabel(issues.length, 0)}</span>}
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
              if (waitingForList || (waitingForIndex && !count)) {
                pendingEnter.current = search;
                if (waitingForIndex) requestSearch();
              } else if (failed && !count) retry();
              else focusMatch();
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
        {failed && (indexFailed || retryManifest) && (
          <button type="button" className="r-button r-archive-retry" onClick={retry}>
            {indexFailed ? t("重新加载", "Retry") : t("重试归档目录", "Retry archive list")}
          </button>
        )}
        {issues.length > 0 && (
          <>
            <div className="r-archive-list">
              {issues.slice(0, editionLimit).map((item) => (
                <a
                  href={item.id === editionId ? "#content" : readingHref(item.id, undefined, english && !item.chineseOnly)}
                  hrefLang={item.chineseOnly ? "zh-CN" : undefined}
                  onClick={item.id === editionId ? undefined : savePosition}
                  className={item.id === editionId ? "is-current" : ""}
                  key={item.id}
                  aria-current={item.id === editionId ? "page" : undefined}
                >
                  <span className="r-archive-meta">
                    <time dateTime={item.date}>{item.date}</time>
                    <span>NO.{String(item.issueNumber).padStart(3, "0")}</span>
                    {item.chineseOnly && <small className="r-original-link">Read in Chinese</small>}
                    {item.id === editionId && <small>{t("当前阅读", "Reading")}</small>}
                  </span>
                  <strong lang={item.chineseOnly ? "zh-CN" : undefined}>
                    <Headline text={item.archiveTitle || t("本期简报", "Edition")} period />
                  </strong>
                  {item.id === editionId ? <ArrowUp aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
                </a>
              ))}
            </div>
            {more("editions")}
          </>
        )}
        {searching && (
          <div className="r-search-results">
            {results.slice(0, resultLimit).map((item) => {
              const text = listHeadline(item, english, item.editionId);
              const { title, detail } = preview(item, keyword, english, text);
              const uncertain = item.factStatus === "unconfirmed" || item.section === "rumors";
              const provisional = !english && item.titleStatus === "provisional_translation" && !text.includes("暂译");
              return (
                <a
                  key={`${item.editionId}-${item.entryId}`}
                  className="r-search-result"
                  aria-haspopup={onRead ? "dialog" : undefined}
                  onClick={(event) => savePosition(event, true)}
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
                    <h3>{title}</h3>
                    {detail}
                  </div>
                  <ArrowRight aria-hidden="true" />
                </a>
              );
            })}
            {more("stories")}
          </div>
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
                ? t(`查看全部月份的 ${allLabel}`, `See ${allLabel} across all months`)
                : t("查看全部月份", "Show all months")}
          </button>
        )}
      </div>
    </section>
  );
}
