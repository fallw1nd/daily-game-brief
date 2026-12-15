import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, CaretDown, MagnifyingGlass } from "@phosphor-icons/react";
import { searchArchiveEntries } from "../lib/brief";
import type { useArchiveData } from "../lib/useArchiveData";
import type { BriefManifestItem, EditionPeriod, FactStatus } from "../types";
import { classicEditionHref } from "./ClassicNavigation";

const issueLabel = (number: number) => "NO." + String(number).padStart(3, "0");
const initialIssues = 5;
const pageSize = 100;

interface Props {
  english?: boolean;
  editionId: string;
  sectionNumber: string;
  editions: BriefManifestItem[];
  title: (item: BriefManifestItem) => string;
  period: (period: EditionPeriod) => string;
  status: Record<FactStatus, string>;
  archive: ReturnType<typeof useArchiveData>;
  initialQuery?: string;
}

export function ClassicArchive({
  archive,
  editionId,
  sectionNumber,
  editions,
  title,
  period,
  status,
  english = false,
  initialQuery,
}: Props) {
  const t = (zh: string, en: string) => (english ? en : zh);
  const { manifestState, archiveRef, requestSearch, retryManifest, searchIndex, searchError, retrySearch } = archive;
  const [expanded, setExpanded] = useState(false);
  const [limit, setLimit] = useState(pageSize);
  const [query, setQuery] = useState(() => initialQuery ?? new URLSearchParams(window.location.search).get("q") ?? "");
  const [draft, setDraft] = useState<string | null>(null);
  function commitQuery(value: string) {
    if (value.trim()) requestSearch();
    setDraft(null);
    setQuery(value);
    setLimit(pageSize);
  }
  const term = query.trim();
  const results = useMemo(() => searchArchiveEntries(searchIndex?.entries ?? [], term), [searchIndex, term]);
  const counts = useMemo(() => {
    const byId = new Map<string, number>();
    for (const { editionId } of searchIndex?.entries ?? []) byId.set(editionId, (byId.get(editionId) ?? 0) + 1);
    return byId;
  }, [searchIndex]);
  const visible = expanded ? editions : editions.slice(0, initialIssues);
  const hidden = editions.length - initialIssues;
  const nextRow = useRef<{ list: string; index: number } | null>(null);
  useLayoutEffect(() => {
    // Both "more" controls insert rows before the focused button. Continue at
    // the first new link, including when the button disappears on the last page.
    if (!nextRow.current) return;
    const { list, index } = nextRow.current;
    nextRow.current = null;
    archiveRef.current?.querySelectorAll<HTMLAnchorElement>("#" + list + " > a")[index]?.focus();
  }, [limit, expanded, archiveRef]);

  return (
    <section className="archive-section" id="archive" aria-labelledby="archive-title" ref={archiveRef}>
      <header>
        <span>{sectionNumber}</span>
        <div>
          <h2 id="archive-title">{t("往期简报", "Brief archive")}</h2>
          {manifestState === "error" ? (
            <button className="archive-retry" onClick={retryManifest}>
              {t("重试归档目录", "Retry archive")}
            </button>
          ) : (
            <p>
              {manifestState === "ready"
                ? t("已归档" + editions.length + " 期", editions.length + " English editions")
                : t("正在读取归档清单。", "Loading archive…")}
            </p>
          )}
        </div>
        <label className="search-field">
          <span>{t("搜索所有期次的游戏、平台或事件", "Search games, platforms or events across English editions")}</span>
          <div>
            <MagnifyingGlass aria-hidden="true" />
            <input
              type="search"
              value={draft ?? query}
              placeholder={t("输入新闻关键词", "Search the archive")}
              onCompositionStart={(event) => setDraft(event.currentTarget.value)}
              onCompositionEnd={(event) => commitQuery(event.currentTarget.value)}
              onChange={(event) => {
                if (draft !== null || (event.nativeEvent as InputEvent).isComposing) setDraft(event.target.value);
                else commitQuery(event.target.value);
              }}
            />
          </div>
        </label>
      </header>
      {term && !searchIndex && (
        <div className="archive-status" role="status">
          {searchError ? (
            <button className="archive-retry" onClick={retrySearch}>
              {t("搜索暂时不可用，重试", "Search unavailable. Retry")}
            </button>
          ) : (
            t("正在搜索…", "Searching…")
          )}
        </div>
      )}
      {term && searchIndex && (
        <section className="archive-search" aria-labelledby="archive-search-title">
          <header className="archive-subhead">
            <h3 id="archive-search-title">{t("新闻搜索结果", "Search results")}</h3>
            <span role="status">
              {results.length}
              {t(" 条匹配", results.length === 1 ? " match" : " matches")}
            </span>
          </header>
          <div className="archive-search-results" id="archive-search-results">
            {results.slice(0, limit).map((item) => (
              <a key={item.editionId + "/" + item.entryId} href={classicEditionHref(english, item.editionId, item.entryId)}>
                <span className="archive-result__issue">
                  {issueLabel(item.issueNumber)}
                  <small>
                    {item.date} · {period(item.period)}
                  </small>
                </span>
                <span className="archive-result__copy">
                  <small>{english ? item.titleEn : item.titleZhCn || item.titleEn}</small>
                  <strong>{item.headline}</strong>
                  {item.tracking && <span className="pending-mark">{t("仍待确认", "Tracking")}</span>}
                  <span className="archive-result__summary">{item.summary}</span>
                </span>
                <span className="archive-result__action">
                  <small>{status[item.factStatus]}</small>
                  <span>
                    {t("打开原文", "Open edition")}
                    <ArrowUpRight aria-hidden="true" />
                  </span>
                </span>
              </a>
            ))}
            {!results.length && (
              <p className="empty-line">
                {searchIndex.entries.length
                  ? t("所有已归档简报中均无匹配条目。", "No matching stories.")
                  : t("暂无可检索的新闻。", "No stories are available for search.")}
              </p>
            )}
          </div>
          {limit < results.length && (
            <button
              className="archive-toggle interaction-state"
              aria-controls="archive-search-results"
              onClick={() => {
                nextRow.current = { list: "archive-search-results", index: limit };
                setLimit((value) => value + pageSize);
              }}
            >
              <span>
                {t("更多结果", "More results")} · {limit} / {results.length}
              </span>
              <CaretDown aria-hidden="true" />
            </button>
          )}
        </section>
      )}
      <section className="archive-editions" aria-labelledby="archive-editions-title">
        <header className="archive-subhead">
          <h3 id="archive-editions-title">{t("全部期次", "All editions")}</h3>
          {manifestState === "ready" && <span>{editions.length} EDITIONS</span>}
        </header>
        <div className="archive-edition-list" id="archive-edition-list">
          {visible.map((item) => {
            const current = item.id === editionId;
            const count = counts.get(item.id);
            return (
              <a
                key={item.id}
                className={current ? "is-current" : ""}
                href={classicEditionHref(english, item.id)}
                aria-current={current ? "page" : undefined}
              >
                <span>{issueLabel(item.issueNumber)}</span>
                <time dateTime={item.date}>{item.date}</time>
                <strong>{title(item)}</strong>
                <small>
                  {count !== undefined && count + t(" 条新闻 · ", count === 1 ? " story · " : " stories · ")}
                  {item.generatedAt}
                </small>
                <span>
                  {current ? t("当前阅读", "Reading now") : t("打开本期", "Open edition")}
                  <ArrowRight aria-hidden="true" />
                </span>
              </a>
            );
          })}
          {manifestState === "ready" && !editions.length && (
            <p className="empty-line">{t("尚无可用归档。", "No editions available.")}</p>
          )}
        </div>
        {hidden > 0 && (
          <button
            className="archive-toggle interaction-state"
            aria-expanded={expanded}
            aria-controls="archive-edition-list"
            onClick={() => {
              if (!expanded) nextRow.current = { list: "archive-edition-list", index: initialIssues };
              setExpanded((value) => !value);
            }}
          >
            <span>
              {expanded
                ? t("收起，仅看最新5期", "Collapse to the latest 5 editions")
                : t("展开其余" + hidden + "期", "Show " + hidden + " more editions")}
            </span>
            <CaretDown aria-hidden="true" />
          </button>
        )}
      </section>
    </section>
  );
}
