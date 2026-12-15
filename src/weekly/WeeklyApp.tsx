import { useEffect, useRef, useState, type MouseEvent } from "react";
import { ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, CaretDown } from "@phosphor-icons/react";
import { ReadingFrame } from "../components/ReadingFrame";
import { Photo } from "../components/ReadingPhoto";
import { readingHref, readingStatus } from "../lib/reading";
import { fragment, primaryClick, readingRowShift } from "../lib/reader-location";
import type { ImageAsset } from "../types";
import { sameYear, shiftDay, weekday } from "../lib/calendar-dates";
import { legacyOutlookHref } from "../outlook/location";
import { weeklyHref, withArchiveFilters } from "../lib/weekly-location";
import { readWeekly, weeklyDates, type WeeklyIssue } from "./catalog";
import { imageReference, sourceLabel } from "./credit";
import "./weekly.css";

const md = (day: string, reference = day) => day.slice(sameYear(day, reference) ? 5 : 0).replaceAll("-", ".");
function issueLabel(day: string) {
  const start = shiftDay(day, -6);
  return start.replaceAll("-", ".") + " – " + md(day, start);
}
const origin = { pilot: "模拟试刊", ai: "AI 编辑", editorial: "AI 辅助编选", extract: "日报摘编" };
type OfflineImages = Record<string, string>;

// A browser can discard the weekly document while the original daily report
// is open. Remember the exact occurrence (one story can support two claims)
// on this history entry only, without changing its URL or intercepting links.
function leaveForOriginal(event: MouseEvent<HTMLAnchorElement>, end: string) {
  if (!primaryClick(event)) return;
  const link = event.currentTarget;
  const page = link.closest("#weekly");
  if (!page || link.origin !== window.location.origin) return;
  const weeklyReturn = {
    end,
    ref: fragment(link),
    index: [...page.querySelectorAll(".ww-origin")].indexOf(link),
    opened: [...page.querySelectorAll("details")].flatMap((item, i) => item.open ? [i] : []),
    top: link.getBoundingClientRect().top,
  };
  window.history.replaceState({ ...window.history.state, weeklyReturn }, "");
}

function restoreOriginal(end: string) {
  const saved = window.history.state?.weeklyReturn;
  if (!saved) return false;
  const state = { ...window.history.state };
  delete state.weeklyReturn;
  window.history.replaceState(state, "");
  if (saved.end !== end || !Number.isInteger(saved.index) || !Number.isFinite(saved.top) || !Array.isArray(saved.opened)) return false;
  const page = document.getElementById("weekly");
  const link = page?.querySelectorAll<HTMLAnchorElement>(".ww-origin")[saved.index];
  if (!page || !link || fragment(link) !== saved.ref) return false;
  page.dataset.restoring = "";
  page.querySelectorAll("details").forEach((item, i) => { if (saved.opened.includes(i)) item.open = true; });
  const detail = link.closest("details");
  if (detail) detail.open = true;
  link.focus({ preventScroll: true });
  const rect = link.getBoundingClientRect();
  delete page.dataset.restoring;
  const shift = readingRowShift(link, saved.top, rect);
  if (rect.height && Math.abs(shift) > 1) window.scrollBy({ top: shift, behavior: "instant" });
  return true;
}

function Citations({ issue, refs, image }: { issue: WeeklyIssue; refs: string[]; image?: ImageAsset }) {
  const filters = new URLSearchParams(window.location.search);
  return <ul className="ww-sources">{refs.map(ref => {
    const source = issue.sources[ref];
    return <li key={ref}>
      <div className="ww-meta">
        <time dateTime={source.day}>日报 {source.day.replaceAll("-", ".")}</time>
        <span className={source.rumor ? "r-warning" : undefined}>{readingStatus(source.grade, false)}</span>
        {source.time !== "verified" && <span className={source.time === "date_only" ? undefined : "r-warning"}>{source.time === "date_only" ? "仅核日期" : "时间待核"}</span>}
      </div>
      <a className="ww-origin" href={withArchiveFilters(readingHref(source.editionId, ref), filters)}
        onClick={event => leaveForOriginal(event, issue.end)}>{source.headline}<ArrowRight /></a>
      {source.excerpt && !source.headline.includes(source.excerpt) && <div className="ww-quote">“{source.excerpt}”</div>}
      <div className="ww-external">{source.links.map((link, i) =>
        <a href={link.url} key={i} target="_blank" rel="noreferrer">{sourceLabel(link, image)}<ArrowUpRight /></a>
      )}</div>
    </li>;
  })}</ul>;
}

function Evidence({ issue, refs, subject, image }: { issue: WeeklyIssue; refs: string[]; subject:string; image?: ImageAsset }) {
  if (!refs.length) return null;
  const label = (image ? "报道与图源" : "引用报道") + " · " + refs.length;
  return <details className="ww-details">
    <summary aria-label={label + " · " + subject}>{label}<CaretDown /></summary>
    <Citations issue={issue} refs={refs} image={image} />
  </details>;
}

function Highlight({ issue, index, images }: { issue: WeeklyIssue; index: number; images?: OfflineImages }) {
  const h = issue.highlights[index];
  const photo = index === 0 ? issue.image : h.image;
  const shared = imageReference(photo, h.refs, issue.sources);
  return <>
    {index === 0 ? <h1 className={h.title.startsWith("《") ? "r-hanging" : undefined}>{h.title}</h1> : <h3>{h.title}</h3>}
    {photo && <Photo asset={photo} localSource={images?.[photo.url]} lead={index === 0} english={false} preview={!!shared} />}
    <div className="ww-copy">
      <p>{h.body}</p>
      {h.unknown && <p className="ww-unknown">{h.unknown}</p>}
    </div>
    <Evidence issue={issue} refs={h.refs} subject={h.title} image={shared ? photo : undefined} />
  </>;
}

function Agenda({ issue }: { issue: WeeklyIssue }) {
  const dates = [...new Set(issue.schedule.map(item => item.date))].sort();
  const start = shiftDay(issue.end, 1);
  return <section id="schedule" tabIndex={-1}>
    <header className="ww-heading"><h2>已公布日程</h2><span>{md(start, issue.end)} – {md(issue.until, start)}</span></header>
    {dates.map(date => <div className="ww-day" key={date}>
      <time dateTime={date}>{md(date)}<span>{weekday(date)}</span></time>
      <div>{issue.schedule.filter(s => s.date === date).map(item =>
        <details key={item.ref} className="ww-date">
          <summary aria-label={md(date) + " " + weekday(date) + " " + item.title}>
            <span>{item.title}</span><CaretDown />
          </summary>
          <Citations issue={issue} refs={[item.ref]} />
        </details>
      )}</div>
    </div>)}
  </section>;
}

type Href = (end: string) => string;
function WeeklyEdition({ issue, href, images }: { issue: WeeklyIssue; href: Href; images?: OfflineImages }) {
  const pos = weeklyDates.indexOf(issue.end);
  const older = weeklyDates[pos + 1];
  const newer = weeklyDates[pos - 1];
  const sections = [
    { id: "highlights", label: "其他进展", size: issue.highlights.length - 1 },
    { id: "schedule", label: "已公布日程", size: issue.schedule.length },
    { id: "forecasts", label: "下周预测", size: issue.forecasts.length },
    { id: "reviews", label: "上期回看", size: issue.reviews.length },
  ].filter(s => s.size);

  return <>
    <div className="ww-bar">
      <div className="ww-title"><strong>游戏圈周刊</strong><span>{origin[issue.mode]}</span></div>
      <div className="ww-period">
        {older && <a href={href(older)} aria-label="上一期周刊"><ArrowLeft /></a>}
        {weeklyDates.length === 1 ? <time dateTime={issue.end}>{issueLabel(issue.end)}</time> : <label>
          <time dateTime={issue.end} aria-hidden="true">{issueLabel(issue.end)}</time>
          <select aria-label="选择周刊" value={issue.end} onChange={e => window.location.assign(href(e.target.value))}>
            {weeklyDates.map(day => <option key={day} value={day}>{issueLabel(day)}</option>)}
          </select><CaretDown />
        </label>}
        {newer && <a href={href(newer)} aria-label="下一期周刊"><ArrowRight /></a>}
      </div>
      {sections.length > 1 && <nav className="ww-jump" aria-label="周刊栏目">
        {sections.map(s => <a key={s.id} href={"#" + s.id}>{s.label}<span>{s.size}</span></a>)}
      </nav>}
    </div>

    <article className="ww-lead" id="lead" tabIndex={-1}>
      <Highlight issue={issue} index={0} images={images} />
    </article>

    <div className="ww-grid">
      {issue.highlights.length > 1 && <section id="highlights" tabIndex={-1} className="ww-news" aria-label="本周其他进展">
        <h2>其他进展</h2>
        {issue.highlights.slice(1).map((h, i) => <article key={h.title}>
          <Highlight issue={issue} index={i + 1} images={images} />
        </article>)}
      </section>}
      {(issue.schedule.length > 0 || issue.forecasts.length > 0) && <div className="ww-outlook">
        {issue.schedule.length > 0 && <Agenda issue={issue} />}
        {issue.forecasts.length > 0 && <section id="forecasts" tabIndex={-1}>
          <header className="ww-heading"><h2>下周预测</h2><time dateTime={issue.until}>核查至 {md(issue.until, issue.end)} 日报</time></header>
          {issue.forecasts.map(p => <article className="ww-prediction" key={p.id} id={p.id} tabIndex={-1}>
            <div className="ww-heading"><h3>{p.subject}</h3><span>信心{p.confidence === "低" ? "较低" : "中等"}</span></div>
            <p>{p.claim}</p>
            <details className="ww-details">
              <summary aria-label={"依据与核查条件 · " + p.subject}>依据与核查条件<CaretDown /></summary>
              <dl>
                <dt>依据</dt><dd>{p.why}</dd>
                <dt>何时改变判断</dt><dd>{p.change}</dd>
                <dt>如何核查</dt><dd>{p.check}</dd>
              </dl>
              <Citations issue={issue} refs={p.refs} />
              {newer === issue.until && <a className="ww-follow" href={href(newer) + "#review-" + p.id}>查看下期核查<ArrowRight /></a>}
            </details>
          </article>)}
        </section>}
      </div>}
      {issue.reviews.length > 0 && <section id="reviews" className="ww-reviews" tabIndex={-1}>
        <h2>上期回看</h2>
        {issue.reviews.map(r => <article key={r.id} id={"review-" + r.id} tabIndex={-1}>
          <div className="ww-heading"><h3>{r.subject}</h3><span className="ww-verdict" data-verdict={r.verdict}>{r.verdict}</span></div>
          <a className="ww-original-claim" href={href(r.previousEnd) + "#" + r.id}>{r.claim}<ArrowUpRight /></a>
          <p>{r.reason}</p>
          {r.quote && <blockquote>{r.quote}</blockquote>}
          <Evidence issue={issue} refs={r.refs} subject={r.subject} />
        </article>)}
      </section>}
    </div>
    <footer className="ww-footer">
      {older && <a href={href(older)}><ArrowLeft />上期</a>}
      {newer && <a href={href(newer)}>下期<ArrowRight /></a>}
      <a href="#weekly">返回顶部<ArrowUp /></a>
    </footer>
  </>;
}

export default function WeeklyApp({ offlineCovers }: { offlineCovers?: Record<string, string> }) {
  const params = new URLSearchParams(window.location.search);
  const requested = params.get("weekly");
  const end = !requested || requested === "latest" ? weeklyDates[0] : requested;
  const editionId = params.get("edition") || undefined;
  const english = params.get("backLang") === "en" || params.get("lang") === "en";
  const href = (date: string) => weeklyHref(date, editionId, english, offlineCovers ? "" : undefined, params);
  const daily = withArchiveFilters(readingHref(editionId, undefined, english), params);
  const outlook = !offlineCovers && legacyOutlookHref(new URL(window.location.href));
  const [issue, setIssue] = useState<WeeklyIssue>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const page = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!weeklyDates.includes(end)) return;
    let active = true;
    setFailed(false);
    void readWeekly(end).then(value => {
      if (!active) return;
      if (!offlineCovers && (!requested || requested === "latest")) {
        const url = new URL(window.location.href);
        url.searchParams.set("weekly", end);
        window.history.replaceState(window.history.state, "", url);
      }
      setIssue(value);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [end, retry]);

  useEffect(() => {
    document.title = issue ? "游戏圈周刊 · " + issueLabel(issue.end) : "游戏圈周刊";
    if (!issue) return;
    const follow = () => {
      const anchor = document.getElementById(fragment(window.location));
      if (anchor?.closest("#weekly")) {
        const detail = anchor.matches(".ww-prediction") && anchor.querySelector("details");
        if (detail) detail.open = true;
        anchor.scrollIntoView({ block: "start" });
        anchor.focus({ preventScroll: true });
      }
    };
    // The issue is mounted. A deferred first jump could reopen a disclosure
    // already closed with Escape after a same-document hash change.
    if (!restoreOriginal(issue.end)) follow();
    const resume = (event: PageTransitionEvent) => { if (event.persisted) restoreOriginal(issue.end); };
    window.addEventListener("pageshow", resume);
    const indicator = page.current?.querySelector<HTMLElement>(".r-reading-progress");
    let progress = 0;
    const measure = () => {
      progress = 0;
      const height = document.documentElement.scrollHeight - window.innerHeight;
      indicator?.style.setProperty("--r-progress", String(height > 0 ? Math.min(1, Math.max(0, window.scrollY / height)) : 0));
    };
    const schedule = () => { if (!progress) progress = requestAnimationFrame(measure); };
    schedule();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    if (page.current) observer?.observe(page.current);
    window.addEventListener("hashchange", follow);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(progress);
      observer?.disconnect();
      window.removeEventListener("pageshow", resume);
      window.removeEventListener("hashchange", follow);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [issue]);

  return <ReadingFrame pageRef={page} skipHref={issue ? "#lead" : "#weekly"} skipLabel="跳到周刊正文" navigation={
    <nav aria-label="主导航">
      <a href={daily}>{english ? "英文日报" : "日报"}</a>
      <a href={daily + "#upcoming"}>发售日历</a>
      {outlook && <a href={outlook}>风向</a>}
      <a href={daily + "#archive"}>往期日报</a>
    </nav>
  }>
    <main id="weekly" className="ww r-container" tabIndex={-1} onKeyDown={event => {
      if (event.key !== "Escape" || event.defaultPrevented || !(event.target instanceof Element)) return;
      const details = event.target.closest<HTMLDetailsElement>("details[open]");
      if (details) {
        event.preventDefault();
        details.open = false;
        details.querySelector("summary")?.focus();
      }
    }}>
      {issue ? <WeeklyEdition issue={issue} href={href} images={offlineCovers} /> :
        <div className="ww-state" role={failed ? "alert" : "status"}>
          {!weeklyDates.includes(end) ? <><h1>这期周刊尚未收录</h1>
            <a href={weeklyDates.length ? href(weeklyDates[0]) : daily}>{weeklyDates.length ? "查看最新周刊" : "返回日报"}<ArrowRight /></a></>
            : failed ? <><h1>周刊暂时无法读取</h1><button className="r-button" onClick={() => {
              document.getElementById("weekly")?.focus({preventScroll: true});
              setRetry(v => v + 1);
            }}>重试</button></>
              : "正在读取周刊…"}
        </div>}
    </main>
  </ReadingFrame>;
}
