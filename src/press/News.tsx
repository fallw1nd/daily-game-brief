import { memo, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode, type Ref } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ArrowsInSimple,
  ArrowsOutSimple,
  CaretDown,
  Check,
  ClockCounterClockwise,
  Link,
  ShareNetwork,
  WarningCircle,
} from "@phosphor-icons/react";
import { chineseTopics, englishTopics } from "virtual:reader-related";
import thumbnails from "virtual:reader-thumbnails";
import { assetKey } from "../lib/locale-projection.js";
import { readerCover } from "../lib/reader-cover";
import { Photo } from "../components/ReadingPhoto";
import { platformNoteOnly, topicKey } from "../lib/catchup";
import { catchupTopicHref } from "../lib/catchup-location";
import { readingHref, readingStatus } from "../lib/reading";
import type { BriefEdition, BriefEntry, SectionKey } from "../types";
import { Sheet } from "./Sheet";
import { fullHeadline, headlineParts, listHeadline } from "./typography";

export const sectionNames: Record<SectionKey, [string, string]> = {
  focus: ["焦点", "In focus"],
  releases: ["发售与更新", "Releases"],
  reviews: ["评测", "Reviews"],
  news: ["动态", "News"],
  industry: ["行业", "Industry"],
  features: ["专题", "Features"],
  rumors: ["传闻", "Rumors"],
  observations: ["跨期补遗", "Earlier report"],
  tracking: ["追踪", "Tracking"],
  upcoming: ["预告", "Upcoming"],
  "search-report": ["来源", "Sources"],
};
const titleNames = {
  official_simplified: "官方简中",
  official_traditional: "官方繁中",
  common_translation: "常用译名",
  provisional_translation: "暂译（非官方）",
  unavailable: "暂无官方中文名",
};
const imageOf = (entry: BriefEntry) => entry.images?.find((asset) => !asset.placeholder);
const pad = (n: number) => String(n).padStart(2, "0");

const Phrases = memo(function Phrases({ text, prose = false }: { text: string; prose?: boolean }) {
  return headlineParts(text, prose).map(({ text, keep }, i) =>
    keep ? (
      <span className="r-phrase" key={i}>
        {text}
      </span>
    ) : (
      text
    )
  );
});

export const Headline = memo(function Headline({ text, period }: { text: string; period?: boolean }) {
  // Preserve the full archive title in the heading, without repeating the
  // edition prefix visually. Prefer intact game names, dates and short phrases.
  const prefix = period ? /^(?:日报｜|Daily(?: (?:Brief|Edition))?\s*[|｜:–—]\s*)/i.exec(text)?.[0] : "";
  const title = text.slice(prefix?.length ?? 0);
  return (
    <>
      {prefix && <span className="r-sr-only">{prefix}</span>}
      <span className={title.startsWith("《") ? "r-headline r-hanging" : "r-headline"}>
        <Phrases text={title} />
      </span>
    </>
  );
});

export type OnTopic = ((event: MouseEvent<HTMLAnchorElement>) => void) | false;
type EntryProps = { entry: BriefEntry; english: boolean; onTopic?: OnTopic };
type HeadlineProps = EntryProps & { headline: string };

// A source can relay an official response to an unconfirmed report.
// Keep the uncertainty by the headline and the source type in the ledger.
function isUnconfirmed(entry: BriefEntry) {
  return entry.fact_status === "unconfirmed" || entry.entry_flags.includes("rumor") || entry.section === "rumors";
}

function storyWarnings({ entry, english, headline }: HeadlineProps) {
  const warnings: string[] = [];
  const t = (zh: string, en: string) => (english ? en : zh);
  if (isUnconfirmed(entry)) warnings.push(t("未经证实", "Unconfirmed"));
  if (entry.time_status === "time_unverified" || entry.time_status === "uncertain")
    warnings.push(!english && entry.timeNote.includes("未标明时区") ? "时区未明" : t("时间待核", "Time unverified"));
  else if (entry.entry_flags.includes("time_uncertain")) warnings.push(t("事件时间待核", "Event time unverified"));
  if (entry.title.title_zh_status === "provisional_translation" && !english && !headline.includes("暂译")) warnings.push("暂译");
  return warnings.join(" · ");
}

export function StoryFlags(props: HeadlineProps) {
  const warnings = storyWarnings(props);
  return warnings ? (
    <span className="r-warning">
      <WarningCircle />
      {warnings}
    </span>
  ) : null;
}

function subjectOf(entry: BriefEntry, english: boolean) {
  return (!english && entry.title.title_zh_cn) || entry.title.title_en || entry.headline;
}

function preferredSource(entry: BriefEntry) {
  // The visible shortcut for an official announcement should reach the
  // first-hand evidence. Keep the complete source list in publication order.
  const official = entry.fact_status === "official" ? entry.sources.find((source) => source.kind === "primary") : undefined;
  return official ?? entry.sources.find((source) => source.kind !== "discovery") ?? entry.sources[0];
}

function Source({ entry, english }: EntryProps) {
  const first = preferredSource(entry);
  if (!first) return null;
  const label = first.kind === "discovery" ? (english ? "Tip · " : "线索 · ") + first.label : first.label;
  return (
    <a
      className="r-source"
      target="_blank"
      rel="noreferrer"
      href={first.url}
      aria-label={label + " · " + subjectOf(entry, english)}
    >
      {label}
      <ArrowUpRight />
    </a>
  );
}

export type ReadStory = (event: MouseEvent<HTMLAnchorElement>, id: string) => void;
type PreviewProps = EntryProps & { editionId: string; open: ReadStory };

function TopicLink({ entry, editionId, english, compact, onTopic }: EntryProps & { editionId: string; compact?: boolean }) {
  const topic = topicKey({ titleKey: entry.title.title_key, titleEn: entry.title.title_en });
  if (onTopic === false || !(english ? englishTopics : chineseTopics).has(topic)) return null;
  const label = english ? "Related stories" : "相关报道";
  const title = label + " · " + subjectOf(entry, english);
  return (
    <a
      className="r-topic-link"
      onClick={onTopic}
      href={catchupTopicHref(topic, editionId, english)}
      aria-label={title}
      title={title}
    >
      <ClockCounterClockwise />
      {!compact && label}
    </a>
  );
}

type LeadProps = EntryProps & { edition: BriefEdition; open: ReadStory; loading?: "eager" | "lazy" | "hidden" };

export function Lead({ entry, edition, english, open, onTopic, loading = "eager" }: LeadProps) {
  const { archiveTitle: title, id: editionId } = edition;
  // The daily page stays mounted while the reader browses topics. An eager
  // cover on that hidden page would still compete with the selected story.
  const photo = loading === "hidden" ? undefined : imageOf(entry);
  // A copied link or a new tab must still find this story after the next issue.
  // Ordinary clicks are intercepted by ReadingApp for in-place navigation.
  const url = readingHref(editionId, entry.id, english);
  const headline = title || entry.headline;
  return (
    <article id={entry.id} className="r-lead-grid">
      {photo && (
        <div className="r-lead-image">
          <Photo
            asset={photo}
            lead={loading === "eager"}
            sources={readerCover?.key === assetKey(entry.id, photo) ? readerCover.sources : undefined}
            preview
            english={english}
          />
        </div>
      )}
      <div className="r-lead-copy">
        <div className="r-kicker">
          <span>{english ? "Lead" : "头条"}</span>
          <StoryFlags entry={entry} english={english} headline={headline} />
        </div>
        <h1 id="r-edition-title">
          <a className="r-lead-link" href={url} onClick={(e) => open(e, entry.id)} aria-haspopup="dialog">
            <Headline text={headline} period />
          </a>
        </h1>
        <p className="r-lead-summary">
          <Phrases text={entry.summary} prose />
        </p>
        <div className="r-source-line">
          <Source entry={entry} english={english} />
          {entry.tracking && <span>{english ? "Tracking" : "持续跟踪"}</span>}
          <TopicLink onTopic={onTopic} entry={entry} english={english} editionId={editionId} />
        </div>
      </div>
    </article>
  );
}

export function Story({ entry, english, open, editionId, onTopic }: PreviewProps) {
  const photo = imageOf(entry);
  const headline = listHeadline(entry, english, editionId);
  return (
    <article className="r-story" id={entry.id}>
      <div className="r-story-meta">
        <span>{sectionNames[entry.section][english ? 1 : 0]}</span>
        <StoryFlags entry={entry} english={english} headline={headline} />
        <span className="r-story-references">
          <Source entry={entry} english={english} />
          <TopicLink onTopic={onTopic} entry={entry} english={english} editionId={editionId} compact />
        </span>
      </div>
      {photo && <Photo asset={photo} preview thumbnail={thumbnails[assetKey(entry.id, photo)]} english={english} />}
      <h3>
        <a href={readingHref(editionId, entry.id, english)} onClick={(e) => open(e, entry.id)} aria-haspopup="dialog">
          <Headline text={headline} />
        </a>
      </h3>
    </article>
  );
}

function Share({ url, title, english }: { url: string; title: string; english: boolean }) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const href = new URL(url, window.location.href).href;
  const attempt = useRef(0);
  const timeout = useRef<number | undefined>(undefined);
  useLayoutEffect(
    () => () => {
      ++attempt.current;
      clearTimeout(timeout.current);
    },
    []
  );

  async function transfer(action: "copy" | "share") {
    const n = ++attempt.current;
    clearTimeout(timeout.current);
    setState("idle");
    try {
      if (action === "share") {
        await navigator.share({ url: href, title });
        return;
      }
      await navigator.clipboard.writeText(href);
      if (attempt.current !== n) return;
      setState("copied");
      timeout.current = window.setTimeout(() => {
        if (attempt.current === n) setState("idle");
      }, 1800);
    } catch (error) {
      if (attempt.current !== n) return;
      if (action === "share" && error instanceof DOMException && error.name === "AbortError") return;
      setState("manual");
    }
  }
  const copied = state === "copied";
  return (
    <>
      <button type="button" onClick={() => transfer("copy")} aria-live="polite" aria-atomic="true">
        {copied ? <Check /> : <Link />}
        <span className="r-copy-caption">
          <span aria-hidden={copied}>{english ? "Copy link" : "复制链接"}</span>
          {copied && <span>{english ? "Copied" : "已复制"}</span>}
        </span>
      </button>
      {typeof navigator.share === "function" && (
        <button type="button" onClick={() => transfer("share")}>
          <ShareNetwork />
          {english ? "Share" : "分享"}
        </button>
      )}
      {state === "manual" && (
        <input
          autoFocus
          readOnly
          aria-label={english ? "Story link" : "报道链接"}
          value={href}
          onFocus={(e) => e.target.select()}
          onClick={(e) => e.currentTarget.select()}
        />
      )}
    </>
  );
}

function EvidenceTime({ entry, english }: EntryProps) {
  if (entry.time_status !== "verified") {
    const dateOnly = entry.time_status === "date_only";
    return <span>{english ? (dateOnly ? "Date only" : "Time unverified") : dateOnly ? "仅核日期" : "时间待核"}</span>;
  }
  // Historical issues use either Beijing wall time or a complete ISO stamp.
  // Preserve all supplied precision and don't convert via the device timezone.
  const match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(?:\+08:00)?$/.exec(entry.beijingTime);
  if (!match) return <span>{entry.beijingTime}</span>;
  const [, date, time] = match;
  return (
    <time dateTime={date + "T" + time + "+08:00"}>
      {date} {time} {english ? "UTC+8" : "北京时间"}
    </time>
  );
}

function titleRecord({ title_zh_cn: local, title_en: original, title_zh_status: status }: BriefEntry["title"]) {
  // Early translations already embed the exact original name and status.
  const suffix = "（" + original + "，暂译）";
  const name = status === "provisional_translation" && original && local?.endsWith(suffix) ? local.slice(0, -suffix.length) : local;
  return [...new Set([name, original, titleNames[status]].filter(Boolean))].join(" · ");
}

const motionAllowed = () => window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches;

// Reveal only the clipped portion. On short screens keep the disclosure
// reachable, and never scroll the page behind the sheet or move focus.
function revealInSheet(element: HTMLElement) {
  const body = element.closest<HTMLElement>(".r-sheet-body");
  if (!body) return;
  const { top, bottom } = body.getBoundingClientRect();
  const panel = element.getBoundingClientRect();
  const offset = Math.min(panel.bottom - bottom + 8, panel.top - top - 8);
  if (offset <= 0) return;
  body.scrollBy({ top: Math.ceil(offset), behavior: motionAllowed() ? "smooth" : "instant" });
}

export function Evidence({ entry, english, linked }: EntryProps & { linked?: string }) {
  const t = (zh: string, en: string) => (english ? en : zh);
  const image = imageOf(entry);
  const imageSource = image && entry.sources.find((source) => source.url === image.sourceUrl);
  // The byline immediately above this disclosure can also credit the photo.
  // A different name, URL or second source needs the original ordered list.
  const soleCredit =
    entry.sources.length === 1 && imageSource && imageSource.url === linked && image?.credit === imageSource.label;
  const kinds = { primary: t("一手", "Primary"), secondary: t("补充", "Secondary"), discovery: t("线索", "Tip") };
  return (
    <div className="r-evidence">
      <details onToggle={({ currentTarget }) => currentTarget.open && revealInSheet(currentTarget)}>
        <summary>
          {t("来源与核验", "Sources & verification")}
          <CaretDown />
        </summary>
        <div className="r-evidence-panel">
          <div className="r-signals">
            {(!linked || isUnconfirmed(entry)) && <strong>{readingStatus(entry.fact_status, english)}</strong>}
            {entry.entry_flags.includes("supplement") && entry.section !== "observations" && (
              <span>{t("跨期补遗", "Earlier report")}</span>
            )}
            <EvidenceTime entry={entry} english={english} />
            {soleCredit && (
              <span className="r-credit-type">
                {kinds[imageSource.kind] + t("来源 · 图源", " source · Image")}
              </span>
            )}
            {entry.entry_flags.includes("region_difference") && (
              <span className="r-warning">{t("地区有别", "Varies by region")}</span>
            )}
            {entry.entry_flags.includes("platform_difference") && (
              <span className="r-warning">{t("平台有别", "Varies by platform")}</span>
            )}
          </div>
          <p>{entry.verification}</p>
          {entry.timeNote && <p>{entry.timeNote}</p>}
          <dl>
            {platformNoteOnly(entry) && (
              <div>
                <dt>{t("平台", "Platforms")}</dt>
                <dd>{t(entry.platforms[0], "Not listed in the original morning edition")}</dd>
              </div>
            )}
            {entry.region && (
              <div>
                <dt>{t("地区", "Region")}</dt>
                <dd>{entry.region}</dd>
              </div>
            )}
            {!english && (
              <div>
                <dt>名称</dt>
                <dd>{titleRecord(entry.title)}</dd>
              </div>
            )}
          </dl>
          {!soleCredit && entry.sources.length > 0 && (
            <ul>
              {entry.sources.map((source, index) => (
                <li key={source.url + index}>
                  {source.url === linked ? (
                    <bdi>{source.label}</bdi>
                  ) : (
                    <a href={source.url} target="_blank" rel="noreferrer">
                      {source.label}
                      <ArrowUpRight />
                    </a>
                  )}
                  <span>
                    {kinds[source.kind]}
                    {image && source === imageSource && image.credit === source.label && t(" · 图源", " · Image")}
                  </span>
                  {image && source === imageSource && image.credit !== source.label && (
                    <small>
                      {t("图源", "Image")} · {image.credit}
                    </small>
                  )}
                </li>
              ))}
            </ul>
          )}
          {image && !imageSource && (
            <a href={image.sourceUrl} target="_blank" rel="noreferrer">
              {t("图源", "Image")} · {image.credit}
              <ArrowUpRight />
            </a>
          )}
          {!image && <p>{entry.imageNote || t("暂无可核实配图。", "No verified image available.")}</p>}
        </div>
      </details>
    </div>
  );
}

function StoryPhoto({ entry, english }: EntryProps) {
  const [large, setLarge] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const origin = useRef<DOMRect | null>(null);

  function resize() {
    origin.current = motionAllowed() && ref.current ? ref.current.getBoundingClientRect() : null;
    setLarge(!large);
  }

  // Reflow the paragraph only once. Animate the same image from its prior
  // bounds, including when a tap reverses an unfinished enlargement.
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (large) revealInSheet(node);
    const from = origin.current;
    if (!from?.width || !node.animate) return;
    const to = node.getBoundingClientRect();
    if (!to.width) return;
    const transform = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`;
    const motion = node.animate({ transform: [transform, "none"] }, {
      duration: large ? 220 : 170,
      easing: "cubic-bezier(.21,.8,.23,1)",
    });
    return () => motion.cancel();
  }, [large]);
  const photo = imageOf(entry);
  if (!photo) return null;
  return (
    <div className="r-story-photo" data-large={large || undefined} ref={ref}>
      <Photo asset={photo} preview lead english={english} />
      <button
        type="button"
        aria-label={large ? (english ? "Shrink image" : "缩小配图") : english ? "Enlarge image" : "放大配图"}
        aria-expanded={large}
        onClick={resize}
      >
        {large ? <ArrowsInSimple /> : <ArrowsOutSimple />}
      </button>
    </div>
  );
}

function StoryBody({
  ref,
  entry,
  english,
  onTopic,
  editionId,
  title,
  headline,
  direction,
}: HeadlineProps & { ref: Ref<HTMLDivElement>; editionId: string; title: string; direction: number }) {
  const t = (zh: string, en: string) => (english ? en : zh);
  const linked = preferredSource(entry)?.url;
  useEffect(() => {
    const previous = document.title;
    const current = title + " · " + t("游戏圈动态", "Daily Game Brief");
    document.title = current;
    return () => {
      if (document.title === current) document.title = previous;
    };
  }, [title, english]);
  return (
    <div
      className="r-sheet-body"
      ref={ref}
      data-direction={direction}
      tabIndex={0}
      role="region"
      aria-label={t("新闻正文", "Full story")}
    >
      <div className="r-story-detail" key={entry.id}>
        <div className="r-kicker">
          <span>{sectionNames[entry.section][english ? 1 : 0]}</span>
          {linked && !isUnconfirmed(entry) && <span className="r-report-status">{readingStatus(entry.fact_status, english)}</span>}
          <StoryFlags entry={entry} english={english} headline={headline} />
        </div>
        <h2>
          <Headline text={headline} />
        </h2>
        <StoryPhoto entry={entry} english={english} />
        <p className="r-summary">
          <Phrases text={entry.summary} prose />
        </p>
        <div className="r-source-line">
          <Source entry={entry} english={english} />
          {entry.tracking && <span>{t("持续跟踪", "Tracking")}</span>}
          {entry.platforms.length > 0 && !platformNoteOnly(entry) && (
            <ul className="r-platforms" aria-label={t("平台", "Platforms")}>
              {entry.platforms.map((platform, i) => (
                <li key={i} lang={english && /\p{Script=Han}/u.test(platform) ? "zh-CN" : undefined}>
                  {platform}
                </li>
              ))}
            </ul>
          )}
        </div>
        <Evidence entry={entry} english={english} linked={linked} />
        <div className="r-story-actions">
          <TopicLink onTopic={onTopic} entry={entry} editionId={editionId} english={english} />
          <Share url={readingHref(editionId, entry.id, english)} title={title} english={english} />
        </div>
      </div>
    </div>
  );
}

type ReaderProps = { english: boolean; close: () => void } & (
  | { children: ReactNode }
  | { edition: BriefEdition; entries: BriefEntry[]; index: number; move: (id: string) => void; onTopic?: OnTopic }
);

export function StoryReader(props: ReaderProps) {
  const direction = useRef(0);
  const { english, close } = props;
  const t = (zh: string, en: string) => (english ? en : zh);

  // Run after the native dialog has opened and assigned its initial focus.
  const body = useRef<HTMLDivElement>(null);
  const entryId = "entries" in props ? props.entries[props.index].id : undefined;
  useLayoutEffect(() => {
    const region = body.current;
    if (!region || !entryId) return;
    // A cross-edition report may arrive after the topic view has gone.
    // Restore its own position on entry, never on Previous or Next.
    const saved = direction.current === 0 ? window.history.state?.readerPosition : undefined;
    const returning = saved?.storyId === entryId && Number.isFinite(saved.sheet) && saved.sheet >= 0;
    region.scrollTop = returning ? saved.sheet : 0;
    const related = returning ? region.querySelector<HTMLElement>(".r-topic-link") : null;
    if (related) {
      related.focus({ preventScroll: true });
      const viewport = region.getBoundingClientRect();
      const link = related.getBoundingClientRect();
      if (link.top < viewport.top || link.bottom > viewport.bottom) {
        related.scrollIntoView?.({ block: "nearest", behavior: "instant" });
      }
      // A same-document fragment traversal may clear focus after popstate.
      // Leave any deliberate focus change inside the dialog alone.
      const frame = requestAnimationFrame(() => {
        if (document.activeElement === document.body) related.focus({ preventScroll: true });
      });
      return () => cancelAnimationFrame(frame);
    }
    // Focus can fall out of the native dialog when an in-story control
    // disappears, or when Previous becomes disabled on the first story.
    const active = document.activeElement;
    if (active?.matches(":disabled") || !region.closest("dialog")?.contains(active)) region.focus({ preventScroll: true });
  }, [entryId]);

  // Keep one native dialog from request through recovery and reading. A
  // response arriving during the exit animation must not cancel dismissal.
  if ("children" in props) {
    const label = t("原期报道", "Original story");
    return (
      <Sheet label={label} title={label} english={english} onDismiss={close}>
        <div className="r-sheet-body r-story-pending">{props.children}</div>
      </Sheet>
    );
  }
  const { edition, entries, index, move, onTopic } = props;
  const entry = entries[index];
  const headline = fullHeadline(entry, english, edition.id);
  const warnings = storyWarnings({ entry, english, headline });
  const title = warnings ? warnings + " · " + headline : headline;
  const last = index === entries.length - 1;
  function step(delta: number) {
    if (!entries[index + delta]) return;
    direction.current = delta;
    move(entries[index + delta].id);
  }
  return (
    <Sheet
      label={title}
      english={english}
      onDismiss={close}
      onStep={step}
      title={
        <span className="r-story-issue">
          <span>{t("第 " + edition.issueNumber + " 期", "No. " + edition.issueNumber)}</span>
          <time dateTime={edition.date}>{edition.date.replaceAll("-", ".")}</time>
        </span>
      }
    >
      <StoryBody
        ref={body}
        entry={entry}
        english={english}
        editionId={edition.id}
        title={title}
        headline={headline}
        direction={direction.current}
        onTopic={onTopic}
      />
      {entries.length > 1 && (
        <div className="r-sheet-pager">
          <button disabled={!index} onClick={() => step(-1)} aria-keyshortcuts="ArrowLeft">
            <ArrowLeft />
            <span>{t("上一条", "Previous")}</span>
          </button>
          <span className="r-page-count" aria-hidden="true">
            <b>{pad(index + 1)}</b> / {pad(entries.length)}
          </span>
          <span className="r-sr-only" role="status" aria-atomic="true">
            {english ? "Story " + (index + 1) + " of " + entries.length : "第 " + (index + 1) + " 条，共 " + entries.length + " 条"}
            {" · "}
            {title}
          </span>
          <button
            data-sheet-dismiss={last ? "" : undefined}
            onClick={last ? undefined : () => step(1)}
            aria-keyshortcuts={last ? undefined : "ArrowRight"}
          >
            <span>{last ? t("读完", "Done") : t("下一条", "Next")}</span>
            {last ? <Check /> : <ArrowRight />}
          </button>
        </div>
      )}
    </Sheet>
  );
}
