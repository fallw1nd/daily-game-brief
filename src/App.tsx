import "./classic-fonts.css";
import "./styles.css";
import "./locale.css";
import { classicEditionHref, useClassicPosition } from "./components/ClassicNavigation";
import { ClassicTopbar, useClassicTheme, type ClassicAccent as Accent } from "./components/ClassicTopbar";
import type { Theme } from "./lib/reading-preferences";
import { useCalendarFocus } from "./lib/calendar-focus";
import { CalendarFocusControl } from "./components/CalendarFocusControl";
import { calendarTitle } from "./lib/calendar-title";
import { editionsNewestFirst } from "./lib/edition-order";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ChatsCircle,
  CheckCircle,
  GameController,
  PlayCircle,
  WarningCircle,
} from "@phosphor-icons/react";
import { ClassicArchive } from "./components/ClassicArchive";
import { useArchiveData } from "./lib/useArchiveData";
import { EditionPager } from "./components/EditionPager";
import { LoadingPage } from "./components/EditionLoading";
import {
  loadArchivedEdition,
} from "./data/briefLoader";
import { loadLatestEdition } from "./data/classicLoader";
import { sourceReport as offlineReport } from "./data/brief";
import {
  entriesForSection,
} from "./lib/brief";
import { useEditorialMotion } from "./lib/useEditorialMotion";
import type {
  BriefEdition,
  BriefEntry,
  BriefManifest,
  BriefManifestItem,
  BriefSearchIndex,
  EditionPeriod,
  FactStatus,
  ImageAsset,
  SectionKey,
  SourceLink,
  UpcomingEntry,
} from "./types";

type AppProps = {
  initialEdition?: BriefEdition;
  initialManifest?: BriefManifest | null;
  initialSearchIndex?: BriefSearchIndex | null;
  initialTheme?: Theme;
  initialAccent?: Accent;
  initialQuery?: string;
};

const statusLabels: Record<FactStatus, string> = {
  official: "官方",
  multi_source_verified: "多源核实",
  media_report: "媒体报道",
  media_relay_official: "媒体转述官方",
  unconfirmed: "未经证实",
};

const titleStatusLabels = {
  official_simplified: "官方简中",
  official_traditional: "官方繁中",
  common_translation: "常用译名",
  provisional_translation: "暂译（非官方）",
  unavailable: "暂无官方中文名",
};

const sourceKindLabels = { primary: "一手", secondary: "补充", discovery: "线索" };

const periodLabels: Record<EditionPeriod, { edition: string; english: string; nextTime: string; nextEdition: string }> = {
  am: { edition: "早报", english: "MORNING", nextTime: "今日 17:00", nextEdition: "游戏晚报" },
  pm: { edition: "晚报", english: "EVENING", nextTime: "明日 10:10", nextEdition: "游戏早报" },
  daily: { edition: "日报", english: "DAILY", nextTime: "明日 12:00", nextEdition: "游戏日报" },
};

const storySectionDefinitions: Array<{
  id: string;
  label: string;
  title: string;
  section: SectionKey;
  note?: string;
}> = [
  { id: "releases", label: "发售", title: "今日发售与新上线", section: "releases" },
  { id: "reviews", label: "评分", title: "新游戏评分", section: "reviews" },
  { id: "news", label: "新闻", title: "热点新闻", section: "news" },
  { id: "industry", label: "产业", title: "公司与产业动向", section: "industry" },
  { id: "features", label: "深读", title: "深度文章与专访", section: "features" },
  { id: "rumors", label: "传闻", title: "泄漏、爆料与传闻", section: "rumors" },
  {
    id: "observations",
    label: "观察",
    title: "延伸观察",
    section: "observations",
    note: "补遗与跨窗口观察单独列示，不计入本轮新增。",
  },
];

const storyTitle = (entry: BriefEntry) =>
  entry.title.title_zh_cn ? "《" + entry.title.title_zh_cn + "》" : entry.title.title_en;

const archivePeriodLabel = (period: EditionPeriod) => periodLabels[period].edition;
const archiveEditionTitle = (item: BriefManifestItem) =>
  item.archiveTitle?.trim() || `${archivePeriodLabel(item.period)}｜本期简报`;

function resolveMediaUrl(url: string): string {
  if (/^(https?:|data:|blob:)/.test(url)) return url;
  return import.meta.env.BASE_URL + url.replace(/^\/+/, "");
}

const editionHref = (editionId: string, entryId?: string) => classicEditionHref(false, editionId, entryId);

function EditorialImage({
  asset,
  kind,
  presentation = kind === "cover" ? "cover" : "standard",
  title,
  unavailableNote,
  eager = false,
}: {
  asset?: ImageAsset;
  kind: "editorial" | "cover";
  presentation?: "lead" | "feature" | "standard" | "cover";
  title: string;
  unavailableNote?: string;
  eager?: boolean;
}) {
  const fallback = import.meta.env.BASE_URL +
    (kind === "cover" ? "media/fallback/cover.svg" : "media/fallback/editorial.svg");
  const requested = asset?.url ? resolveMediaUrl(asset.url) : fallback;
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [requested]);
  const isPlaceholder = !asset || asset.placeholder === true || failed;

  return (
    <figure
      className={`media-slot media-slot--${kind} media-slot--role-${presentation} ${isPlaceholder ? "media-slot--placeholder" : ""} media-slot--aspect-${
        asset?.aspect ?? (kind === "cover" ? "portrait" : "landscape")
      }`}
    >
      <span className="media-slot__visual">
        <img
          src={failed ? fallback : requested}
          alt={isPlaceholder ? title + "：暂无可核实配图" : asset.alt}
          loading={eager ? "eager" : "lazy"}
          fetchPriority={eager ? "high" : "auto"}
          onError={() => setFailed(true)}
        />
        {isPlaceholder && (
          <span className="media-pending" title={unavailableNote}>
            暂无可核实配图
          </span>
        )}
      </span>
      {!isPlaceholder && kind === "editorial" && (
        <figcaption>
          <span>{asset.credit}</span>
          <a href={asset.sourceUrl} target="_blank" rel="noreferrer">
            图源<ArrowUpRight aria-hidden="true" />
          </a>
        </figcaption>
      )}
    </figure>
  );
}

function StatusMark({ status, timeStatus }: { status: FactStatus; timeStatus: BriefEntry["time_status"] }) {
  const uncertain = status === "unconfirmed" || timeStatus !== "verified";
  return (
    <span className={"status-mark " + (uncertain ? "status-mark--warning" : "")}>
      {uncertain
        ? <WarningCircle weight="fill" aria-hidden="true" />
        : <CheckCircle weight="fill" aria-hidden="true" />}
      {statusLabels[status]}
      {timeStatus === "date_only" && " / 仅核日期"}
      {timeStatus === "time_unverified" && " / 时间待核"}
    </span>
  );
}
function PendingMark({ tracking }: Pick<BriefEntry, "tracking">) {
  if (tracking !== true) return null;
  return <span className="pending-mark">{"\u4ecd\u5f85\u786e\u8ba4"}</span>;
}

function SourceLinks({ sources }: { sources: SourceLink[] }) {
  return (
    <div className="source-list">
      {sources.map((source) => (
        <a key={source.kind + source.url} href={source.url} target="_blank" rel="noreferrer">
          <span>{sourceKindLabels[source.kind]}</span>
          {source.label}
          <ArrowUpRight aria-hidden="true" />
        </a>
      ))}
    </div>
  );
}

function StoryIdentity({ entry }: { entry: BriefEntry }) {
  return (
    <div className="story-identity">
      <strong className="story-identity__primary">{storyTitle(entry)}</strong>
      <div className="story-identity__meta">
        {entry.title.title_zh_cn && <span>{entry.title.title_en}</span>}
        <span>{titleStatusLabels[entry.title.title_zh_status]}</span>
      </div>
    </div>
  );
}

function LeadStory({ entry }: { entry: BriefEntry }) {
  return (
    <article className="lead-story" id={"lead-" + entry.id}>
      <EditorialImage
        asset={entry.images?.[0]}
        kind="editorial"
        presentation="lead"
        title={storyTitle(entry)}
        unavailableNote={entry.imageNote}
        eager
      />
      <div className="lead-story__body">
        <div className="story-kicker">
          <time>{entry.beijingTime}</time>
          <PendingMark tracking={entry.tracking} />
          <StatusMark status={entry.fact_status} timeStatus={entry.time_status} />
        </div>
        <StoryIdentity entry={entry} />
        <h2>{entry.headline}</h2>
        <p>{entry.summary}</p>
        <a className="read-link" href={"#" + entry.id}>
          阅读核验记录<ArrowRight aria-hidden="true" />
        </a>
      </div>
    </article>
  );
}

function FocusItem({ entry, rank }: { entry: BriefEntry; rank: number }) {
  return (
    <a className="focus-item" href={"#" + entry.id}>
      <span className="focus-item__rank">{String(rank).padStart(2, "0")}</span>
      <span className="focus-item__copy">
        <small>{storyTitle(entry)}</small>
        <strong>{entry.headline}</strong>
        <span className="focus-item__state">
          <PendingMark tracking={entry.tracking} />
          <span>{statusLabels[entry.fact_status]}</span>
        </span>
      </span>
    </a>
  );
}

function StoryRow({ entry, index }: { entry: BriefEntry; index: number }) {
  return (
    <article className="story-row reveal-row" id={entry.id}>
      <span className="story-row__number">{String(index + 1).padStart(2, "0")}</span>
      <div className="story-row__body">
        <div className="story-kicker">
          <time>{entry.beijingTime}</time><span>{entry.timeNote}</span>
        </div>
        <StoryIdentity entry={entry} />
        <h3>{entry.headline}</h3>
        <p className="story-summary">{entry.summary}</p>
        <div className="story-facts">
          <PendingMark tracking={entry.tracking} />
          <StatusMark status={entry.fact_status} timeStatus={entry.time_status} />
          <span>{entry.platforms.join(" / ")}</span>
          <span>{entry.region}</span>
          {entry.releaseType && <span>{entry.releaseType}</span>}
        </div>
      </div>
      <aside className="story-row__support">
        <EditorialImage
          asset={entry.images?.[0]}
          kind="editorial"
          presentation={index === 0 ? "feature" : "standard"}
          title={storyTitle(entry)}
          unavailableNote={entry.imageNote}
        />
        <div className="story-row__evidence">
          <SourceLinks sources={entry.sources} />
          <details>
            <summary>核验说明</summary>
            <p>{entry.verification}</p>
          </details>
        </div>
      </aside>
    </article>
  );
}

function SectionHeader({ number, title, count, id }: { number: string; title: string; count: number; id: string }) {
  return (
    <header className="section-header">
      <span>{number}</span>
      <h2 id={id}>{title}</h2>
      <small>{String(count).padStart(2, "0")} ITEMS</small>
    </header>
  );
}

function StorySection({ id, number, title, entries, note }: { id: string; number: string; title: string; entries: BriefEntry[]; note?: string }) {
  return (
    <section className="editorial-section" id={id} aria-labelledby={id + "-title"}>
      <SectionHeader number={number} title={title} count={entries.length} id={id + "-title"} />
      {note && <p className="section-note">{note}</p>}
      <div className="story-list">
        {entries.map((entry, index) => <StoryRow key={entry.id} entry={entry} index={index} />)}
      </div>
    </section>
  );
}

export function UpcomingItem({ item, variants }: { item: UpcomingEntry; variants: UpcomingEntry[] }) {
  const name = calendarTitle(item.title);
  const title = name.primary;
  return (
    <article className="upcoming-item">
      <EditorialImage asset={item.cover} kind="cover" presentation="cover" title={title} unavailableNote={item.coverNote} />
      <div className="upcoming-item__body">
        <time>{item.date}</time>
        <h3>{title}</h3>
        {name.original && <p lang="en">{name.original}</p>}
        {variants.length > 1 && <p>同游戏同日安排，按平台保留来源</p>}{variants.map(variant => <div className="calendar-platform-record" key={variant.id} data-calendar-record={variant.id}><div><span>{variant.platforms.join(" / ")}</span><span>{variant.releaseType}</span><span>{variant.region}</span></div>
        <a href={variant.source.url} target="_blank" rel="noreferrer">{variant.source.label}<ArrowUpRight aria-hidden="true" /></a></div>)}
      </div>
    </article>
  );
}

function uniqueEntries(entries: Array<BriefEntry | undefined>): BriefEntry[] {
  const seen = new Set<string>();
  return entries.filter((entry): entry is BriefEntry => {
    if (!entry || seen.has(entry.id)) return false;
    seen.add(entry.id);
    return true;
  });
}

function App(props: AppProps = {}) {
  const [edition, setEdition] = useState(props.initialEdition);
  const [notice, setNotice] = useState("");
  const [failed, setFailed] = useState(false);
  const archive = useArchiveData({
    english: false, editionId: edition?.id, injected: Boolean(props.initialEdition),
    initialManifest: props.initialManifest, initialSearchIndex: props.initialSearchIndex,
    searchOnOpen: Boolean((props.initialQuery ?? new URLSearchParams(window.location.search).get("q"))?.trim()),
  });

  useEffect(() => {
    if (props.initialEdition) return;
    const controller = new AbortController();
    const { signal } = controller;
    const requestedId = new URLSearchParams(window.location.search).get("edition");
    // Resolve the article independently of the optional indexes. The embedded
    // legacy issue is only for a failed home request, never a pinned URL.
    void (async () => {
      if (requestedId !== null) {
        const archived = await loadArchivedEdition(requestedId, signal);
        if (!signal.aborted) setEdition(archived);
        return;
      }
      const latest = await loadLatestEdition(signal);
      if (signal.aborted) return;
      if (latest.source === "fallback") {
        setNotice("暂时无法读取最新一期，当前显示 " + latest.edition.date + " 的离线存档。");
        setEdition({ ...latest.edition, sourceReport: offlineReport });
      } else setEdition(latest.edition);
    })().catch(() => { if (!signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [props.initialEdition]);

  if (failed) return <div className="site-shell"><main className="classic-failure" role="alert">
    <h1>暂时无法打开这份简报</h1>
    <button onClick={() => window.location.reload()}>重试</button>
    <a href={classicEditionHref(false)}>返回最新一期</a>
  </main></div>;
  if (!edition) return <LoadingPage />;
  return <ClassicEdition {...props} edition={edition} notice={notice} archive={archive} />;
}

interface ClassicEditionProps extends AppProps {
  edition: BriefEdition;
  notice: string;
  archive: ReturnType<typeof useArchiveData>;
}

function ClassicEdition({
  edition, notice, archive, initialTheme, initialAccent, initialQuery
}: ClassicEditionProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const preferences = useClassicTheme(initialTheme, initialAccent);
  const { manifest, searchIndex } = archive;
  const calendarFocus = useCalendarFocus(edition?.upcoming ?? [], edition?.id, manifest?.latest);
  const calendarGroups = calendarFocus.cards;

  const sourceReport = edition.sourceReport;
  const period = periodLabels[edition.period];
  const visibleStorySections = storySectionDefinitions.map((definition) => ({ ...definition, entries: entriesForSection(edition.entries, definition.section) })).filter((section) => section.entries.length > 0).map((section, index) => ({ ...section, number: String(index + 2).padStart(2, "0") }));
  let nextSectionNumber = visibleStorySections.length + 2;
  const upcomingNumber = String(nextSectionNumber).padStart(2, "0");
  if (edition.upcoming.length > 0) nextSectionNumber += 1;
  const sourceReportNumber = String(nextSectionNumber).padStart(2, "0");
  const archiveNumber = String(nextSectionNumber + (sourceReport ? 1 : 0)).padStart(2, "0");
  const sectionsByKey = Object.fromEntries(visibleStorySections.map((section) => [section.section, section.entries])) as Partial<Record<SectionKey, BriefEntry[]>>;
  const featured = entriesForSection(edition.entries, "focus");
  const focusEntries = uniqueEntries([...featured, ...(sectionsByKey.news ?? []), ...(sectionsByKey.releases ?? []), ...(sectionsByKey.industry ?? []), ...(sectionsByKey.reviews ?? []), ...edition.entries]).slice(0, 5);
  const manifestEdition = manifest?.editions.find((item) => item.id === edition.id);
  const archiveEditions = useMemo(() => editionsNewestFirst(manifest?.editions ?? []), [manifest]);
  const manifestIndex = archiveEditions.findIndex((item) => item.id === edition.id);
  const previousManifestEdition = manifestIndex >= 0 ? archiveEditions[manifestIndex + 1] : undefined;
  const nextManifestEdition = manifestIndex > 0 ? archiveEditions[manifestIndex - 1] : undefined;
  const pageTitle = edition.archiveTitle?.trim() || manifestEdition?.archiveTitle?.trim() || `${period.edition}｜${focusEntries[0]?.headline ?? "本期简报"}`;
  const directoryItems = [...visibleStorySections.map((section) => ({ number: section.number, label: section.label, count: section.entries.length, href: "#" + section.id })), ...(edition.upcoming.length > 0 ? [{ number: upcomingNumber, label: "日历", count: edition.upcoming.length, href: "#upcoming" }] : [])];
  const pager = manifestIndex >= 0 && <EditionPager ariaLabel="简报期次导航" previousLabel="上一期" nextLabel="下一期" previousBoundary="已是最早一期" nextBoundary="已是最新一期" previous={previousManifestEdition ? { href: editionHref(previousManifestEdition.id), issue: "NO." + String(previousManifestEdition.issueNumber).padStart(3, "0") + " · " + archivePeriodLabel(previousManifestEdition.period), title: archiveEditionTitle(previousManifestEdition) } : undefined} next={nextManifestEdition ? { href: editionHref(nextManifestEdition.id), issue: "NO." + String(nextManifestEdition.issueNumber).padStart(3, "0") + " · " + archivePeriodLabel(nextManifestEdition.period), title: archiveEditionTitle(nextManifestEdition) } : undefined} />;
  const footerCadence = edition.period === "daily" ? "每天一期，整理值得核验的游戏行业动态。" : "每天两次，整理值得核验的游戏行业动态。";
  const footerSchedule = edition.period === "daily" ? "北京时间 12:00 更新" : "北京时间 10:10 / 17:00 更新";

  useClassicPosition(edition);
  useEditorialMotion(rootRef, edition.id);

  return (
    <div className="site-shell" data-theme={preferences.theme} data-accent={preferences.accent} ref={rootRef}>
      <a className="skip-link" href="#today">跳到今日简报</a>
      <ClassicTopbar {...preferences} edition={edition} period={period.english} />
      <main id="top">
        {notice && <p role="status" className="classic-notice">{notice}</p>}
        <section className="edition-masthead" aria-labelledby="page-title"><div className="edition-masthead__title masthead-reveal"><span>DAILY EDITION</span><h1 id="page-title">{pageTitle}</h1><p>{edition.date.replaceAll("-", ".")} / 北京时间</p></div><dl className="edition-facts masthead-reveal" aria-label="本期基础信息"><div><dt>信息窗口</dt><dd>{edition.windowStart} → {edition.windowEnd}</dd></div><div><dt>计划运行</dt><dd>{edition.plannedAt}</dd></div><div><dt>实际生成</dt><dd>{edition.generatedAt}</dd></div><div><dt>下一期</dt><dd>{edition.nextEditionAt || period.nextTime}</dd></div></dl></section>
        <section className="lead-desk masthead-reveal" id="today" aria-labelledby="lead-title"><header className="desk-label"><span>01</span><h2 id="lead-title">今日重点</h2><small>EDITOR'S ORDER</small></header>{focusEntries[0] ? <div className="lead-grid"><LeadStory entry={focusEntries[0]} /><div className="focus-list">{focusEntries.slice(1).map((entry, index) => <FocusItem key={entry.id} entry={entry} rank={index + 2} />)}</div></div> : <p className="empty-line">本期暂无重点条目。</p>}</section>
        {directoryItems.length > 0 && <div className="edition-directory" aria-label="本期非空栏目">{directoryItems.map((item) => <a key={item.href} href={item.href}><span>{item.number}</span><strong>{item.label}</strong><small>{String(item.count).padStart(2, "0")}</small></a>)}</div>}
        <div className="edition-content" id="content">
          {visibleStorySections.map((section) => <StorySection key={section.id} id={section.id} number={section.number} title={section.title} entries={section.entries} note={section.note} />)}
          {edition.upcoming.length > 0 && <section className="editorial-section upcoming-section" id="upcoming" aria-labelledby="upcoming-title"><SectionHeader number={upcomingNumber} title="未来15天发售" count={calendarGroups.length} id="upcoming-title" /><CalendarFocusControl focus={calendarFocus} /><div className="upcoming-grid">{calendarGroups.map(({ item, variants }) => <UpcomingItem key={item.id} item={item} variants={variants} />)}</div>{pager}</section>}{!edition.upcoming.length && pager}
          {sourceReport && <section className="editorial-section source-report" id="source-report" aria-labelledby="source-report-title"><SectionHeader number={sourceReportNumber} title="检索记录" count={sourceReport.checked.length} id="source-report-title" /><div><section><h3>已检查</h3><p>{sourceReport.checked.join(" / ")}</p></section><section><h3>访问受限</h3><p>{sourceReport.limited.join(" / ") || "无"}</p></section><p>{sourceReport.note}</p></div></section>}
        </div>
        <ClassicArchive
          archive={archive} editionId={edition.id} sectionNumber={archiveNumber} editions={archiveEditions}
          title={archiveEditionTitle} period={archivePeriodLabel} status={statusLabels} initialQuery={initialQuery}
        />
      </main>
      <footer className="site-footer"><div className="footer-identity"><div className="brand"><span>游戏圈动态</span><small>DAILY GAME BRIEF</small></div><p>{footerCadence}</p></div><div className="footer-meta"><span>编辑与维护</span><strong>Fallw1nd-津秋</strong><small>{footerSchedule}</small></div><div className="footer-metrics" aria-label="简报归档规模"><span><strong>{manifest?.editions.length ?? "-"}</strong> 期归档</span><span><strong>{searchIndex?.entries.length ?? "-"}</strong> 条新闻可检索</span></div><div className="footer-links"><a href="https://space.bilibili.com/11108421" target="_blank" rel="noreferrer"><PlayCircle aria-hidden="true" /><span>B站</span></a><span><ChatsCircle aria-hidden="true" />微信公众号：芳墨集</span><a href="https://xiaoheihe.cn/app/user/profile/16936553" target="_blank" rel="noreferrer"><GameController aria-hidden="true" /><span>小黑盒</span></a></div></footer>
    </div>
  );
}

export default App;
