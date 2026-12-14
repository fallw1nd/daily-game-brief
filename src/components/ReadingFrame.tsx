import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { ArrowUpRight, Check, IconContext, List, MagnifyingGlass, Moon, SlidersHorizontal, Sun } from "@phosphor-icons/react";
import { readingHref } from "../lib/reading";
import { accents, storedTheme, storedAccent, type Theme, type Accent } from "../lib/reading-preferences";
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
  onTopics?: () => void;
  onSearch?: () => void;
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
  onTopics,
  onSearch,
}: ReadingFrameProps) {
  const t = (zh: string, en: string) => (english ? en : zh);
  const [theme, setTheme] = useState<Theme>(storedTheme);
  const [accent, setAccent] = useState<Accent>(storedAccent);
  const [menu, setMenu] = useState(false);
  const settingsRef = useRef<HTMLDetailsElement>(null);
  const bar = useRef<HTMLElement>(null);
  const returnTo = useRef<(() => void) | null>(null);
  const weekday =
    edition &&
    new Intl.DateTimeFormat(english ? "en-GB" : "zh-CN", {
      weekday: "short",
      timeZone: "UTC",
    }).format(new Date(edition.date + "T12:00:00Z"));
  useLayoutEffect(() => {
    document.documentElement.lang = english ? "en" : "zh-CN";
    document.documentElement.dataset.theme = theme;
    document.body.classList.add("reading-page");
    const color = getComputedStyle(bar.current!).getPropertyValue("--r-page").trim();
    if (color) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
    try {
      localStorage.setItem("brief-theme", theme);
      localStorage.setItem("brief-accent", accent);
    } catch {
      /* Optional persistence. */
    }
    return () => document.body.classList.remove("reading-page");
  }, [theme, accent, english]);

  useLayoutEffect(() => {
    if (menu || !returnTo.current) return;
    const navigate = returnTo.current;
    returnTo.current = null;
    navigate();
  }, [menu]);

  useLayoutEffect(() => {
    const el = bar.current!;
    function adjust() {
      el.parentElement?.style.setProperty("--r-anchor-offset", Math.ceil(el.getBoundingClientRect().height + 14) + "px");
    }
    adjust();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(adjust);
    observer.observe(el);
    return () => observer.disconnect();
  }, [edition?.id]);

  useEffect(() => {
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key === "Escape" && settingsRef.current?.open) {
        settingsRef.current.open = false;
        settingsRef.current.querySelector("summary")?.focus();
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
  const changeTheme = () => setTheme(theme === "light" ? "dark" : "light");
  const themeLabel = theme === "light" ? t("切换夜间模式", "Use dark theme") : t("切换日间模式", "Use light theme");
  const themeIcon = theme === "light" ? <Moon /> : <Sun />;
  const settings = (group: string) => (
    <fieldset className="r-palette">
      <legend>{t("强调色", "Accent color")}</legend>
      {accents.map((value) => (
        <label key={value} data-color={value}>
          <input type="radio" name={group} checked={accent === value} onChange={() => setAccent(value)} />
          <span className="r-swatch" />
          {accentNames[value][english ? 1 : 0]}
          {accent === value && <Check />}
        </label>
      ))}
    </fieldset>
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
        <header className="r-header" ref={bar}>
          <div className="r-header-inner r-container">
            <div className="r-header-start">
              <button
                className="r-icon r-menu-open"
                aria-haspopup="dialog"
                aria-expanded={menu}
                onClick={() => setMenu(true)}
                aria-label={t("打开菜单", "Open menu")}
              >
                <List />
              </button>
              {edition && (
                <span>
                  {edition.date.replaceAll("-", ".")}　{weekday}
                </span>
              )}
            </div>
            <a className="r-brand" href={readingHref(undefined, undefined, english)}>
              {brand}
            </a>
            <div className="r-controls">
              {lang}
              <button className="r-icon" onClick={changeTheme} aria-label={themeLabel} title={themeLabel}>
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
                <summary
                  className="r-icon"
                  aria-label={t("阅读设置", "Reading settings")}
                  title={t("阅读设置", "Reading settings")}
                >
                  <SlidersHorizontal />
                </summary>
                {settings("reading-accent")}
              </details>
              {onSearch && (
                <button className="r-icon r-find" onClick={onSearch} aria-label={t("搜索往期", "Search the archive")}>
                  <MagnifyingGlass />
                </button>
              )}
            </div>
          </div>
          {navigation && (
            <div className="r-edition-bar r-container">
              {edition && (
                <div className="r-edition-line">
                  <strong>{t("第 " + edition.issueNumber + " 期", "No. " + edition.issueNumber)}</strong>
                  <time dateTime={edition.date}>{edition.date.replaceAll("-", ".")}</time>
                  <span>
                    {t(
                      edition.entries.length + " 条新闻",
                      edition.entries.length === 1 ? "1 story" : edition.entries.length + " stories"
                    )}
                  </span>
                </div>
              )}
              {navigation}
              {onTopics && (
                <div className="cu-entry" hidden={skipHref === "#catchup"}>
                  <button onClick={onTopics}>
                    {t("主题追踪", "Topics")}
                    <ArrowUpRight />
                  </button>
                </div>
              )}
            </div>
          )}
          <span className="r-reading-progress" aria-hidden="true" />
        </header>
        {menu && (
          <Sheet
            menu
            label={t("菜单", "Menu")}
            title={<span className="r-brand">{brand}</span>}
            english={english}
            onDismiss={() => setMenu(false)}
          >
            <div className="r-menu-body">
              {onTopics && skipHref !== "#catchup" && (
                <button onClick={() => fromMenu(onTopics)}>
                  {t("主题追踪", "Topics")}
                  <ArrowUpRight />
                </button>
              )}
              {edition && onTopics && skipHref !== "#catchup" && (
                <a
                  href="#edition-directory"
                  onClick={(event) => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
                    event.preventDefault();
                    fromMenu(() => {
                      const directory = document.querySelector<HTMLDetailsElement>("#edition-directory");
                      if (!directory) return;
                      directory.open = true;
                      directory.querySelector("summary")?.focus({ preventScroll: true });
                      directory.scrollIntoView({ block: "start" });
                    });
                  }}
                >
                  {t("本期目录", "Contents")}
                  <List />
                </a>
              )}
              {switchHref && (
                <a href={switchHref} lang={english ? "zh-CN" : "en"}>
                  {english ? "简体中文" : "English"}
                  <ArrowUpRight />
                </a>
              )}
              <button onClick={changeTheme}>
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
