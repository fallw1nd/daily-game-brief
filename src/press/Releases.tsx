import { ArrowRight, ArrowUpRight, CalendarBlank, CaretDown, ImageSquare } from "@phosphor-icons/react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { Photo } from "../components/ReadingPhoto";
import { sameYear, shiftDay, weekday } from "../lib/calendar-dates";
import { calendarReleaseType } from "../lib/calendar-release-type";
import { calendarTitle } from "../lib/calendar-title";
import { readingHref } from "../lib/reading";
import { fragment, releaseAnchor } from "../lib/reader-location";
import type { CalendarCard } from "../lib/calendar-cards";
import type { useCalendarFocus } from "../lib/calendar-focus";
import { calendarDate, type ReadingCalendar } from "../lib/reading-calendar";
import type { BriefEdition } from "../types";

// Generic source placeholders do not identify a region. The linked
// publication and the full date evidence remain available below.
const regionLabel = (region?: string) => (["来源所述范围", "来源所示地区"].includes(region ?? "") ? "" : region);
const dateLabel = (date: string, year = false) => (date.length === 10 ? date.slice(year ? 0 : 5).replaceAll("-", ".") : date);
const anchor = (id: string) => "release-" + id;

export function ReleaseIndex({ groups, english }: { groups: CalendarCard[]; english: boolean }) {
  if (!groups.length) return null;
  return (
    <aside className="r-release-index">
      <a href="#upcoming">
        <h2>
          <CalendarBlank />
          {english ? "Releases" : "发售日历"}
        </h2>
        <ArrowRight />
      </a>
      {groups.slice(0, 3).map(({ item, variants }) => {
        const name = calendarTitle(item.title, english);
        return (
          <a key={item.id} href={"#" + anchor(item.id)}>
            {/^(?:\d{4}-)?\d{2}[.-]\d{2}$/.test(item.date) ? (
              <time dateTime={item.date.replace(".", "-")}>{dateLabel(item.date)}</time>
            ) : (
              <span className="r-calendar-range">{item.date}</span>
            )}
            <div>
              <strong lang={name.primaryLang}>{name.primary}</strong>
              <small>{[...new Set(variants.flatMap((v) => v.platforms))].join(" / ")}</small>
            </div>
            {item.cover && !item.cover.placeholder && <Photo asset={item.cover} preview english={english} />}
          </a>
        );
      })}
    </aside>
  );
}

function Release({
  group: { item, variants },
  english,
  day,
  hash,
}: {
  group: CalendarCard;
  english: boolean;
  day: string;
  hash: string;
}) {
  const name = calendarTitle(item.title, english);
  const date = calendarDate(item.date, day);
  const t = (zh: string, en: string) => (english ? en : zh);
  return (
    <article
      id={anchor(item.id)}
      className="r-calendar-item"
      tabIndex={-1}
      aria-current={hash === "#" + anchor(item.id) ? "location" : undefined}
    >
      {item.cover && !item.cover.placeholder ? (
        <Photo asset={item.cover} cover english={english} />
      ) : (
        <div className="r-cover-unavailable">
          <ImageSquare />
          <span>{t("暂无核实封面", "No verified cover")}</span>
        </div>
      )}
      <div className="r-release-main">
        {date ? (
          <time className="r-calendar-date" dateTime={date} title={date}>
            {dateLabel(date, !sameYear(date, day))}
            <span>{weekday(date, english)}</span>
          </time>
        ) : (
          <span className="r-calendar-date">{item.date}</span>
        )}
        <h3 lang={name.primaryLang}>{name.primary}</h3>
        {name.original && (
          <p className="r-calendar-original" lang={name.originalLang ?? "en"}>
            {name.original}
          </p>
        )}
        {variants.map((variant) => {
          const platforms = variant.platforms.join(" / ");
          const info = [regionLabel(variant.region), calendarReleaseType(variant.releaseType, english)].filter(Boolean).join(" · ");
          const context = name.primary + " · " + platforms;
          return (
            <div
              className="calendar-platform-record"
              key={variant.id}
              data-calendar-record={variant.id}
              id={variant === variants[0] ? undefined : anchor(variant.id)}
              tabIndex={variant === variants[0] ? undefined : -1}
              aria-current={variant !== variants[0] && hash === "#" + anchor(variant.id) ? "location" : undefined}
            >
              <p className="r-plan-info">
                <span>{platforms}</span>
                {info && <span>{info}</span>}
              </p>
              <div>
                <a
                  className="r-source"
                  href={variant.source.url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={variant.source.label + " · " + context}
                >
                  {variant.source.label}
                  <ArrowUpRight aria-hidden="true" />
                </a>
                {variant.note && !english && (
                  <details className="r-calendar-evidence">
                    <summary aria-label={"日期依据 · " + context}>
                      日期依据
                      <CaretDown aria-hidden="true" />
                    </summary>
                    <p>{variant.note}</p>
                  </details>
                )}
              </div>
              {!variant.cover && variant.coverNote && !english && <small>{variant.coverNote}</small>}
            </div>
          );
        })}
      </div>
    </article>
  );
}

interface ReleasesProps {
  edition: BriefEdition;
  groups: CalendarCard[];
  focus: ReturnType<typeof useCalendarFocus>;
  calendar?: ReadingCalendar;
  state: "loading" | "ready" | "error";
  retry?: () => void;
  positionSection: (id: string) => void;
  english: boolean;
}

export function Releases({ edition, groups: visibleGroups, focus, calendar, state, retry, positionSection, english }: ReleasesProps) {
  const t = (zh: string, en: string) => (english ? en : zh);
  const review = edition.sourceReport?.calendarReview;
  const incomplete = review && [...review.pages, ...review.platforms].some((row) => row.status === "deferred");
  const { selectedCards: selection, totalCards: total } = focus;
  const from = shiftDay(edition.date, 1);
  const to = shiftDay(edition.date, 15);
  const section = useRef<HTMLElement>(null);
  const visited = useRef("");
  const id = typeof window === "undefined" ? "" : fragment(window.location);
  const targeted = releaseAnchor(id) && (calendar?.items ?? edition.upcoming).some((item) => anchor(item.id) === id);
  const outsideFocus = targeted && focus.status === "available" && !focus.selected.some((item) => anchor(item.id) === id);
  // A late manifest must not unmount a linked row or its open date evidence
  // even for a single commit while the selected subset is taking effect.
  const groups = outsideFocus ? focus.allCards : visibleGroups;
  function toggleFocus() {
    if (focus.expanded && outsideFocus && fragment(window.location) === id) {
      // Collapse in place without appending history or stealing button focus.
      const oldURL = window.location.href;
      window.history.replaceState(window.history.state, "", "#upcoming");
      window.dispatchEvent(new HashChangeEvent("hashchange", { oldURL, newURL: window.location.href }));
    }
    focus.toggle();
  }
  // A permalink copied from "all" may otherwise have no target after reload.
  // Re-evaluate when the manifest arrives and switches to the focus subset.
  useLayoutEffect(() => {
    if (!targeted) {
      visited.current = "";
      return;
    }
    if (outsideFocus && !focus.expanded) focus.showAll();
    const key = edition.id + "#" + id;
    if (visited.current === key) return;
    const target = document.getElementById(id);
    if (target && section.current?.contains(target)) {
      visited.current = key;
      target.focus({ preventScroll: true });
    }
  }, [id, targeted, outsideFocus, edition.id, focus.expanded, focus.showAll]);
  // Use the reader's single layout observer so a delayed masthead or font
  // cannot obscure the release. The first reader input cancels alignment.
  useEffect(() => {
    if (targeted) positionSection(id);
  }, [targeted, id, edition.id, positionSection]);
  return (
    <section ref={section} className="r-calendar" id="upcoming" tabIndex={-1} aria-labelledby="r-calendar-title">
      <header className="r-section-heading">
        <div>
          <h2 id="r-calendar-title">{t("发售日历", "Release calendar")}</h2>
          <span className="r-range">
            <time dateTime={from}>{dateLabel(from, !sameYear(edition.date, from))}</time>
            {" — "}
            <time dateTime={to}>{dateLabel(to, !sameYear(from, to))}</time>
          </span>
        </div>
        <span className="r-sr-only" role="status">
          {t(groups.length + " 个游戏日程", groups.length + (groups.length === 1 ? " game date" : " game dates"))}
        </span>
        {focus.status === "available" && total > selection && (
          <div className="calendar-focus-control">
            <span className="r-sr-only" id="r-focus-count">
              {t(
                "重点 " + selection + " 项 / 已收录 " + total + " 项",
                selection +
                  (selection === 1 ? " focus release / " : " focus releases / ") +
                  total +
                  (total === 1 ? " plan" : " plans")
              )}
            </span>
            <button
              aria-expanded={focus.expanded}
              aria-controls="r-release-list"
              aria-describedby="r-focus-count"
              onClick={toggleFocus}
            >
              {focus.expanded ? t("只看重点", "Show focus") : t("全部 " + total + " 项", "All " + total)}
              <CaretDown />
            </button>
          </div>
        )}
      </header>
      {focus.status === "unavailable" && total > 0 && (
        <p className="r-calendar-note">
          {t("重点筛选暂不可用，已显示全部日程。", "Focus selection unavailable. Showing all plans.")}
        </p>
      )}
      {!calendar && incomplete && (
        <p className="r-calendar-note r-warning">
          {t("本期日历尚未完成复核，部分日期可能沿用往期。", "Calendar review is incomplete. Some dates may be carried forward.")}
        </p>
      )}
      {calendar && total > 0 && (
        <p className="r-calendar-note r-warning">
          {t(
            "沿用 " + calendar.sourceDate + " 的计划，本期未重新核验。",
            "Plans from " + calendar.sourceDate + ", not reverified. "
          )}
          <a href={readingHref(calendar.sourceId, "upcoming", english)}>
            {t("查看原期日历", "View source edition")}
            <ArrowRight />
          </a>
        </p>
      )}
      {!groups.length && (
        <div className="r-calendar-empty" role="status">
          {state === "loading" ? (
            t("正在读取日历…", "Loading release calendar…")
          ) : state === "error" ? (
            <>
              {t("发售日历暂时无法读取。", "Release calendar unavailable.")}{" "}
              {retry && (
                <button
                  className="r-button"
                  onClick={() => {
                    section.current?.focus({ preventScroll: true });
                    retry();
                  }}
                >
                  {t("重试", "Retry")}
                </button>
              )}
            </>
          ) : total ? (
            t("暂无重点发售。", "No focus releases.")
          ) : (
            t("这 15 天内暂无收录。", "No releases recorded for these 15 days.")
          )}
        </div>
      )}
      <div className="r-calendar-list" id="r-release-list">
        {groups.map((group) => (
          <Release key={group.item.id} group={group} english={english} day={edition.date} hash={"#" + id} />
        ))}
      </div>
    </section>
  );
}
