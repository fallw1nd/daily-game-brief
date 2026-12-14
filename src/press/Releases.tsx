import { ArrowRight, ArrowUpRight, CalendarBlank, CaretDown, ImageSquare } from "@phosphor-icons/react";
import { Photo } from "../components/ReadingPhoto";
import { calendarReleaseType } from "../lib/calendar-release-type";
import { calendarTitle } from "../lib/calendar-title";
import { readingHref } from "../lib/reading";
import { calendarCards, type CalendarCard } from "../lib/calendar-cards";
import type { useCalendarFocus } from "../lib/calendar-focus";
import type { ReadingCalendar } from "../lib/reading-calendar";
import type { BriefEdition } from "../types";

// Generic source placeholders do not identify a region. The linked
// publication and the full date evidence remain available below.
const regionLabel = (region?: string) => (["来源所述范围", "来源所示地区"].includes(region ?? "") ? "" : region);
const dateLabel = (date: string) => (date.length === 10 ? date.slice(5).replace("-", ".") : date);
const offsetDay = (date: string, offset: number) => new Date(Date.parse(date) + 86400000 * offset).toISOString().slice(0, 10);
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
      {groups.slice(0, 3).map(({ item, variants }) => (
        <a key={item.id} href={"#" + anchor(item.id)}>
          <time>{dateLabel(item.date)}</time>
          <div>
            <strong>{calendarTitle(item.title, english).primary}</strong>
            <small>{[...new Set(variants.flatMap((v) => v.platforms))].join(" / ")}</small>
          </div>
          {item.cover && !item.cover.placeholder && <Photo asset={item.cover} preview english={english} />}
        </a>
      ))}
    </aside>
  );
}

function Release({ group: { item, variants }, english }: { group: CalendarCard; english: boolean }) {
  const name = calendarTitle(item.title, english);
  const t = (zh: string, en: string) => (english ? en : zh);
  return (
    <article id={anchor(item.id)} className="r-calendar-item" tabIndex={-1}>
      {item.cover && !item.cover.placeholder ? (
        <Photo asset={item.cover} cover english={english} />
      ) : (
        <div className="r-cover-unavailable">
          <ImageSquare />
          <span>{t("暂无核实封面", "No verified cover")}</span>
        </div>
      )}
      <div className="r-release-main">
        <time className="r-calendar-date" dateTime={item.date.length === 10 ? item.date : undefined} title={item.date}>
          {dateLabel(item.date)}
        </time>
        <h3>{name.primary}</h3>
        {name.original && (
          <p className="r-calendar-original" lang="en">
            {name.original}
          </p>
        )}
        {variants.map((variant) => (
          <div className="calendar-platform-record" key={variant.id} data-calendar-record={variant.id}>
            <p>
              {[variant.platforms.join(" / "), regionLabel(variant.region), calendarReleaseType(variant.releaseType, english)]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <div>
              <a className="r-source" href={variant.source.url} target="_blank" rel="noreferrer">
                {variant.source.label}
                <ArrowUpRight />
              </a>
              {variant.note && !english && (
                <details className="r-calendar-evidence">
                  <summary>
                    日期依据
                    <CaretDown />
                  </summary>
                  <p>{variant.note}</p>
                </details>
              )}
            </div>
            {!variant.cover && variant.coverNote && !english && <small>{variant.coverNote}</small>}
          </div>
        ))}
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
  english: boolean;
}

export function Releases({ edition, groups, focus, calendar, state, retry, english }: ReleasesProps) {
  const t = (zh: string, en: string) => (english ? en : zh);
  const review = edition.sourceReport?.calendarReview;
  const incomplete = review && [...review.pages, ...review.platforms].some((row) => row.status === "deferred");
  const selection = calendarCards(focus.selected).length;
  const total = focus.totalCards;
  return (
    <section className="r-calendar" id="upcoming" tabIndex={-1} aria-labelledby="r-calendar-title">
      <header className="r-section-heading">
        <div>
          <h2 id="r-calendar-title">{t("发售日历", "Release calendar")}</h2>
          <span className="r-range">
            {dateLabel(offsetDay(edition.date, 1))} — {dateLabel(offsetDay(edition.date, 15))}
          </span>
        </div>
        <span className="r-sr-only">
          {t(groups.length + " 个游戏日程", groups.length + (groups.length === 1 ? " game date" : " game dates"))}
        </span>
        {focus.status === "available" && total > selection && (
          <div className="calendar-focus-control">
            <span className="r-sr-only">
              {t("重点 " + selection + " 项 / 已收录 " + total + " 项", selection + " focus releases / " + total + " plans")}
            </span>
            <button aria-expanded={focus.expanded} aria-controls="r-release-list" onClick={focus.toggle}>
              {focus.expanded ? t("只看重点", "Show focus") : t("全部 " + total + " 项", "All " + total)}
              <CaretDown />
            </button>
          </div>
        )}
      </header>
      {focus.status === "unavailable" && (
        <p className="r-calendar-note">
          {t("重点筛选暂不可用，已显示全部日程。", "Focus selection unavailable. Showing all plans.")}
        </p>
      )}
      {!calendar && incomplete && (
        <p className="r-calendar-note r-warning">
          {t("本期日历尚未完成复核，部分日期沿用往期。", "Calendar review is incomplete. Some dates are carried forward.")}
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
                <button className="r-button" onClick={retry}>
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
          <Release key={group.item.id} group={group} english={english} />
        ))}
      </div>
    </section>
  );
}
