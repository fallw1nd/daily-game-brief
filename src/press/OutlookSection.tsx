import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, CaretDown, CaretRight } from "@phosphor-icons/react";
import { Photo } from "../components/ReadingPhoto";
import { readingStatus } from "../lib/reading";
import { readingRowShift } from "../lib/reader-location";
import { sameYear, shiftDay } from "../lib/calendar-dates";
import { weeklyHref, withArchiveFilters } from "../lib/weekly-location";
import { imageReference, sourceLabel } from "../weekly/credit";
import type { ImageAsset } from "../types";
import {
  useOutlook,
  outlookDate,
  type Forecast,
  type Outlook,
  type OutlookPanel,
  type OutlookReader,
  type OutlookReview,
  type OutlookSource,
  type Sources,
} from "../outlook";
import { Headline } from "./News";
import { Sheet } from "./Sheet";

function shortDate(day: string, year = false) {
  return (year ? day.slice(0, 4) + " 年 " : "") + Number(day.slice(5, 7)) + " 月 " + Number(day.slice(8)) + " 日";
}

function weekLabel(end: string, english: boolean, year = false) {
  const start = shiftDay(end, -6);
  const month = start.slice(0, 7) === end.slice(0, 7);
  const crossesYear = !sameYear(start, end);
  if (english) {
    const part = (day: string) => new Date(day).toLocaleDateString("en-US", { timeZone: "UTC", day: "numeric", month: "short" });
    return (
      part(start) +
      (crossesYear ? ", " + start.slice(0, 4) : "") +
      " – " +
      (month ? Number(end.slice(8)) : part(end)) +
      (year || crossesYear ? ", " + end.slice(0, 4) : "")
    );
  }
  return shortDate(start, year || crossesYear) + " — " + (month ? Number(end.slice(8)) + " 日" : shortDate(end, crossesYear));
}

const confidence = (forecast: Forecast) => (forecast.confidence === "中" ? "中等" : "较低");
const stamp = (day: string, reference: string) => day.slice(sameYear(day, reference) ? 5 : 0).replaceAll("-", ".");
const behavior = () => (window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches ? "smooth" : "instant");

function SourceStatus({ row }: { row: OutlookSource }) {
  return (
    <>
      <span className={row.rumor ? "r-warning" : ""}>{readingStatus(row.grade, false)}</span>
      {row.time !== "verified" && (
        <span className={row.time === "date_only" ? undefined : "r-warning"}>
          {row.time === "date_only" ? "仅核日期" : "时间待核"}
        </span>
      )}
    </>
  );
}

type Open = (ref: string, trigger: HTMLButtonElement) => void;

type OpenOriginal = React.MouseEventHandler<HTMLAnchorElement>;

function SourceLinks({ item, image }: { item: OutlookSource; image?: ImageAsset }) {
  return item.links.map((link, index) => (
    <a key={link.url + index} href={link.url} target="_blank" rel="noreferrer">
      {sourceLabel(link, image)}
      <ArrowUpRight />
    </a>
  ));
}

interface CitationProps {
  sources: Sources;
  refs: string[];
  open: Open;
  read?: OpenOriginal;
  imageRef?: string;
  image?: ImageAsset;
}

// The daily reader can open the actual story directly. Keep the excerpt
// sheet for standalone use, confirmed dates and saved citation entries.
function Citations({ sources, refs, open, read, imageRef, image }: CitationProps) {
  return (
    <ul className="o-citations">
      {[...new Set(refs)].map((id) => {
        const row = sources[id];
        const date = <time dateTime={row.day}>{row.day.replaceAll("-", ".")}</time>;
        const title = (
          <>
            <strong>
              <Headline text={row.headline} />
            </strong>
            <CaretRight />
          </>
        );
        return (
          <li key={id}>
            {read ? (
              <>
                <div className="o-attribution">
                  {date}
                  <SourceLinks item={row} image={id === imageRef ? image : undefined} />
                  <SourceStatus row={row} />
                </div>
                <a
                  className="o-report"
                  data-citation={id}
                  href={withArchiveFilters(row.href, new URLSearchParams(window.location.search))}
                  onClick={read}
                  aria-haspopup="dialog"
                >
                  {title}
                </a>
                {row.excerpt && !row.headline.includes(row.excerpt) && <blockquote>{row.excerpt}</blockquote>}
              </>
            ) : (
              <button data-citation={id} onClick={(event) => open(id, event.currentTarget)} aria-haspopup="dialog">
                <span>
                  {date}
                  {row.links[0]?.label}
                  <SourceStatus row={row} />
                  {id === imageRef && <span>图源</span>}
                </span>
                {title}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function SourceReader({
  item,
  close,
  image,
  onOpenStory,
}: {
  item: OutlookSource;
  close: () => void;
  image?: ImageAsset;
  onOpenStory?: OpenOriginal;
}) {
  const href = withArchiveFilters(item.href, new URLSearchParams(window.location.search));
  return (
    <Sheet title={<span>报道依据　{item.day.replaceAll("-", ".")}</span>} label={item.headline} english={false} onDismiss={close}>
      <div className="r-sheet-body" role="region" tabIndex={0} aria-label="报道内容">
        <div className="r-story-detail o-evidence" lang="zh-CN">
          <div className="r-kicker">
            <SourceStatus row={item} />
          </div>
          <h2>
            <Headline text={item.headline} />
          </h2>
          {item.excerpt && !item.headline.includes(item.excerpt) && <blockquote className="r-summary">{item.excerpt}</blockquote>}
          <div className="o-source-links">
            <SourceLinks item={item} image={image} />
          </div>
          <a className="o-original" href={href} onClick={onOpenStory} aria-haspopup={onOpenStory ? "dialog" : undefined}>
            打开原期报道
            <ArrowRight />
          </a>
        </div>
      </div>
    </Sheet>
  );
}

function Disclosure({ children, label, subject }: { children: ReactNode; label: string; subject: string }) {
  return (
    <details>
      <summary aria-label={label + " · " + subject}>
        {label}
        <CaretDown />
      </summary>
      {children}
    </details>
  );
}

function Reasons({ forecast, until }: { forecast: Forecast; until?: string }) {
  return (
    <dl className="o-reasons">
      {until && (
        <div>
          <dt>把握</dt>
          <dd>{confidence(forecast)}</dd>
        </div>
      )}
      <div>
        <dt>依据</dt>
        <dd>{forecast.why}</dd>
      </div>
      <div>
        <dt>变数</dt>
        <dd>{forecast.change}</dd>
      </div>
      <div>
        <dt>核验</dt>
        <dd>{forecast.check}</dd>
      </div>
      {until && (
        <div>
          <dt>截止</dt>
          <dd>
            <time dateTime={until + "T10:10:00+08:00"}>{until} 10:10</time>（北京时间）
          </dd>
        </div>
      )}
    </dl>
  );
}

function Review({
  review,
  story,
  open,
  read,
  href,
}: {
  review: OutlookReview;
  story: Outlook;
  open: Open;
  read?: OpenOriginal;
  href: (end: string) => string;
}) {
  return (
    <>
      {review.results.map(({ key, status, check, end, until, forecast }) => {
        const onPage = !check && end === story.end && forecast.id === story.prediction?.id;
        const original = (
          <a
            className="o-weekly-link"
            href={href(end) + "#" + forecast.id}
            target="_blank"
            rel="noreferrer"
            aria-label={"原期预测 · " + forecast.subject}
          >
            原期预测
            <ArrowUpRight />
          </a>
        );
        return (
          <article key={key}>
            <header>
              <strong data-outcome={check?.verdict ?? status}>
                {check?.verdict ?? (status === "pending" ? "观察期内" : "待核查")}
              </strong>
              <span>
                <time dateTime={end}>{stamp(end, review.end)}</time> 提出
              </span>
              <span>
                观察至{" "}
                <time dateTime={until + "T10:10:00+08:00"}>
                  {stamp(until, review.end)}
                  {onPage && " 10:10（北京）"}
                </time>
              </span>
            </header>
            <h4>
              <Headline text={forecast.subject} />
            </h4>
            {onPage ? (
              original
            ) : (
              <>
                <p>{forecast.claim}</p>
                {check && <p>{check.reason}</p>}
                {check?.quote && <blockquote>{check.quote}</blockquote>}
                <Disclosure label="核验依据" subject={forecast.subject}>
                  {check && check.refs.length > 0 && (
                    <>
                      <h5>核查报道</h5>
                      <Citations sources={review.sources} refs={check.refs} open={open} read={read} />
                      <h5>原预测</h5>
                    </>
                  )}
                  <Reasons forecast={forecast} until={until} />
                  <Citations sources={review.sources} refs={forecast.refs} open={open} read={read} />
                  {original}
                </Disclosure>
              </>
            )}
          </article>
        );
      })}
      {review.followups.map(({ previousEnd, end, original, update }) => (
        <article key={previousEnd + end}>
          <header>
            <strong>后续报道</strong>
            <span>
              <time dateTime={previousEnd}>{stamp(previousEnd, review.end)}</time> —{" "}
              <time dateTime={end}>{stamp(end, review.end)}</time>
            </span>
          </header>
          <h4>
            <Headline text={update.title} />
          </h4>
          <p>{update.body}</p>
          {update.unknown && <p>{update.unknown}</p>}
          <Disclosure label={previousEnd === story.end ? "后续来源" : "前情与来源"} subject={update.title}>
            <Citations sources={review.sources} refs={update.refs} open={open} read={read} />
            {previousEnd !== story.end && (
              <>
                <h5>{original.title}</h5>
                <p>{original.body}</p>
                <Citations sources={review.sources} refs={original.refs} open={open} read={read} />
              </>
            )}
          </Disclosure>
        </article>
      ))}
    </>
  );
}

function Retry({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div role="alert" className="o-empty">
      {message}{" "}
      <button className="r-button" onClick={retry}>
        重试
      </button>
    </div>
  );
}

type CitationEntry = { id: string; end: string; panel: OutlookPanel | null; schedule?: boolean; index?: number; top?: number };

function currentCitation(): CitationEntry | null {
  if (typeof window === "undefined") return null;
  const entry = window.history.state?.outlookCitation;
  return entry &&
    typeof entry.id === "string" &&
    typeof entry.end === "string" &&
    (entry.panel === null || entry.panel === "sources" || entry.panel === "review")
    ? entry
    : null;
}

function useCitationHistory(
  o: ReturnType<typeof useOutlook>,
  section: React.RefObject<HTMLElement | null>,
  initial: CitationEntry | null
) {
  const reader = useRef(o);
  const trigger = useRef<{ button: HTMLElement; top?: number; url: string } | null>(null);
  const closing = useRef(false);
  const [pending, restore] = useState(initial);

  useLayoutEffect(() => {
    reader.current = o;
  });
  useEffect(() => {
    let frame = 0;
    function navigate() {
      cancelAnimationFrame(frame);
      closing.current = false;
      const entry = currentCitation();
      restore(entry);
      // Forward may reopen a daily story after its source panel was closed.
      // Rebuild that panel behind the story before focus returns to the row.
      const background = window.history.state?.readingBackground;
      if (!entry && background?.document === performance.timeOrigin) {
        const id = background.opener?.section;
        const panel = id === "o-review" ? "review" : id === "o-sources" ? "sources" : null;
        if (panel && panel !== reader.current.panel) reader.current.toggle(panel);
      }
      if (entry || !reader.current.source) return;
      reader.current.close();
      const origin = trigger.current;
      if (!origin || origin.url !== window.location.href) return;
      // Native history restoration can focus the #outlook target after the
      // dialog closes. Wait for that step before restoring the exact citation.
      frame = requestAnimationFrame(() => {
        const { button, top } = origin;
        if (!button.isConnected || reader.current.source || button.closest("[hidden]")) return;
        button.focus({ preventScroll: true });
        const rect = button.getBoundingClientRect();
        if (typeof top === "number" && Number.isFinite(top) && rect.height > 0) {
          const delta = readingRowShift(button, top, rect);
          if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: "instant" });
        } else if (Math.abs(readingRowShift(button, rect.top, rect)) > 1) {
          button.scrollIntoView?.({ block: "center", behavior: "instant" });
        }
      });
    }
    window.addEventListener("popstate", navigate);
    return () => {
      window.removeEventListener("popstate", navigate);
      cancelAnimationFrame(frame);
    };
  }, []);

  // A manual panel change while a slow review is restoring must win.
  function cancelRestore() {
    if (!pending) return;
    restore(null);
    if (currentCitation()?.id === pending.id) {
      const next = { ...window.history.state };
      delete next.outlookCitation;
      window.history.replaceState(next, "");
    }
  }

  // Forward can be a same-URL traversal. Reopen the original disclosure
  // after its own data arrives, even if the panel was collapsed on Back.
  useLayoutEffect(() => {
    if (!pending || o.source) return;
    if (o.end !== pending.end || o.status === "missing" || o.status === "empty") return cancelRestore();
    if (!o.story) return;
    if (pending.panel !== o.panel) {
      if (pending.panel) o.toggle(pending.panel);
      else o.close();
      return;
    }
    const inReview = !pending.schedule && pending.panel === "review";
    if (inReview && !o.review.data) return;
    const host = pending.schedule || !pending.panel ? ".o-schedule" : "#o-" + pending.panel;
    const buttons = section.current!.querySelectorAll<HTMLElement>(host + " [data-citation]");
    const indexed = buttons[pending.index ?? -1];
    const button =
      indexed?.dataset?.citation === pending.id ? indexed : [...buttons].find((el) => el.dataset.citation === pending.id);
    // Entries saved before the main story's evidence was consolidated may
    // still point at its former duplicate inside the review panel.
    if (!button && inReview && Object.hasOwn(o.story.sources, pending.id)) {
      restore({ ...pending, panel: "sources", index: undefined });
      return;
    }
    if (!button || !o.openSource(pending.id, inReview)) return cancelRestore();
    trigger.current = { button, top: pending.top, url: window.location.href };
    const detail = button.closest("details");
    if (detail) detail.open = true;
    restore(null);
  }, [o, pending, section]);

  const open: Open = (id, button) => {
    const schedule = !!button.closest(".o-schedule");
    if (!o.openSource(id, !schedule && o.panel === "review")) return;
    const top = button.getBoundingClientRect().top;
    const buttons = button.closest(".o-panel, .o-schedule")!.querySelectorAll("[data-citation]");
    cancelRestore();
    trigger.current = { button, top, url: window.location.href };
    const outlookCitation: CitationEntry = {
      id,
      end: o.story!.end,
      panel: o.panel,
      schedule,
      top,
      index: [...buttons].indexOf(button),
    };
    window.history.pushState({ ...window.history.state, outlookCitation }, "");
  };

  function dismiss() {
    if (!currentCitation()) {
      o.close();
      return;
    }
    if (closing.current) return;
    closing.current = true;
    window.history.back();
  }
  return { open, dismiss, cancelRestore };
}

interface OutlookProps {
  english: boolean;
  reader?: OutlookReader;
  onWeekChange?: (day: string | undefined) => void;
  onOpenStory?: OpenOriginal;
}

export function OutlookSection({ english, reader, onWeekChange, onOpenStory }: OutlookProps) {
  const section = useRef<HTMLElement>(null);
  // A restored source is an explicit request even if the reader opened it
  // after scrolling from a URL with no outlook fragment.
  const [restored] = useState(currentCitation);
  const [near, setNear] = useState(restored !== null);
  const o = useOutlook({ enabled: near, reader, initialWeek: restored?.end });
  const { story, status, dates, end, panel, review } = o;
  useEffect(() => {
    onWeekChange?.(o.pinnedWeek);
  }, [onWeekChange, o.pinnedWeek]);
  const position = end ? dates.indexOf(end) : -1;
  const selected = position !== -1 && end ? end : "";
  const imageRef = story && imageReference(story.lead.image, story.lead.refs, story.sources);
  const { open, dismiss, cancelRestore } = useCitationHistory(o, section, restored);
  const openOriginal: OpenOriginal = (event) => {
    if (event.defaultPrevented) return;
    onOpenStory?.(event);
    // Only unmount this sheet if the reader took over the link. Its history
    // entry restores the citation on Back, independent of the story's URL.
    if (event.defaultPrevented) o.close();
  };
  const selector = useRef<HTMLSelectElement>(null);
  const [emptyReview, setEmptyReview] = useState<string>();
  const waitingAt = useRef<number | null>(null);
  const choose = english ? "Select week" : "选择周次";
  function href(date: string) {
    const params = new URLSearchParams(window.location.search);
    return weeklyHref(date, params.get("edition") || undefined, english, undefined, params);
  }

  useEffect(() => {
    if (near) return;
    const target = section.current!;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(
      (rows) => {
        if (rows.some((row) => row.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: "480px" }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [near]);

  function select(next?: string) {
    cancelRestore();
    if (!o.select(next)) return;
    const bar = section.current!;
    const offset = parseFloat(getComputedStyle(bar).scrollMarginTop);
    if (Math.abs(bar.getBoundingClientRect().top - offset) > 2) bar.scrollIntoView({ block: "start", behavior: behavior() });
    // Keep the keyboard in the week picker when the pressed arrow is about
    // to be disabled, or the missing-week action is about to disappear.
    if (!next || next === dates[0] || next === dates.at(-1)) selector.current?.focus({ preventScroll: true });
  }
  function reveal(button: HTMLButtonElement) {
    const tools = button.parentElement!;
    const available = window.innerHeight - tools.getBoundingClientRect().bottom;
    if (available < Math.min(window.innerHeight * 0.35, 230)) tools.scrollIntoView?.({ block: "start", behavior: behavior() });
  }
  function toggle(next: OutlookPanel, button: HTMLButtonElement) {
    cancelRestore();
    o.toggle(next);
    waitingAt.current = null;
    if (panel === next) return;
    if (next === "review") waitingAt.current = window.scrollY;
    else reveal(button);
  }
  const panelTrigger = (name: OutlookPanel) => section.current?.querySelector<HTMLButtonElement>("#o-" + name + "-toggle");
  // The adjacent week is read only on demand. An empty response should
  // neither scroll away from the story nor invite another identical request.
  useLayoutEffect(() => {
    if (panel !== "review" || !story) {
      waitingAt.current = null;
      return;
    }
    if (review.status === "loading" || o.source) return;
    const button = panelTrigger("review");
    if (review.data && !review.data.results.length && !review.data.followups.length) {
      if (button === document.activeElement) panelTrigger("sources")?.focus({ preventScroll: true });
      setEmptyReview(story.end);
      o.close();
    } else if (button && waitingAt.current === window.scrollY) {
      reveal(button);
    }
    waitingAt.current = null;
  }, [panel, story, review.status, o.source]);
  const hasDate = outlookDate(window.location.hash) !== null;
  return (
    <section className="r-outlook" id="outlook" ref={section} tabIndex={-1} aria-labelledby="o-title" data-state={status}>
      <header className="r-section-heading">
        <div>
          <h2 id="o-title">{english ? "Outlook" : "风向"}</h2>
          {dates.length > 0 && (
            <label className="o-select">
              <span>{selected ? weekLabel(selected, english, !sameYear(selected, dates[0])) : choose}</span>
              <CaretDown />
              <select ref={selector} aria-label={choose} value={selected} onChange={(e) => select(e.target.value)}>
                {!selected && (
                  <option disabled value="">
                    {choose}
                  </option>
                )}
                {dates.map((date) => (
                  <option key={date} value={date}>
                    {weekLabel(date, english, true)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {dates.length > 0 && (
          <div className="o-steps">
            {english && <span lang="zh-CN">中文</span>}
            <button
              className="r-icon"
              aria-label={english ? "Previous week" : "上一周"}
              disabled={position < 0 || position >= dates.length - 1}
              onClick={() => select(dates[position + 1])}
            >
              <ArrowLeft />
            </button>
            <button
              className="r-icon"
              aria-label={english ? "Next week" : "下一周"}
              disabled={position < 1}
              onClick={() => select(dates[position - 1])}
            >
              <ArrowRight />
            </button>
          </div>
        )}
      </header>
      <div lang="zh-CN">
        <span className="r-sr-only" role="status">
          {hasDate && story ? story.lead.title : ""}
        </span>
        {status === "loading" && (
          <p className="o-empty r-load-line" role="status">
            风向加载中…
          </p>
        )}
        {status === "error" && (
          <Retry
            message="本周风向暂时无法读取。"
            retry={() => {
              selector.current?.focus({ preventScroll: true });
              o.retry();
            }}
          />
        )}
        {status === "empty" && (
          <p className="o-empty" role="status">
            暂无收录。
          </p>
        )}
        {status === "missing" && (
          <p className="o-empty" role="status">
            未找到这一周。
            <button className="r-button" onClick={() => select()}>
              回到最新一周
            </button>
          </p>
        )}
        {story && (
          <div
            className="o-issue"
            key={story.end}
            onKeyDown={(event) => {
              if (!panel || o.source || event.defaultPrevented || event.key !== "Escape") return;
              event.preventDefault();
              cancelRestore();
              panelTrigger(panel)?.focus();
              o.close();
            }}
          >
            <div className="o-lead">
              <div className="o-copy">
                <h3>
                  <Headline text={story.lead.title} />
                </h3>
                <p>{story.lead.body}</p>
                {story.prediction && story.lead.unknown && <p>{story.lead.unknown}</p>}
              </div>
              {story.lead.image && <Photo asset={story.lead.image} preview english={false} />}
              {story.schedule.length > 0 && (
                <div className="o-schedule">
                  <h4>已公布日程</h4>
                  {story.schedule.map((event) => (
                    <button
                      key={event.ref + event.date}
                      data-citation={event.ref}
                      aria-haspopup="dialog"
                      onClick={(e) => open(event.ref, e.currentTarget)}
                    >
                      <time dateTime={event.date}>{shortDate(event.date, !sameYear(story.end, event.date))}</time>
                      <span>{event.title}</span>
                      <CaretRight />
                    </button>
                  ))}
                </div>
              )}
              {story.prediction ? (
                <div className="o-call">
                  <h4>
                    预测
                    <span>
                      至{" "}
                      <time dateTime={story.until + "T10:10:00+08:00"}>
                        {shortDate(story.until, !sameYear(story.end, story.until))}
                      </time>
                    </span>
                    <span>把握{confidence(story.prediction)}</span>
                  </h4>
                  <p>{story.prediction.claim}</p>
                </div>
              ) : (
                story.watch && (
                  <div className="o-call">
                    <h4>待跟进</h4>
                    <p>{story.watch}</p>
                  </div>
                )
              )}
            </div>
            <div className="o-tools" id="o-tools">
              <button
                id="o-sources-toggle"
                aria-expanded={panel === "sources"}
                aria-controls="o-sources"
                onClick={(e) => toggle("sources", e.currentTarget)}
              >
                依据与来源
                <CaretDown />
              </button>
              {emptyReview === story.end ? (
                <span role="status" id="o-review-toggle">
                  暂无回看
                </span>
              ) : (
                <button
                  id="o-review-toggle"
                  aria-expanded={panel === "review"}
                  aria-controls="o-review"
                  onClick={(e) => toggle("review", e.currentTarget)}
                >
                  回看
                  <CaretDown />
                </button>
              )}
            </div>
            <div id="o-sources" aria-labelledby="o-sources-toggle" role="region" className="o-panel" hidden={panel !== "sources"}>
              {panel === "sources" && (
                <>
                  {story.prediction && <Reasons forecast={story.prediction} />}
                  <Citations
                    refs={Object.keys(story.sources)}
                    sources={story.sources}
                    open={open}
                    read={onOpenStory}
                    image={story.lead.image}
                    imageRef={imageRef ?? undefined}
                  />
                  <div className="o-credit">
                    <span>{story.mode === "extract" ? "日报摘编" : story.mode === "editorial" ? "AI 辅助编选" : "AI 编辑"}</span>
                    <a className="o-weekly-link" href={href(story.end)} target="_blank" rel="noreferrer">
                      完整周刊
                      <ArrowUpRight />
                    </a>
                    {story.lead.image && !imageRef && (
                      <a href={story.lead.image.sourceUrl} target="_blank" rel="noreferrer">
                        图源 · {story.lead.image.credit}
                        <ArrowUpRight />
                      </a>
                    )}
                  </div>
                </>
              )}
            </div>
            <div id="o-review" aria-labelledby="o-review-toggle" role="region" className="o-panel" hidden={panel !== "review"}>
              {panel === "review" &&
                (review.data ? (
                  <Review review={review.data} story={story} open={open} read={onOpenStory} href={href} />
                ) : review.status === "error" ? (
                  <Retry
                    message="回看暂时无法读取。"
                    retry={() => {
                      panelTrigger("review")?.focus({ preventScroll: true });
                      review.retry();
                    }}
                  />
                ) : (
                  <p className="o-empty r-load-line" role="status">
                    正在读取回看…
                  </p>
                ))}
            </div>
            {o.source && (
              <SourceReader
                item={o.source}
                close={dismiss}
                image={o.source.ref === imageRef ? story.lead.image : undefined}
                onOpenStory={onOpenStory && openOriginal}
              />
            )}
          </div>
        )}
      </div>
    </section>
  );
}
