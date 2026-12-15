import { ArrowRight, CaretDown, ImageSquare } from "@phosphor-icons/react";
import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CalendarSource } from "../components/CalendarSource";
import { CalendarFocusControl } from "../components/CalendarFocusControl";
import { Photo } from "../components/ReadingPhoto";
import { sameYear, shiftDay, weekday } from "../lib/calendar-dates";
import { calendarPlanType } from "../lib/calendar-release-type";
import { calendarTitle } from "../lib/calendar-title";
import { readingHref } from "../lib/reading";
import { withArchiveFilters } from "../lib/weekly-location";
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

// A few archives contain over 100 games. Group contiguous dates without
// reordering the publication or separating a title from its platform records.
function calendarDays(cards: CalendarCard[], day: string) {
  const days: CalendarCard[][] = [];
  let previous: string | undefined;
  for (const card of cards) {
    const date = calendarDate(card.item.date, day) ?? card.item.date;
    if (!days.length || date !== previous) days.push([]);
    days[days.length - 1].push(card);
    previous = date;
  }
  return days;
}

function ReleaseDate({ value, day, english }: { value: string; day: string; english: boolean }) {
  const date = calendarDate(value, day);
  return date ? (
    <time className="r-calendar-date" dateTime={date} title={date}>
      {dateLabel(date, !sameYear(date, day))}
      <span>{weekday(date, english)}</span>
    </time>
  ) : (
    <span className="r-calendar-date">{value}</span>
  );
}

function ReleaseDay({
  cards, day, english, grouped, linked, clearPermalink, children,
}: {
  cards: CalendarCard[];
  day: string;
  english: boolean;
  grouped: boolean;
  linked: boolean;
  clearPermalink: () => void;
  children: ReactNode;
}) {
  const listId = useId();
  const items = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState(false);
  // Show a deep link on the first render, and keep it visible after leaving
  // the fragment. Other expanded dates and native disclosures are independent.
  const show = !grouped || linked || opened;
  useEffect(() => {
    if (linked) setOpened(true);
  }, [linked]);

  // React treats hidden as a boolean. Opt into native find-in-page when
  // supported and mirror a browser reveal in the date button's state.
  useLayoutEffect(() => {
    const list = items.current;
    if (show || !list || !("onbeforematch" in list)) return;
    list.setAttribute("hidden", "until-found");
    const reveal = () => setOpened(true);
    list.addEventListener("beforematch", reveal);
    return () => list.removeEventListener("beforematch", reveal);
  }, [show]);

  function toggle(button: HTMLButtonElement) {
    if (linked) clearPermalink();
    const rect = button.getBoundingClientRect();
    if (show) {
      // When a day is pinned above a long list, closing it must not skip
      // over the following dates or land the reader in the archive.
      const shift = button.parentElement!.getBoundingClientRect().top - rect.top;
      if (shift < -1) window.scrollBy({ top: shift, behavior: "instant" });
    } else if (window.innerHeight - rect.bottom < 160) {
      button.scrollIntoView?.({ block: "start", behavior: "instant" });
    }
    setOpened(!show);
  }

  return (
    <div className="r-calendar-band">
      {grouped && (
        <button
          className="r-calendar-day"
          type="button"
          aria-expanded={show}
          aria-controls={listId}
          onClick={(e) => toggle(e.currentTarget)}
        >
          <ReleaseDate value={cards[0].item.date} day={day} english={english} />
          {!show && (
            <span className="r-calendar-preview">
              {cards.slice(0, 2).map((card) => calendarTitle(card.item.title, english).primary).join(" · ")}
            </span>
          )}
          <span className="r-calendar-total">
            {cards.length}{english ? (cards.length === 1 ? " release" : " releases") : " 项"}
            <CaretDown aria-hidden="true" />
          </span>
        </button>
      )}
      <div ref={items} id={listId} className="r-calendar-items" hidden={!show}>{children}</div>
    </div>
  );
}

const Release = memo(function Release({
  group: { item, variants },
  english,
  day,
  current,
  featured,
}: {
  group: CalendarCard;
  english: boolean;
  day: string;
  current?: string;
  featured: boolean;
}) {
  const name = calendarTitle(item.title, english);
  const t = (zh: string, en: string) => (english ? en : zh);
  return (
    <article
      id={anchor(item.id)}
      className="r-calendar-item"
      tabIndex={-1}
      aria-current={current === anchor(item.id) ? "location" : undefined}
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
        <div className="r-release-date">
          <ReleaseDate value={item.date} day={day} english={english} />
          {featured && <span>{t("重点", "Featured")}</span>}
        </div>
        <h3 lang={name.primaryLang}>{name.primary}</h3>
        {name.original && (
          <p className="r-calendar-original" lang={name.originalLang ?? "en"}>
            {name.original}
          </p>
        )}
      </div>
      <div className="r-release-plans">
        {variants.map((variant) => {
          const platforms = variant.platforms.join(" / ");
          const info = [regionLabel(variant.region), calendarPlanType(variant.releaseType, variant.platforms, english)]
            .filter(Boolean)
            .join(" · ");
          const context = name.primary + " · " + platforms;
          return (
            <div
              className="calendar-platform-record"
              key={variant.id}
              data-calendar-record={variant.id}
              id={variant === variants[0] ? undefined : anchor(variant.id)}
              tabIndex={variant === variants[0] ? undefined : -1}
              aria-current={variant !== variants[0] && current === anchor(variant.id) ? "location" : undefined}
            >
              <p className="r-plan-info">
                <span>{platforms}</span>
                {info && <span>{info}</span>}
              </p>
              <div>
                <CalendarSource source={variant.source} context={context} className="r-source" />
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
});

interface ReleasesProps {
  location: URL;
  edition: BriefEdition;
  groups: CalendarCard[];
  focus: ReturnType<typeof useCalendarFocus>;
  calendar?: ReadingCalendar;
  state: "loading" | "ready" | "error";
  retry?: () => void;
  positionSection: (id: string, restore?: () => void) => void;
  english: boolean;
}

export function Releases({
  location,
  edition,
  groups: visibleGroups,
  focus,
  calendar,
  state,
  retry,
  positionSection,
  english,
}: ReleasesProps) {
  const t = (zh: string, en: string) => (english ? en : zh);
  const review = edition.sourceReport?.calendarReview;
  const incomplete = review && [...review.pages, ...review.platforms].some((row) => row.status === "deferred");
  const { totalCards: total } = focus;
  const from = shiftDay(edition.date, 1);
  const to = shiftDay(edition.date, 15);
  const section = useRef<HTMLElement>(null);
  const visited = useRef("");
  // Keep the calendar on its own fragment while a sheet or Topics is in front.
  const id = fragment(location);
  const targeted = releaseAnchor(id) && (calendar?.items ?? edition.upcoming).some((item) => anchor(item.id) === id);
  const missing = releaseAnchor(id) && !targeted && state === "ready";
  const outsideFocus = targeted && focus.canToggle && !focus.selected.some((item) => anchor(item.id) === id);
  // A late manifest must not unmount a linked row or its open date evidence
  // even for a single commit while the selected subset is taking effect.
  const groups = outsideFocus ? focus.allCards : visibleGroups;
  // Derive day boundaries before filtering. A late manifest may identify a
  // pinned issue as the latest and must not remount its linked platform.
  const days = useMemo(
    () => total > 12 ? calendarDays(focus.allCards, edition.date) : [],
    [focus.allCards, total, edition.date]
  );
  const byDay = focus.status === "archive" && days.length > 0;
  const linked = targeted ? groups.find((card) => card.variants.some((v) => anchor(v.id) === id)) : undefined;
  const featured = useMemo(
    () => new Set(focus.canToggle ? focus.selected.map((item) => item.id) : []),
    [focus.canToggle, focus.selected]
  );
  function clearPermalink() {
    // Collapse in place without appending history or stealing button focus.
    if (fragment(window.location) !== id) return;
    const oldURL = window.location.href;
    window.history.replaceState(window.history.state, "", "#upcoming");
    window.dispatchEvent(new HashChangeEvent("hashchange", { oldURL, newURL: window.location.href }));
  }
  function toggleFocus() {
    if (focus.expanded && outsideFocus) clearPermalink();
    focus.toggle();
  }
  // A permalink copied from "all" may otherwise have no target after reload.
  // Re-evaluate when the manifest arrives and switches to the focus subset.
  useLayoutEffect(() => {
    if (!targeted && !missing) {
      visited.current = "";
      return;
    }
    if (outsideFocus && !focus.expanded) focus.showAll();
    const key = edition.id + "#" + (missing ? "upcoming" : id);
    if (visited.current === key) return;
    const target = missing ? section.current : document.getElementById(id);
    if (target && section.current?.contains(target)) {
      visited.current = key;
      target.focus({ preventScroll: true });
    }
  }, [id, targeted, missing, outsideFocus, edition.id, focus.expanded, focus.showAll]);
  // Use the reader's single layout observer so a delayed masthead or font
  // cannot obscure the release. The first reader input cancels alignment.
  useEffect(() => {
    if (missing) positionSection("upcoming");
    if (!targeted) return;
    const row = document.getElementById(id);
    const game = row?.closest("article");
    if (!game || !row || row === game) {
      positionSection(id);
      return;
    }
    // Keep the title in view for a secondary platform link where it fits.
    // Focus and the fragment still belong to that specific platform.
    positionSection(id, () => {
      const top = parseFloat(getComputedStyle(game).scrollMarginTop) || 0;
      const height = row.getBoundingClientRect().bottom - game.getBoundingClientRect().top;
      const start = top + height < window.innerHeight ? game : row;
      start.scrollIntoView?.({ block: "start", behavior: "instant" });
    });
  }, [targeted, missing, id, edition.id, positionSection]);
  const renderCard = (group: CalendarCard) => (
    <Release
      key={group.item.id}
      group={group}
      english={english}
      day={edition.date}
      current={group === linked ? id : undefined}
      featured={featured.has(group.item.id)}
    />
  );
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
        <span className="r-sr-only" role="status" id="r-release-list-count">
          {t(groups.length + " 个游戏日程", groups.length + (groups.length === 1 ? " game date" : " game dates"))}
        </span>
        {focus.canToggle && <CalendarFocusControl focus={focus} english={english} listId="r-release-list" onToggle={toggleFocus} />}
      </header>
      {missing && total > 0 && (
        <p role="status" className="r-calendar-note">
          {t("本期未收录链接中的日程。", "The linked release is not in this edition.")}
        </p>
      )}
      {focus.status === "unavailable" && total > 0 && <CalendarFocusControl focus={focus} english={english} />}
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
          <a href={withArchiveFilters(readingHref(calendar.sourceId, "upcoming", english), location.searchParams)}>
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
          ) : (
            t("这 15 天内暂无收录。", "No releases recorded for these 15 days.")
          )}
        </div>
      )}
      <div
        className="r-calendar-list"
        id="r-release-list"
        data-by-day={byDay || undefined}
        data-single={groups.length === 1 || undefined}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || event.defaultPrevented || !(event.target instanceof HTMLElement)) return;
          const note = event.target.closest<HTMLDetailsElement>("details[open]");
          if (note) {
            event.preventDefault();
            note.open = false;
            note.querySelector("summary")?.focus();
            return;
          }
          const button = event.target.closest(".r-calendar-band")
            ?.querySelector<HTMLButtonElement>('.r-calendar-day[aria-expanded="true"]');
          if (button) {
            event.preventDefault();
            button.focus();
            button.click();
          }
        }}
      >
        {days.length ? days.map((cards) => {
          const shown = groups === focus.allCards ? cards : cards.filter((card) => groups.includes(card));
          if (!shown.length) return null;
          return (
            <ReleaseDay
              key={edition.id + "/" + cards[0].item.id}
              cards={cards}
              day={edition.date}
              english={english}
              grouped={byDay}
              linked={!!linked && cards.includes(linked)}
              clearPermalink={clearPermalink}
            >
              {shown.map(renderCard)}
            </ReleaseDay>
          );
        }) : groups.map(renderCard)}
      </div>
    </section>
  );
}
