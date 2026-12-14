import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { Check, IconContext, Moon, NewspaperClipping, SlidersHorizontal, Sun } from "@phosphor-icons/react";
import { readingHref } from "../lib/reading";
import { accents, storedTheme, storedAccent, type Theme, type Accent } from "../lib/reading-preferences";

const accentNames: Record<Accent, [string, string]> = {
  orange: ["暖阳橙", "Sunset orange"], cobalt: ["深海蓝", "Ocean blue"], jade: ["松林绿", "Forest green"],
  violet: ["暮光紫", "Twilight purple"], rose: ["蔷薇红", "Rose red"], playstation: ["PS蓝", "PS blue"],
  switch: ["NS红", "NS red"], xbox: ["XBOX绿", "XBOX green"], pink: ["糖果粉", "Candy pink"],
};

interface ReadingFrameProps {
  children: ReactNode;
  navigation: ReactNode;
  skipHref: string;
  skipLabel: string;
  english?: boolean;
  pageRef?: Ref<HTMLDivElement>;
  switchHref?: string;
}

export function ReadingFrame({ children, english = false, navigation, pageRef, skipHref, skipLabel, switchHref }: ReadingFrameProps) {
  const t = (zh: string, en: string) => english ? en : zh;
  const [theme, setTheme] = useState<Theme>(storedTheme);
  const [accent, setAccent] = useState<Accent>(storedAccent);
  const settingsRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    document.documentElement.lang = english ? "en" : "zh-CN";
    document.documentElement.dataset.theme = theme;
    document.body.classList.add("reading-page");
    try { localStorage.setItem("brief-theme", theme); localStorage.setItem("brief-accent", accent); } catch { /* Optional persistence. */ }
    return () => document.body.classList.remove("reading-page");
  }, [theme, accent, english]);

  useEffect(() => {
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key === "Escape" && settingsRef.current?.open) {
        settingsRef.current.open = false;
        settingsRef.current.querySelector("summary")?.focus();
      } else if (event.type === "pointerdown" && event.target instanceof Node && !settingsRef.current?.contains(event.target) && settingsRef.current) settingsRef.current.open = false;
    };
    document.addEventListener("keydown", close); document.addEventListener("pointerdown", close);
    return () => { document.removeEventListener("keydown", close); document.removeEventListener("pointerdown", close); };
  }, []);

  return <IconContext.Provider value={{ weight: "regular", size: 20, "aria-hidden": true, focusable: false }}><div ref={pageRef} className="reading-app" data-theme={theme} data-accent={accent}>
    <a className="r-skip" href={skipHref}>{skipLabel}</a>
    <header className="r-header"><div className="r-header-inner">
      <a className="r-brand" href={readingHref(undefined, undefined, english)}><NewspaperClipping aria-hidden="true" /><span>{t("游戏圈动态", "Daily Game Brief")}</span></a>
      {navigation}
      <div className="r-controls">
        {switchHref && <a href={switchHref} lang={english ? "zh-CN" : "en"} aria-label={t("EN · Switch to English", "切换到中文")}>{english ? "中文" : "EN"}</a>}
        <button onClick={() => setTheme(theme === "light" ? "dark" : "light")} aria-label={theme === "light" ? t("切换夜间模式", "Use dark theme") : t("切换日间模式", "Use light theme")} title={t("切换明暗主题", "Toggle theme")}>{theme === "light" ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}</button>
        <details ref={settingsRef} className="r-settings" onBlur={(event) => { if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false; }}><summary aria-label={t("阅读设置", "Reading settings")} title={t("阅读设置", "Reading settings")}><SlidersHorizontal aria-hidden="true" /></summary><fieldset><legend>{t("强调色", "Accent color")}</legend>{accents.map((value) => <label key={value} data-color={value}><input type="radio" name="reading-accent" checked={accent === value} onChange={() => setAccent(value)} /><span className="r-swatch" />{accentNames[value][english ? 1 : 0]}{accent === value && <Check aria-hidden="true" />}</label>)}</fieldset></details>
      </div>
    </div><span className="r-reading-progress" aria-hidden="true" /></header>
    {children}
  </div></IconContext.Provider>;
}
