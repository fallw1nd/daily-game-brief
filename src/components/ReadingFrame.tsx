import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import { CaretDown, CaretRight, Check, IconContext, List, MagnifyingGlass, Moon, Palette, Sun } from "@phosphor-icons/react";
import { readingHref } from "../lib/reading";
import {
  accents,
  darkQuery,
  savedTheme,
  savePreference,
  storedTheme,
  storedAccent,
  type Theme,
  type Accent,
} from "../lib/reading-preferences";
import { primaryClick } from "../lib/reader-location";
import { Sheet } from "../press/Sheet";
import type { BriefEdition } from "../types";

const accentNames: Record<Accent, [string, string]> = {
  orange: ["朱砂红", "Vermilion"],
  cobalt: ["深海蓝", "Ocean blue"],
  jade: ["松林绿", "Forest green"],
  violet: ["暮光紫", "Twilight purple"],
  rose: ["蔷薇红", "Rose red"],
  playstation: ["PS蓝", "PS blue"],
  switch: ["NS红", "NS red"],
  xbox: ["XBOX绿", "XBOX green"],
  pink: ["糖果粉", "Candy pink"],
};

interface ReadingFrameProps {
  children: ReactNode;
  navigation: ReactNode;
  skipHref: string;
  skipLabel: string;
  english?: boolean;
  pageRef?: Ref<HTMLDivElement>;
  switchHref?: string;
  edition?: BriefEdition;
  topics?: { href: string; open: () => void };
  onDirectory?: () => void;
  onSearch?: () => void;
}

// Links in the drawer and the wide header deliberately have the same
// destination. Keep keyboard focus on that action when the drawer disappears.
function desktopControl(header: HTMLElement, source: Element | null) {
  if (source instanceof HTMLAnchorElement) {
    const same = Array.from(header.querySelectorAll("a")).find((link) => link.href === source.href);
    if (same) return same;
  }
  if (source?.closest(".r-palette")) return header.querySelector<HTMLElement>(".r-settings summary");
  if (source?.matches(".r-menu-theme")) return header.querySelector<HTMLElement>(".r-theme");
  return header.querySelector<HTMLElement>(".r-contents") ?? header.querySelector<HTMLElement>(".r-theme");
}

export function ReadingFrame({
  children,
  english = false,
  navigation,
  pageRef,
  skipHref,
  skipLabel,
  switchHref,
  edition,
  topics,
  onDirectory,
  onSearch,
}: ReadingFrameProps) {
  const t = (zh: string, en: string) => (english ? en : zh);
  const [theme, setTheme] = useState<Theme>(storedTheme);
  const chosen = useRef(false);
  const [accent, setAccent] = useState<Accent>(storedAccent);
  const [menu, setMenu] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const settingsRef = useRef<HTMLDetailsElement>(null);
  const bar = useRef<HTMLElement>(null);
  const headerFocus = useRef<HTMLElement | null>(null);
  const returnTo = useRef<(() => void) | null>(null);
  const date = edition?.date;
  const weekday = useMemo(() => {
    if (!date) return;
    return new Intl.DateTimeFormat(english ? "en-GB" : "zh-CN", {
      weekday: "short",
      timeZone: "UTC",
    }).format(new Date(date + "T12:00:00Z"));
  }, [date, english]);

  useLayoutEffect(() => {
    document.documentElement.lang = english ? "en" : "zh-CN";
    document.documentElement.dataset.theme = theme;
    const color = getComputedStyle(bar.current!).getPropertyValue("--r-page").trim();
    if (color) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
  }, [theme, english]);

  // Never persist an inferred system theme. Follow it until a reader chooses
  // an override, including when storage is unavailable in a private tab.
  useEffect(() => {
    const system = window.matchMedia?.(darkQuery);
    const followSystem = () => {
      if (!chosen.current && !savedTheme()) setTheme(system?.matches ? "dark" : "light");
    };
    const sync = (event: StorageEvent) => {
      if (event.key === "brief-theme" || event.key === null) {
        chosen.current = false;
        setTheme(storedTheme());
      }
      if (event.key === "brief-accent" || event.key === null) setAccent(storedAccent());
    };
    system?.addEventListener?.("change", followSystem);
    window.addEventListener("storage", sync);
    return () => {
      system?.removeEventListener?.("change", followSystem);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useLayoutEffect(() => {
    if (menu || !returnTo.current) return;
    const navigate = returnTo.current;
    returnTo.current = null;
    navigate();
  }, [menu]);

  useLayoutEffect(() => {
    const el = bar.current!;
    function adjust() {
      const height = Math.ceil(el.getBoundingClientRect().height);
      // Short windows and large text must leave room for the article.
      const pinned = window.innerHeight > 560 && height <= window.innerHeight * 0.32;
      el.toggleAttribute("data-unpinned", !pinned);
      el.parentElement?.style.setProperty("--r-anchor-offset", pinned ? height + 14 + "px" : "12px");
      const settings = settingsRef.current;
      // The controls can change at either the viewport or the text-size
      // breakpoint. Consult the rendered trigger, not a second set of widths.
      const trigger = menuButton.current;
      if (!trigger) return;
      const compact = getComputedStyle(trigger).display !== "none";
      const active = document.activeElement;
      const displaced = headerFocus.current;
      if (!compact && menu && !returnTo.current) {
        const target = desktopControl(el, active);
        returnTo.current = () => target?.focus({ preventScroll: true });
        setMenu(false);
      } else if (!menu && displaced && el.contains(displaced) && !displaced.getClientRects().length) {
        (compact ? trigger : desktopControl(el, displaced))?.focus({ preventScroll: true });
      }
      if (compact && settings?.open) settings.open = false;
    }
    adjust();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(adjust);
    observer?.observe(el);
    if (menuButton.current) observer?.observe(menuButton.current);
    window.addEventListener("resize", adjust);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", adjust);
    };
  }, [edition?.id, menu]);

  useEffect(() => {
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key === "Escape" && settingsRef.current?.open) {
        settingsRef.current.open = false;
        settingsRef.current.querySelector("summary")?.focus({ preventScroll: true });
      } else if (
        event.type === "pointerdown" &&
        event.target instanceof Node &&
        !settingsRef.current?.contains(event.target) &&
        settingsRef.current
      )
        settingsRef.current.open = false;
    };
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", close);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("pointerdown", close);
    };
  }, []);

  function fromMenu(navigate: () => void) {
    returnTo.current = navigate;
    setMenu(false);
  }

  const brand = (
    <>
      <span className="r-mark" aria-hidden="true" />
      {t("游戏圈动态", "Daily Game Brief")}
    </>
  );
  const changeTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    chosen.current = true;
    setTheme(next);
    savePreference("brief-theme", next);
  };
  const changeAccent = (value: Accent) => {
    setAccent(value);
    savePreference("brief-accent", value);
  };
  const themeLabel = theme === "light" ? t("切换夜间模式", "Use dark theme") : t("切换日间模式", "Use light theme");
  const themeIcon = theme === "light" ? <Moon /> : <Sun />;
  const settings = (group: string) => (
    <fieldset className="r-palette">
      <legend>{t("强调色", "Accent color")}</legend>
      <div className="r-colors">
        {accents.map((value) => (
          <label key={value} data-color={value}>
            <input type="radio" name={group} checked={accent === value} value={value} onChange={() => changeAccent(value)} />
            <span className="r-swatch" aria-hidden="true">
              {accent === value && <Check weight="bold" />}
            </span>
            {accentNames[value][english ? 1 : 0]}
          </label>
        ))}
      </div>
    </fieldset>
  );
  const issue = edition && t("第 " + edition.issueNumber + " 期", "No. " + edition.issueNumber);
  const published = date?.replaceAll("-", ".");
  const count =
    edition &&
    t(edition.entries.length + " 条新闻", edition.entries.length === 1 ? "1 story" : edition.entries.length + " stories");
  const issueDetails = edition && (
    <span className="r-issue">
      <strong>{issue}</strong>
      <time dateTime={date}>{published}</time>
    </span>
  );
  const topicLink = (inMenu: boolean) =>
    topics && (
      <a
        href={topics.href}
        onClick={(event) => {
          if (!primaryClick(event)) return;
          event.preventDefault();
          if (inMenu) fromMenu(topics.open);
          else topics.open();
        }}
      >
        {t("主题追踪", "Topics")}
        <CaretRight />
      </a>
    );
  const lang = switchHref && (
    <a href={switchHref} lang={english ? "zh-CN" : "en"} aria-label={t("EN · Switch to English", "切换到中文")}>
      {english ? "中文" : "EN"}
    </a>
  );
  return (
    <IconContext.Provider value={{ weight: "regular", size: 20, "aria-hidden": true, focusable: false }}>
      <div ref={pageRef} className="reading-app" data-theme={theme} data-accent={accent}>
        <a className="r-skip" href={skipHref}>
          {skipLabel}
        </a>
        <header
          className="r-header"
          ref={bar}
          onFocusCapture={(event) => {
            headerFocus.current = event.target;
          }}
          onBlurCapture={(event) => {
            // Some browsers blur a hidden control before notifying ResizeObserver.
            if (event.relatedTarget || event.target.getClientRects().length) headerFocus.current = null;
          }}
        >
          <div className="r-header-inner r-container">
            <div className="r-header-start">
              <button
                ref={menuButton}
                className="r-icon r-menu-open"
                aria-haspopup="dialog"
                aria-expanded={menu}
                onClick={() => setMenu(true)}
                aria-label={t("打开菜单", "Open menu")}
              >
                <List />
              </button>
              {edition && (
                <time dateTime={date}>
                  {published}　{weekday}
                </time>
              )}
            </div>
            <a className="r-brand" href={readingHref(undefined, undefined, english)}>
              {brand}
            </a>
            <div className="r-controls">
              {lang}
              <button className="r-icon r-theme" onClick={changeTheme} aria-label={themeLabel} title={themeLabel}>
                {themeIcon}
              </button>
              <details
                ref={settingsRef}
                className="r-settings"
                onBlur={(event) => {
                  if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget))
                    event.currentTarget.open = false;
                }}
              >
                <summary className="r-icon" aria-label={t("强调色", "Accent color")} title={t("强调色", "Accent color")}>
                  <Palette />
                </summary>
                {settings("reading-accent")}
              </details>
              {onSearch && (
                <button
                  className="r-icon r-find"
                  title={t("搜索往期", "Search the archive")}
                  onClick={onSearch}
                  aria-label={t("搜索往期", "Search the archive")}
                >
                  <MagnifyingGlass />
                </button>
              )}
            </div>
          </div>
          {navigation && (
            <div className="r-edition-bar r-container">
              {edition && (
                <div className="r-edition-line">
                  {onDirectory ? (
                    <a
                      className="r-contents"
                      href="#edition-directory"
                      aria-haspopup="dialog"
                      title={t("本期目录", "Contents")}
                      onClick={(event) => {
                        if (!primaryClick(event)) return;
                        event.preventDefault();
                        onDirectory();
                      }}
                    >
                      {issueDetails}
                      <span className="r-contents-label">{t("目录", "Contents")}</span>
                      <small>{count}</small>
                      <CaretDown aria-hidden="true" />
                    </a>
                  ) : (
                    issueDetails
                  )}
                </div>
              )}
              {navigation}
              {topics && <div className="cu-entry">{topicLink(false)}</div>}
            </div>
          )}
          <span className="r-reading-progress" aria-hidden="true" />
        </header>
        {menu && (
          <Sheet
            menu
            label={t("菜单", "Menu")}
            title={<span>{t("菜单", "Menu")}</span>}
            english={english}
            onDismiss={() => setMenu(false)}
          >
            <div className="r-menu-body">
              {topicLink(true)}
              {switchHref && (
                <a href={switchHref} lang={english ? "zh-CN" : "en"}>
                  {english ? "简体中文" : "English"}
                  <CaretRight />
                </a>
              )}
              <button onClick={changeTheme} className="r-menu-theme">
                {themeLabel}
                {themeIcon}
              </button>
              {settings("menu-accent")}
            </div>
          </Sheet>
        )}
        {children}
      </div>
    </IconContext.Provider>
  );
}
