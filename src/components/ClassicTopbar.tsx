import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Archive, CalendarBlank, CheckCircle, List, Moon, NewspaperClipping, Palette, Sun, X } from "@phosphor-icons/react";
import { savePreference, storedAccent, storedTheme, type Theme } from "../lib/reading-preferences";
import type { BriefEdition } from "../types";
import { classicEditionHref, LocaleSwitch } from "./ClassicNavigation";

const colors = [
  ["orange", "熔岩橙", "Lava orange"],
  ["cobalt", "钴蓝", "Cobalt"],
  ["jade", "松石绿", "Jade"],
  ["violet", "暮紫", "Violet"],
  ["rose", "樱粉", "Rose"],
] as const;

export type ClassicAccent = (typeof colors)[number][0];

export function classicAccent(): ClassicAccent {
  const saved = storedAccent();
  return colors.find(([key]) => key === saved)?.[0] ?? "orange";
}

export function useClassicTheme(initialTheme?: Theme, initialAccent?: ClassicAccent) {
  const [theme, setTheme] = useState<Theme>(() => initialTheme ?? storedTheme());
  const [accent, setAccent] = useState<ClassicAccent>(() => initialAccent ?? classicAccent());
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.accent = accent;
  }, [theme, accent]);
  // Visiting the five-colour classic view must not overwrite a saved colour
  // available only in the daily reader.
  return {
    theme,
    accent,
    changeTheme() {
      const next = theme === "dark" ? "light" : "dark";
      setTheme(next);
      savePreference("brief-theme", next);
    },
    changeAccent(value: ClassicAccent) {
      setAccent(value);
      savePreference("brief-accent", value);
    },
  };
}

type Props = ReturnType<typeof useClassicTheme> & {
  edition: BriefEdition;
  period: string;
  english?: boolean;
};

export function ClassicTopbar({ edition, period, english = false, theme, accent, changeTheme, changeAccent }: Props) {
  const t = (zh: string, en: string) => (english ? en : zh);
  const [open, setOpen] = useState<"accent" | "menu" | null>(null);
  const picker = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLButtonElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const color = colors.find((value) => value[0] === accent)!;
  const label = color[english ? 2 : 1];
  const dark = theme === "dark";
  const action = dark ? t("切换到日间模式", "Switch to light mode") : t("切换到夜间模式", "Switch to dark mode");

  // Follow the actual CSS layout, including zoom. Move focus only when its
  // current owner disappears, and don't reopen an old menu on rotation.
  useEffect(() => {
    const toggle = menu.current;
    const links = navigation.current;
    if (!toggle || !links || typeof ResizeObserver === "undefined") return;
    const header = toggle.closest("header")!;
    const observer = new ResizeObserver(() => {
      // Larger text can give the issue number its own row above the directory.
      header.parentElement?.style.setProperty("--classic-header-height", header.offsetHeight + "px");
      if (!toggle.offsetWidth) {
        setOpen((value) => (value === "menu" ? null : value));
        if (document.activeElement === toggle) links.querySelector("a")?.focus({ preventScroll: true });
      } else if (!links.offsetWidth && links.contains(document.activeElement)) {
        toggle.focus({ preventScroll: true });
      }
    });
    observer.observe(header);
    observer.observe(toggle);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        open === "accent"
          ? picker.current?.contains(target)
          : menu.current?.contains(target) || navigation.current?.contains(target)
      )
        return;
      setOpen(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      setOpen(null);
      (open === "accent" ? trigger : menu).current?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <header className="topbar">
      <a className="brand" href={classicEditionHref(english)} title={t("游戏圈动态首页", "Daily Game Brief home")}>
        <span>{t("游戏圈动态", "GAME BRIEF")}</span>
        <small lang="en">DAILY GAME BRIEF</small>
      </a>
      <div className="topbar__edition">
        <span>NO.{String(edition.issueNumber).padStart(3, "0")}</span>
        <span>
          <time dateTime={edition.date}>{edition.date}</time>
        </span>
        <span>{period}</span>
      </div>
      <div className="accent-picker" ref={picker}>
        <button
          className="accent-toggle interaction-state"
          ref={trigger}
          type="button"
          aria-label={t("配色，当前为" + label, "Accent color, currently " + label)}
          aria-expanded={open === "accent"}
          aria-controls="accent-options"
          onClick={() => setOpen(open === "accent" ? null : "accent")}
        >
          <Palette aria-hidden="true" />
          <span>{t("配色", "Accent")}</span>
        </button>
        <div className="accent-options" id="accent-options" hidden={open !== "accent"}>
          <p>{t("主题强调色", "Accent color")}</p>
          <div role="radiogroup" aria-label={t("选择主题强调色", "Choose accent color")}>
            {colors.map(([id, zh, en], index) => (
              <button
                key={id}
                className={"accent-option accent-option--" + id}
                type="button"
                role="radio"
                aria-checked={accent === id}
                tabIndex={accent === id ? 0 : -1}
                onClick={() => {
                  changeAccent(id);
                  setOpen(null);
                  trigger.current?.focus({ preventScroll: true });
                }}
                onKeyDown={(event) => {
                  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
                  const step = ["ArrowRight", "ArrowDown"].includes(event.key)
                    ? 1
                    : ["ArrowLeft", "ArrowUp"].includes(event.key)
                      ? -1
                      : 0;
                  if (!step) return;
                  event.preventDefault();
                  const next = (index + step + colors.length) % colors.length;
                  changeAccent(colors[next][0]);
                  picker.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
                }}
              >
                <span className="accent-swatch" aria-hidden="true" />
                <span>{t(zh, en)}</span>
                {accent === id && <CheckCircle aria-hidden="true" />}
              </button>
            ))}
          </div>
        </div>
      </div>
      <button className="theme-toggle interaction-state" type="button" aria-label={action} title={action} onClick={changeTheme}>
        {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
        <span>{dark ? t("日间", "Light") : t("夜间", "Dark")}</span>
      </button>
      <button
        className="menu-button interaction-state"
        ref={menu}
        type="button"
        aria-label={open === "menu" ? t("关闭目录", "Close directory") : t("打开目录", "Open directory")}
        aria-expanded={open === "menu"}
        aria-controls="primary-navigation"
        onClick={() => setOpen(open === "menu" ? null : "menu")}
      >
        {open === "menu" ? <X aria-hidden="true" /> : <List aria-hidden="true" />}
        <span>{t("目录", "Menu")}</span>
      </button>
      <nav
        id="primary-navigation"
        ref={navigation}
        className={open === "menu" ? "is-open" : ""}
        aria-label={t("主导航", "Primary navigation")}
      >
        <a href="#content" onClick={() => setOpen(null)}>
          <NewspaperClipping aria-hidden="true" />
          <span>{t("内容", "Content")}</span>
        </a>
        {edition.upcoming.length > 0 && (
          <a href="#upcoming" onClick={() => setOpen(null)}>
            <CalendarBlank aria-hidden="true" />
            <span>{t("日历", "Calendar")}</span>
          </a>
        )}
        <a href="#archive" onClick={() => setOpen(null)}>
          <Archive aria-hidden="true" />
          <span>{t("归档", "Archive")}</span>
        </a>
      </nav>
      <span className="accent-signal" aria-hidden="true" />
      <LocaleSwitch english={english} editionId={edition.id} />
    </header>
  );
}
