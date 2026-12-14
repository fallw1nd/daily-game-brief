import { memo, useRef, useState, type MouseEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CaretDown,
  Check,
  ClockCounterClockwise,
  Link,
  WarningCircle,
} from "@phosphor-icons/react";
import { Photo } from "../components/ReadingPhoto";
import { topicKey } from "../lib/catchup";
import { catchupTopicHref } from "../lib/catchup-location";
import { readingHref, readingStatus } from "../lib/reading";
import type { BriefEdition, BriefEntry, SectionKey } from "../types";
import { Sheet } from "./Sheet";
import { headlineParts } from "./typography";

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

export const Headline = memo(function Headline({ text, period }: { text: string; period?: boolean }) {
  // Preserve the full archive title in the heading, without repeating the
  // edition prefix visually. Prefer intact game names, dates and short phrases.
  const prefix = period ? /^(?:日报｜|Daily(?: (?:Brief|Edition))?\s*[|｜:–—]\s*)/i.exec(text)?.[0] : "";
  const title = text.slice(prefix?.length ?? 0);
  return (
    <>
      {prefix && <span className="r-sr-only">{prefix}</span>}
      <span className={title.startsWith("《") ? "r-headline r-hanging" : "r-headline"}>
        {headlineParts(title).map(({ text, keep }, i) =>
          keep ? (
            <span className="r-phrase" key={i}>
              {text}
            </span>
          ) : (
            text
          )
        )}
      </span>
    </>
  );
});

type EntryProps = { entry: BriefEntry; english: boolean };
function Flags({ entry, english }: EntryProps) {
  const warnings: string[] = [];
  const t = (zh: string, en: string) => (english ? en : zh);
  if (entry.fact_status === "unconfirmed" || entry.entry_flags.includes("rumor") || entry.section === "rumors")
    warnings.push(t("未经证实", "Unconfirmed"));
  if (entry.time_status === "time_unverified")
    warnings.push(!english && entry.timeNote.includes("未标明时区") ? "时区未明" : t("时间待核", "Time unverified"));
  if (entry.entry_flags.includes("corrected")) warnings.push(t("已更正", "Corrected"));
  if (entry.title.title_zh_status === "provisional_translation" && !english && !entry.headline.includes("暂译"))
    warnings.push("暂译");
  return warnings.length ? (
    <span className="r-warning">
      <WarningCircle />
      {warnings.join(" · ")}
    </span>
  ) : null;
}

function Source({ entry }: { entry: BriefEntry }) {
  const first = entry.sources[0];
  return (
    first && (
      <a className="r-source" target="_blank" rel="noreferrer" href={first.url}>
        {first.label}
        <ArrowUpRight />
      </a>
    )
  );
}

function legacyName(entry: BriefEntry, english: boolean) {
  if (english || entry.headline.length > 20 || entry.headline.includes("《")) return;
  const subject = entry.title.title_zh_cn || entry.title.title_en;
  if (subject && !entry.headline.includes(subject.split("（")[0]) && !entry.headline.includes(entry.title.title_en)) return subject;
}

function fullHeadline(entry: BriefEntry, english: boolean) {
  const subject = legacyName(entry, english);
  return subject ? subject + " " + entry.headline : entry.headline;
}

export type ReadStory = (event: MouseEvent<HTMLAnchorElement>, id: string) => void;
type PreviewProps = EntryProps & { editionId: string; open: ReadStory };

function TopicLink({ entry, editionId, english, compact }: EntryProps & { editionId: string; compact?: boolean }) {
  const topic = topicKey({ titleKey: entry.title.title_key, titleEn: entry.title.title_en });
  const label = compact
    ? english
      ? "Topic history"
      : "相关报道"
    : entry.tracking
      ? english
        ? "Tracking"
        : "持续跟踪"
      : english
        ? "History"
        : "前情";
  const title = label + " · " + (english ? entry.title.title_en : entry.title.title_zh_cn || entry.title.title_en);
  return (
    <a className="r-topic-link" href={catchupTopicHref(topic, editionId, english)} aria-label={title} title={title}>
      <ClockCounterClockwise />
      {!compact && label}
    </a>
  );
}

export function Lead({ entry, edition, english, open }: EntryProps & { edition: BriefEdition; open: ReadStory }) {
  const { archiveTitle: title, id: editionId } = edition;
  const photo = imageOf(entry);
  const url = "#" + encodeURIComponent(entry.id);
  return (
    <article id={entry.id} className="r-lead-grid">
      {photo && (
        <a className="r-lead-image" href={url} onClick={(e) => open(e, entry.id)} tabIndex={-1} aria-hidden="true">
          <Photo asset={photo} lead preview english={english} />
        </a>
      )}
      <div className="r-lead-copy">
        <div className="r-kicker">
          <span>{english ? "Lead" : "头条"}</span>
          <Flags entry={entry} english={english} />
          <time className="r-issue-date" dateTime={edition.date}>
            {edition.date.replaceAll("-", ".")}
          </time>
        </div>
        <h1 id="r-edition-title">
          <a href={url} onClick={(e) => open(e, entry.id)} aria-haspopup="dialog">
            <Headline text={title || entry.headline} period />
          </a>
        </h1>
        <p className="r-lead-summary">{entry.summary}</p>
        <div className="r-source-line">
          <Source entry={entry} />
          <TopicLink entry={entry} english={english} editionId={editionId} />
          <a className="r-detail-link" href={url} onClick={(e) => open(e, entry.id)} aria-haspopup="dialog">
            {english ? "Details" : "详情"}
            <ArrowRight />
          </a>
        </div>
      </div>
    </article>
  );
}

export function Story({ entry, english, open, editionId }: PreviewProps) {
  const photo = imageOf(entry);
  return (
    <article className="r-story" id={entry.id}>
      <div className="r-story-copy">
        <div className="r-story-meta">
          <span>{sectionNames[entry.section][english ? 1 : 0]}</span>
          <Flags entry={entry} english={english} />
          <Source entry={entry} />
          <TopicLink entry={entry} english={english} editionId={editionId} compact />
        </div>
        <h3>
          <a href={"#" + encodeURIComponent(entry.id)} onClick={(e) => open(e, entry.id)} aria-haspopup="dialog">
            <Headline text={fullHeadline(entry, english)} />
          </a>
        </h3>
      </div>
      {photo && <Photo asset={photo} preview english={english} />}
    </article>
  );
}

function Share({ url, english }: { url: string; english: boolean }) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const href = new URL(url, window.location.href).href;
  const attempt = useRef(0);
  async function copy() {
    const n = ++attempt.current;
    try {
      await navigator.clipboard.writeText(href);
      if (attempt.current !== n) return;
      setState("copied");
      window.setTimeout(() => {
        if (attempt.current === n) setState("idle");
      }, 1800);
    } catch {
      setState("manual");
    }
  }
  const copied = state === "copied";
  return (
    <>
      <button type="button" onClick={copy} aria-live="polite">
        {copied ? <Check /> : <Link />}
        {copied ? (english ? "Copied" : "已复制") : english ? "Copy link" : "复制链接"}
      </button>
      {state === "manual" && (
        <input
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

export function Evidence({ entry, english }: EntryProps) {
  const t = (zh: string, en: string) => (english ? en : zh);
  const image = imageOf(entry);
  return (
    <div className="r-evidence">
      <details>
        <summary>
          {t("来源与核验", "Sources & verification")}
          <CaretDown />
        </summary>
        <div className="r-evidence-panel">
          <div className="r-signals">
            <strong>{readingStatus(entry.fact_status, english)}</strong>
            {entry.time_status === "verified" ? (
              <time>
                {entry.beijingTime} {t("北京时间", "UTC+8")}
              </time>
            ) : (
              <span>{entry.time_status === "date_only" ? t("仅核日期", "Date only") : t("时间待核", "Time unverified")}</span>
            )}
          </div>
          <p>{entry.verification}</p>
          {entry.timeNote && <p>{entry.timeNote}</p>}
          {entry.region && <p>{entry.region}</p>}
          {!english && (
            <p>
              {entry.title.title_zh_cn && entry.title.title_zh_cn + " · "}
              {entry.title.title_en} · {titleNames[entry.title.title_zh_status]}
            </p>
          )}
          <ul>
            {entry.sources.map((source, index) => (
              <li key={source.url + index}>
                <a href={source.url} target="_blank" rel="noreferrer">
                  {source.label}
                  <ArrowUpRight />
                </a>
                <span>{english ? source.kind : { primary: "一手", secondary: "补充", discovery: "线索" }[source.kind]}</span>
              </li>
            ))}
          </ul>
          {image ? (
            <a href={image.sourceUrl} target="_blank" rel="noreferrer">
              {t("图源", "Image")} · {image.credit}
              <ArrowUpRight />
            </a>
          ) : (
            <p>{entry.imageNote || t("暂无可核实配图。", "No verified image available.")}</p>
          )}
        </div>
      </details>
    </div>
  );
}

export function StoryReader({
  edition,
  entries,
  index,
  english,
  move,
  close,
}: {
  edition: BriefEdition;
  entries: BriefEntry[];
  index: number;
  english: boolean;
  move: (id: string) => void;
  close: () => void;
}) {
  const entry = entries[index];
  const direction = useRef(0);
  const t = (zh: string, en: string) => (english ? en : zh);
  const topic = topicKey({ titleKey: entry.title.title_key, titleEn: entry.title.title_en });
  function step(delta: number) {
    if (!entries[index + delta]) return;
    direction.current = delta;
    move(entries[index + delta].id);
  }
  return (
    <Sheet
      label={entry.headline}
      english={english}
      onDismiss={close}
      onStep={step}
      title={
        <span>
          {t("第 " + edition.issueNumber + " 期", "No. " + edition.issueNumber)}　{edition.date.replaceAll("-", ".")}
        </span>
      }
    >
      <div
        className="r-sheet-body"
        key={entry.id}
        data-direction={direction.current}
        tabIndex={0}
        role="region"
        aria-label={t("新闻正文", "Full story")}
      >
        <div className="r-story-detail">
          <div className="r-kicker">
            <span>{sectionNames[entry.section][english ? 1 : 0]}</span>
            <Flags entry={entry} english={english} />
          </div>
          <h2 aria-live="polite">
            <Headline text={fullHeadline(entry, english)} />
          </h2>
          <Photo asset={imageOf(entry)} preview lead english={english} />
          <p className="r-summary">{entry.summary}</p>
          <div className="r-source-line">
            <Source entry={entry} />
            {entry.tracking && <span>{t("持续跟踪", "Tracking")}</span>}
            {entry.platforms.length > 0 && <span>{entry.platforms.join(" / ")}</span>}
          </div>
          <div className="r-story-actions">
            <a className="r-topic-link" href={catchupTopicHref(topic, edition.id, english)}>
              <ClockCounterClockwise />
              {t("相关报道", "Topic history")}
            </a>
            <Share url={readingHref(edition.id, entry.id, english)} english={english} />
          </div>
          <Evidence entry={entry} english={english} />
        </div>
      </div>
      {entries.length > 1 && (
        <div className="r-sheet-pager">
          <button disabled={!index} onClick={() => step(-1)}>
            <ArrowLeft />
            {t("上一条", "Previous")}
          </button>
          <span aria-live="polite">
            <b>{pad(index + 1)}</b> / {pad(entries.length)}
          </span>
          <button data-sheet-dismiss={index + 1 === entries.length ? "" : undefined} onClick={() => step(1)}>
            {index + 1 < entries.length ? t("下一条", "Next") : t("读完", "Done")}
            <ArrowRight />
          </button>
        </div>
      )}
    </Sheet>
  );
}
