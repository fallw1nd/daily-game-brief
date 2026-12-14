import "./classic-fonts.css";
import "./styles.css";
import "./locale.css";
import { classicEditionHref, useClassicPosition, classicLanguageHref } from "./components/ClassicNavigation";
import { ClassicTopbar, classicAccent, useClassicTheme } from "./components/ClassicTopbar";
import { storedTheme } from "./lib/reading-preferences";
import { useCalendarFocus } from "./lib/calendar-focus";
import { CalendarFocusControl } from "./components/CalendarFocusControl";
import { editionsNewestFirst } from "./lib/edition-order";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle,
  WarningCircle,
} from "@phosphor-icons/react";
import { ClassicArchive } from "./components/ClassicArchive";
import { useArchiveData } from "./lib/useArchiveData";
import { EditionPager } from "./components/EditionPager";
import { LoadingPage } from "./components/EditionLoading";
import { readEdition } from "./lib/reader-edition";
import { entriesForSection } from "./lib/brief";
import { useEditorialMotion } from "./lib/useEditorialMotion";
import type {
  BriefEdition,
  BriefEntry,
  EditionPeriod,
  EnglishLocaleIndex,
  FactStatus,
  ImageAsset,
  SectionKey,
  SourceLink,
  UpcomingEntry,
} from "./types";

const statusLabels: Record<FactStatus, string> = {
  official: "Official",
  multi_source_verified: "Multi-source verified",
  media_report: "Media report",
  media_relay_official: "Media relay of official statement",
  unconfirmed: "Unconfirmed",
};

const sourceKindLabels = { primary: "Primary", secondary: "Secondary", discovery: "Discovery" };

const periodLabels: Record<EditionPeriod, { edition: string; short: string; nextTime: string; nextEdition: string; archive: string }> = {
  am: { edition: "Morning Brief", short: "MORNING", nextTime: "Today 17:00", nextEdition: "Evening Brief", archive: "Morning" },
  pm: { edition: "Evening Brief", short: "EVENING", nextTime: "Tomorrow 10:10", nextEdition: "Morning Brief", archive: "Evening" },
  daily: { edition: "Daily Brief", short: "DAILY", nextTime: "Tomorrow 12:00", nextEdition: "Daily Brief", archive: "Daily" },
};

const storySectionDefinitions: Array<{
  id: string;
  label: string;
  title: string;
  section: SectionKey;
  note?: string;
}> = [
  { id: "releases", label: "Releases", title: "Releases and launches", section: "releases" },
  { id: "reviews", label: "Reviews", title: "New game reviews", section: "reviews" },
  { id: "news", label: "News", title: "News", section: "news" },
  { id: "industry", label: "Industry", title: "Companies and industry", section: "industry" },
  { id: "features", label: "Features", title: "Features and interviews", section: "features" },
  { id: "rumors", label: "Rumors", title: "Leaks and rumors", section: "rumors" },
  {
    id: "observations",
    label: "Further",
    title: "Further observations",
    section: "observations",
    note: "Supplements and cross-window observations are listed separately and are not counted as new items for this edition.",
  },
];

function storyTitle(entry: BriefEntry): string { return entry.title.title_en; }
function periodArchiveLabel(period: EditionPeriod): string { return periodLabels[period].archive; }
function resolveMediaUrl(url: string): string { if (/^(https?:|data:|blob:)/.test(url)) return url; return import.meta.env.BASE_URL + url.replace(/^\/+/, ""); }
const editionHref = (editionId: string, entryId?: string) => classicEditionHref(true, editionId, entryId);
function uniqueEntries(entries: Array<BriefEntry | undefined>): BriefEntry[] { const seen = new Set<string>(); return entries.filter((entry): entry is BriefEntry => { if (!entry || seen.has(entry.id)) return false; seen.add(entry.id); return true; }); }

function EditorialImage({ asset, kind, presentation = kind === "cover" ? "cover" : "standard", title, unavailableNote, eager = false }: { asset?: ImageAsset; kind: "editorial" | "cover"; presentation?: "lead" | "feature" | "standard" | "cover"; title: string; unavailableNote?: string; eager?: boolean; }) {
  const fallback = import.meta.env.BASE_URL + (kind === "cover" ? "media/fallback/cover.svg" : "media/fallback/editorial.svg");
  const requested = asset?.url ? resolveMediaUrl(asset.url) : fallback;
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [requested]);
  const isPlaceholder = !asset || asset.placeholder === true || failed;
  return <figure className={`media-slot media-slot--${kind} media-slot--role-${presentation} ${isPlaceholder ? "media-slot--placeholder" : ""} media-slot--aspect-${asset?.aspect ?? (kind === "cover" ? "portrait" : "landscape")}`}><span className="media-slot__visual"><img src={failed ? fallback : requested} alt={isPlaceholder ? `${title}: no verified image available` : asset.alt} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : "auto"} onError={() => setFailed(true)} />{isPlaceholder && <span className="media-pending" title={unavailableNote}>No verified image</span>}</span>{!isPlaceholder && kind === "editorial" && <figcaption><span>{asset.credit}</span><a href={asset.sourceUrl} target="_blank" rel="noreferrer">Image source<ArrowUpRight aria-hidden="true" /></a></figcaption>}</figure>;
}

function StatusMark({ status, timeStatus }: { status: FactStatus; timeStatus: BriefEntry["time_status"] }) { const uncertain = status === "unconfirmed" || timeStatus !== "verified"; return <span className={"status-mark " + (uncertain ? "status-mark--warning" : "")}>{uncertain ? <WarningCircle weight="fill" aria-hidden="true" /> : <CheckCircle weight="fill" aria-hidden="true" />}{statusLabels[status]}{timeStatus === "date_only" && " / Date only"}{timeStatus === "time_unverified" && " / Time unverified"}</span>; }
function PendingMark({ tracking }: Pick<BriefEntry, "tracking">) { return tracking === true ? <span className="pending-mark">Tracking</span> : null; }
function SourceLinks({ sources }: { sources: SourceLink[] }) { return <div className="source-list">{sources.map((source) => <a key={source.kind + source.url} href={source.url} target="_blank" rel="noreferrer"><span>{sourceKindLabels[source.kind]}</span>{source.label}<ArrowUpRight aria-hidden="true" /></a>)}</div>; }
function StoryIdentity({ entry }: { entry: BriefEntry }) { return <div className="story-identity"><strong className="story-identity__primary">{storyTitle(entry)}</strong></div>; }
function LeadStory({ entry }: { entry: BriefEntry }) { return <article className="lead-story" id={"lead-" + entry.id}><EditorialImage asset={entry.images?.[0]} kind="editorial" presentation="lead" title={storyTitle(entry)} unavailableNote={entry.imageNote} eager /><div className="lead-story__body"><div className="story-kicker"><time>{entry.beijingTime}</time><PendingMark tracking={entry.tracking} /><StatusMark status={entry.fact_status} timeStatus={entry.time_status} /></div><StoryIdentity entry={entry} /><h2>{entry.headline}</h2><p>{entry.summary}</p><a className="read-link" href={"#" + entry.id}>Read verification record<ArrowRight aria-hidden="true" /></a></div></article>; }
function FocusItem({ entry, rank }: { entry: BriefEntry; rank: number }) { return <a className="focus-item" href={"#" + entry.id}><span className="focus-item__rank">{String(rank).padStart(2, "0")}</span><span className="focus-item__copy"><small>{storyTitle(entry)}</small><strong>{entry.headline}</strong><span className="focus-item__state"><PendingMark tracking={entry.tracking} /><span>{statusLabels[entry.fact_status]}</span></span></span></a>; }
function StoryRow({ entry, index }: { entry: BriefEntry; index: number }) { return <article className="story-row reveal-row" id={entry.id}><span className="story-row__number">{String(index + 1).padStart(2, "0")}</span><div className="story-row__body"><div className="story-kicker"><time>{entry.beijingTime}</time><span>{entry.timeNote}</span></div><StoryIdentity entry={entry} /><h3>{entry.headline}</h3><p className="story-summary">{entry.summary}</p><div className="story-facts"><PendingMark tracking={entry.tracking} /><StatusMark status={entry.fact_status} timeStatus={entry.time_status} /><span>{entry.platforms.join(" / ")}</span><span>{entry.region}</span>{entry.releaseType && <span>{entry.releaseType}</span>}</div></div><aside className="story-row__support"><EditorialImage asset={entry.images?.[0]} kind="editorial" presentation={index === 0 ? "feature" : "standard"} title={storyTitle(entry)} unavailableNote={entry.imageNote} /><div className="story-row__evidence"><SourceLinks sources={entry.sources} /><details><summary>Verification</summary><p>{entry.verification}</p></details></div></aside></article>; }
function SectionHeader({ number, title, count, id }: { number: string; title: string; count: number; id: string }) { return <header className="section-header"><span>{number}</span><h2 id={id}>{title}</h2><small>{String(count).padStart(2, "0")} ITEMS</small></header>; }
function StorySection({ id, number, title, entries, note }: { id: string; number: string; title: string; entries: BriefEntry[]; note?: string; }) { return <section className="editorial-section" id={id} aria-labelledby={id + "-title"}><SectionHeader number={number} title={title} count={entries.length} id={id + "-title"} />{note && <p className="section-note">{note}</p>}<div className="story-list">{entries.map((entry, index) => <StoryRow key={entry.id} entry={entry} index={index} />)}</div></section>; }
export function UpcomingItem({ item, variants }: { item: UpcomingEntry; variants: UpcomingEntry[] }) { const title = item.title.title_en; return <article className="upcoming-item"><EditorialImage asset={item.cover} kind="cover" presentation="cover" title={title} unavailableNote={item.coverNote} /><div className="upcoming-item__body"><time>{item.date}</time><h3>{title}</h3>{variants.length > 1 && <p>Same game and date; platform sources retained</p>}{variants.map(variant => <div className="calendar-platform-record" key={variant.id} data-calendar-record={variant.id}><div><span>{variant.platforms.join(" / ")}</span><span>{variant.releaseType}</span><span>{variant.region}</span></div><a href={variant.source.url} target="_blank" rel="noreferrer">{variant.source.label}<ArrowUpRight aria-hidden="true" /></a></div>)}</div></article>; }

function EnglishUnavailable({ message }: { message: string }) {
  return (
    <div className="site-shell" data-theme={storedTheme()} data-accent={classicAccent()}>
      <main id="top" className="classic-failure" role="alert">
        <h1>English version unavailable</h1>
        <p>{message}</p>
        <button onClick={() => window.location.reload()}>Try again</button>
        <a href={classicLanguageHref(window.location.href, false)}>Read in Chinese<ArrowRight aria-hidden="true" /></a>
      </main>
    </div>
  );
}

export default function EnglishApp() {
  const rootRef = useRef<HTMLDivElement>(null);
  const preferences = useClassicTheme();
  const [edition, setEdition] = useState<BriefEdition | null>(null);
  const archive = useArchiveData({
    english: true, editionId: edition?.id, searchOnOpen: Boolean(new URLSearchParams(window.location.search).get("q")?.trim()),
  });
  const { manifest, searchIndex } = archive;
  const [localeIndex, setLocaleIndex] = useState<EnglishLocaleIndex | null>(null);
  const calendarFocus = useCalendarFocus(edition?.upcoming ?? [], edition?.id, manifest?.latest);
  const calendarGroups = calendarFocus.cards;
  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const requested = new URLSearchParams(window.location.search).get("edition");
    void readEdition(requested, true, signal, ({ index }) => setLocaleIndex(index))
      .then((value) => { if (!signal.aborted) setEdition(value); })
      .catch((error) => {
        if (!signal.aborted) setLoadError(error instanceof Error ? error.message : "The English edition could not be loaded.");
      });
    return () => controller.abort();
  }, []);

  const englishArchiveTitles = useMemo(() => { const result = new Map<string, string>(); for (const item of localeIndex?.editions ?? []) if (item.status === "available") result.set(item.editionId, item.archiveTitle); return result; }, [localeIndex]);
  const archiveEditions = useMemo(() => editionsNewestFirst(manifest?.editions ?? []).filter((item) => englishArchiveTitles.has(item.id)), [manifest, englishArchiveTitles]);
  useClassicPosition(edition);
  useEditorialMotion(rootRef, edition?.id);
  if (loadError) return <EnglishUnavailable message={loadError} />;
  if (!edition) return <LoadingPage english />;

  const period = periodLabels[edition.period];
  const visibleStorySections = storySectionDefinitions.map((definition) => ({ ...definition, entries: entriesForSection(edition.entries, definition.section) })).filter((section) => section.entries.length > 0).map((section, index) => ({ ...section, number: String(index + 2).padStart(2, "0") }));
  let nextSectionNumber = visibleStorySections.length + 2;
  const upcomingNumber = String(nextSectionNumber).padStart(2, "0"); if (edition.upcoming.length > 0) nextSectionNumber += 1;
  const sourceReportNumber = String(nextSectionNumber).padStart(2, "0"); if (edition.sourceReport) nextSectionNumber += 1;
  const archiveNumber = String(nextSectionNumber).padStart(2, "0");
  const sectionsByKey = Object.fromEntries(visibleStorySections.map((section) => [section.section, section.entries])) as Partial<Record<SectionKey, BriefEntry[]>>;
  const featured = entriesForSection(edition.entries, "focus");
  const focusEntries = uniqueEntries([...featured, ...(sectionsByKey.news ?? []), ...(sectionsByKey.releases ?? []), ...(sectionsByKey.industry ?? []), ...(sectionsByKey.reviews ?? []), ...edition.entries]).slice(0, 5);
  const directoryItems = [...visibleStorySections.map((section) => ({ number: section.number, label: section.label, count: section.entries.length, href: "#" + section.id })), ...(edition.upcoming.length > 0 ? [{ number: upcomingNumber, label: "Calendar", count: edition.upcoming.length, href: "#upcoming" }] : [])];
  const englishEditionIndex = archiveEditions.findIndex((item) => item.id === edition.id);
  const previousEnglishEdition = englishEditionIndex >= 0 ? archiveEditions[englishEditionIndex + 1] : undefined;
  const nextEnglishEdition = englishEditionIndex > 0 ? archiveEditions[englishEditionIndex - 1] : undefined;
  const pager = englishEditionIndex >= 0 && <EditionPager ariaLabel="Edition navigation" previousLabel="Previous edition" nextLabel="Next edition" previousBoundary="First available edition" nextBoundary="Latest available edition" previous={previousEnglishEdition ? { href: editionHref(previousEnglishEdition.id), issue: "NO." + String(previousEnglishEdition.issueNumber).padStart(3, "0") + " · " + periodArchiveLabel(previousEnglishEdition.period), title: englishArchiveTitles.get(previousEnglishEdition.id) ?? "English edition" } : undefined} next={nextEnglishEdition ? { href: editionHref(nextEnglishEdition.id), issue: "NO." + String(nextEnglishEdition.issueNumber).padStart(3, "0") + " · " + periodArchiveLabel(nextEnglishEdition.period), title: englishArchiveTitles.get(nextEnglishEdition.id) ?? "English edition" } : undefined} />;
  const footerCadence = edition.period === "daily" ? "One evidence-checked video-game industry brief each day." : "Twice-daily, evidence-checked video-game industry news.";
  const footerSchedule = edition.period === "daily" ? "Updated at 12:00 Beijing Time" : "Updated at 10:10 / 17:00 Beijing Time";

  return <div className="site-shell" data-theme={preferences.theme} data-accent={preferences.accent} ref={rootRef}>
    <a className="skip-link" href="#today">Skip to today&apos;s brief</a>
    <ClassicTopbar {...preferences} edition={edition} period={period.short} english />
    <main id="top"><section className="edition-masthead" aria-labelledby="page-title"><div className="edition-masthead__title masthead-reveal"><span>DAILY EDITION</span><h1 id="page-title">{edition.archiveTitle || period.edition}</h1><p>{edition.date.replaceAll("-", ".")} / Beijing Time</p></div><dl className="edition-facts masthead-reveal" aria-label="Edition information"><div><dt>Window</dt><dd>{edition.windowStart} → {edition.windowEnd}</dd></div><div><dt>Scheduled</dt><dd>{edition.plannedAt}</dd></div><div><dt>Generated</dt><dd>{edition.generatedAt}</dd></div><div><dt>Next edition</dt><dd>{edition.nextEditionAt || period.nextTime}</dd></div></dl></section>
      <section className="lead-desk masthead-reveal" id="today" aria-labelledby="lead-title"><header className="desk-label"><span>01</span><h2 id="lead-title">Today&apos;s focus</h2><small>EDITOR&apos;S ORDER</small></header>{focusEntries[0] ? <div className="lead-grid"><LeadStory entry={focusEntries[0]} /><div className="focus-list">{focusEntries.slice(1).map((entry, index) => <FocusItem key={entry.id} entry={entry} rank={index + 2} />)}</div></div> : <p className="empty-line">No focus item in this edition.</p>}</section>
      {directoryItems.length > 0 && <div className="edition-directory" aria-label="Non-empty sections">{directoryItems.map((item) => <a key={item.href} href={item.href}><span>{item.number}</span><strong>{item.label}</strong><small>{String(item.count).padStart(2, "0")}</small></a>)}</div>}
      <div className="edition-content" id="content">{visibleStorySections.map((section) => <StorySection key={section.id} id={section.id} number={section.number} title={section.title} entries={section.entries} note={section.note} />)}{edition.upcoming.length > 0 && <section className="editorial-section upcoming-section" id="upcoming" aria-labelledby="upcoming-title"><SectionHeader number={upcomingNumber} title="Releases in the next 15 days" count={calendarGroups.length} id="upcoming-title" /><CalendarFocusControl focus={calendarFocus} english /><div className="upcoming-grid">{calendarGroups.map(({ item, variants }) => <UpcomingItem key={item.id} item={item} variants={variants} />)}</div>{pager}</section>}{!edition.upcoming.length && pager}{edition.sourceReport && <section className="editorial-section source-report" id="source-report" aria-labelledby="source-report-title"><SectionHeader number={sourceReportNumber} title="Source review" count={edition.sourceReport.checked.length} id="source-report-title" /><div><section><h3>Checked</h3><p>{edition.sourceReport.checked.join(" / ")}</p></section><section><h3>Access limited</h3><p>{edition.sourceReport.limited.join(" / ") || "None"}</p></section><p>{edition.sourceReport.note}</p></div></section>}</div>
      <ClassicArchive
        english archive={archive} editionId={edition.id} sectionNumber={archiveNumber} editions={archiveEditions}
        title={(item) => englishArchiveTitles.get(item.id) ?? "English edition"} period={periodArchiveLabel} status={statusLabels}
      />
    </main>
    <footer className="site-footer"><div className="footer-identity"><div className="brand"><span>GAME BRIEF</span><small>DAILY GAME BRIEF</small></div><p>{footerCadence}</p></div><div className="footer-meta"><span>Edited and maintained by</span><strong>Fallw1nd-津秋</strong><small>{footerSchedule}</small></div><div className="footer-metrics" aria-label="Archive scale"><span><strong>{manifest ? archiveEditions.length : "-"}</strong> editions</span><span><strong>{searchIndex?.entries.length ?? "-"}</strong> searchable stories</span></div></footer>
  </div>;
}
