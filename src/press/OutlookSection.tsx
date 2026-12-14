import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, CaretDown, CaretRight } from "@phosphor-icons/react";
import { Photo } from "../components/ReadingPhoto";
import { readingStatus } from "../lib/reading";
import { useOutlook, outlookDate, type OutlookReader, type OutlookReview, type OutlookSource, type Sources } from "../outlook";
import { Headline } from "./News";
import { Sheet } from "./Sheet";

const shortDate = (day: string) => Number(day.slice(5, 7)) + " 月 " + Number(day.slice(8)) + " 日";
const dayBefore = (day: string, n: number) => new Date(Date.parse(day) - 86400000 * n).toISOString().slice(0, 10);
function weekLabel(end: string, year = false) {
  const start = dayBefore(end, 6);
  const month = start.slice(0, 7) === end.slice(0, 7);
  return (
    (year ? start.slice(0, 4) + " 年 " : "") + shortDate(start) + " — " + (month ? Number(end.slice(8)) + " 日" : shortDate(end))
  );
}

type Open = (ref: string) => void;

function Citations({ sources, refs, open }: { sources: Sources; refs: string[]; open: Open }) {
  return (
    <ul className="o-citations">
      {[...new Set(refs)].map((id) => {
        const row = sources[id];
        return (
          <li key={id}>
            <button onClick={() => open(id)} aria-haspopup="dialog">
              <span>
                <time dateTime={row.day}>{row.day.replaceAll("-", ".")}</time>
                {row.rumor && <b className="r-warning">未经证实</b>}
                {row.links[0]?.label}
              </span>
              <strong>{row.headline}</strong>
              <CaretRight />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function SourceReader({ item, close }: { item: OutlookSource; close: () => void }) {
  return (
    <Sheet title={<span>报道依据　{item.day.replaceAll("-", ".")}</span>} label={item.headline} english={false} onDismiss={close}>
      <div className="r-sheet-body" role="region" tabIndex={0} aria-label="报道内容">
        <div className="r-story-detail o-evidence" lang="zh-CN">
          <div className="r-kicker">
            <span className={item.rumor ? "r-warning" : ""}>{readingStatus(item.grade, false)}</span>
            {item.time !== "verified" && <span>{item.time === "date_only" ? "仅核日期" : "时间待核"}</span>}
          </div>
          <h2>
            <Headline text={item.headline} />
          </h2>
          {item.excerpt && <p className="r-summary">{item.excerpt}</p>}
          <div className="o-source-links">
            {item.links.map((link, i) => (
              <a key={link.url + i} href={link.url} target="_blank" rel="noreferrer">
                {link.label}
                <ArrowUpRight />
              </a>
            ))}
          </div>
          <a className="o-original" href={item.href} target="_blank" rel="noreferrer">
            打开原期报道
            <ArrowUpRight />
          </a>
        </div>
      </div>
    </Sheet>
  );
}

function Disclosure({ children, label }: { children: ReactNode; label: string }) {
  return (
    <details>
      <summary>
        {label}
        <CaretDown />
      </summary>
      {children}
    </details>
  );
}

function Review({ review, open }: { review: OutlookReview; open: Open }) {
  if (!review.results.length && !review.followups.length) return <p className="o-empty">这周暂无可回看的内容。</p>;
  return (
    <>
      {review.results.map(({ key, status, check, end, until, forecast }) => (
        <article key={key}>
          <header>
            <strong data-outcome={check?.verdict ?? status}>
              {check?.verdict ?? (status === "pending" ? "观察期内" : "待核查")}
            </strong>
            <span>
              {end} 提出　观察至 {until}
            </span>
          </header>
          <h4>{forecast.subject}</h4>
          <p>{forecast.claim}</p>
          {check && <p>{check.reason}</p>}
          {check?.quote && <blockquote>{check.quote}</blockquote>}
          <Disclosure label="核验依据">
            <p>{forecast.check}</p>
            <Citations sources={review.sources} refs={[...(check?.refs ?? []), ...forecast.refs]} open={open} />
          </Disclosure>
        </article>
      ))}
      {review.followups.map(({ previousEnd, end, original, update }) => (
        <article key={previousEnd + end}>
          <header>
            <strong>后续报道</strong>
            <span>
              {previousEnd} — {end}
            </span>
          </header>
          <h4>{update.title}</h4>
          <p>{update.body}</p>
          {update.unknown && <p>{update.unknown}</p>}
          <Disclosure label="前情与来源">
            <p>{original.title}</p>
            <Citations sources={review.sources} refs={[...update.refs, ...original.refs]} open={open} />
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

export function OutlookSection({ english, reader }: { english: boolean; reader?: OutlookReader }) {
  const section = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  const o = useOutlook({ enabled: near, reader });
  const { story, status, dates, end, panel, review } = o;
  const position = end ? dates.indexOf(end) : -1;
  const selected = position !== -1 && end ? end : "";
  const sourceRef = useRef(o.source);
  const closing = useRef(false);
  const goBack = useRef(o.close);

  useEffect(() => {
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
  }, []);

  // Opening a citation adds a history step without scrolling to an anchor.
  // The full edition opens separately, keeping the active panel and position.
  useLayoutEffect(() => {
    sourceRef.current = o.source;
    goBack.current = o.close;
  });
  useEffect(() => {
    function back() {
      closing.current = false;
      if (sourceRef.current && !window.history.state?.outlookCitation) goBack.current();
    }
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  function open(id: string) {
    if (!o.openSource(id)) return;
    window.history.pushState({ ...window.history.state, outlookCitation: { id, end, panel } }, "");
  }
  function dismiss() {
    if (!window.history.state?.outlookCitation) {
      o.close();
      return;
    }
    if (!closing.current) {
      closing.current = true;
      window.history.back();
    }
  }
  // Restore a citation on Forward. The review's data is deliberately fetched
  // only after opening the review panel.
  useEffect(() => {
    const saved = window.history.state?.outlookCitation;
    if (!story || !saved || saved.end !== end || o.source) return;
    if (saved.panel && saved.panel !== panel) o.toggle(saved.panel);
    else if (!panel || panel === "sources" || review.data) o.openSource(saved.id);
  });

  function select(next?: string) {
    if (!o.select(next)) return;
    const bar = section.current!;
    const offset = parseFloat(getComputedStyle(bar).scrollMarginTop);
    if (Math.abs(bar.getBoundingClientRect().top - offset) > 2) {
      const motion = window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches;
      bar.scrollIntoView({ block: "start", behavior: motion ? "smooth" : "instant" });
    }
  }
  const hasDate = outlookDate(window.location.hash) !== null;
  return (
    <section className="r-outlook" id="outlook" ref={section} tabIndex={-1} aria-labelledby="o-title" data-state={status}>
      <header className="r-section-heading">
        <div>
          <h2 id="o-title">{english ? "Outlook" : "风向"}</h2>
          {dates.length > 0 && (
            <label className="o-select">
              <span lang="zh-CN">{selected ? weekLabel(selected) : "选择周次"}</span>
              <CaretDown />
              <select aria-label={english ? "Select week" : "选择周次"} value={selected} onChange={(e) => select(e.target.value)}>
                {!selected && (
                  <option disabled value="">
                    选择周次
                  </option>
                )}
                {dates.map((date) => (
                  <option key={date} value={date}>
                    {weekLabel(date, true)}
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
              onClick={() => select(position === 1 ? undefined : dates[position - 1])}
            >
              <ArrowRight />
            </button>
          </div>
        )}
      </header>
      <div lang="zh-CN">
        {status === "loading" && (
          <p className="o-empty r-load-line" role="status">
            风向加载中…
          </p>
        )}
        {status === "error" && <Retry message="本周风向暂时无法读取。" retry={o.retry} />}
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
          <div className="o-issue" key={story.end}>
            <div className="o-lead">
              <div className="o-copy">
                <h3 aria-live={near || hasDate ? "polite" : "off"}>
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
                    <button key={event.ref + event.date} aria-haspopup="dialog" onClick={() => open(event.ref)}>
                      <time dateTime={event.date}>{shortDate(event.date)}</time>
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
                      至 {shortDate(story.until)}　把握{story.prediction.confidence === "中" ? "中等" : "较低"}
                    </span>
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
            <div className="o-tools">
              <button aria-expanded={panel === "sources"} aria-controls="o-sources" onClick={() => o.toggle("sources")}>
                依据与来源
                <CaretDown />
              </button>
              <button aria-expanded={panel === "review"} aria-controls="o-review" onClick={() => o.toggle("review")}>
                回看
                <CaretDown />
              </button>
            </div>
            <div id="o-sources" className="o-panel" hidden={panel !== "sources"}>
              {panel === "sources" && (
                <>
                  {story.prediction && (
                    <dl className="o-reasons">
                      <div>
                        <dt>依据</dt>
                        <dd>{story.prediction.why}</dd>
                      </div>
                      <div>
                        <dt>变数</dt>
                        <dd>{story.prediction.change}</dd>
                      </div>
                      <div>
                        <dt>核验</dt>
                        <dd>{story.prediction.check}</dd>
                      </div>
                    </dl>
                  )}
                  <Citations refs={Object.keys(story.sources)} sources={story.sources} open={open} />
                  <div className="o-credit">
                    <span>{story.mode === "extract" ? "日报摘编" : story.mode === "editorial" ? "AI 辅助编选" : "AI 编辑"}</span>
                    {story.lead.image && (
                      <a href={story.lead.image.sourceUrl} target="_blank" rel="noreferrer">
                        图源 · {story.lead.image.credit}
                        <ArrowUpRight />
                      </a>
                    )}
                  </div>
                </>
              )}
            </div>
            <div id="o-review" className="o-panel" hidden={panel !== "review"}>
              {panel === "review" &&
                (review.data ? (
                  <Review review={review.data} open={open} />
                ) : review.status === "error" ? (
                  <Retry message="回看暂时无法读取。" retry={review.retry} />
                ) : (
                  <p className="o-empty r-load-line" role="status">
                    正在读取回看…
                  </p>
                ))}
            </div>
            {o.source && <SourceReader item={o.source} close={dismiss} />}
          </div>
        )}
      </div>
    </section>
  );
}
