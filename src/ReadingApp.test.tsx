import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ReadingApp from "./ReadingApp";
import { chineseTopics } from "virtual:reader-related";
import { topicKey } from "./lib/catchup";
import * as loaders from "./data/briefLoader";
import * as englishLoader from "./data/englishLoader";
import { readingHref, readingLead, readingWindow } from "./lib/reading";
import latest from "../public/data/archive/2026/09/2026-09-07-daily.json";
import manifestData from "../public/data/manifest.json";
import calendarSnapshot from "../public/data/archive/2026/08/2026-08-31-daily.json";
import { calendarDate, calendarWindow, loadReadingCalendar } from "./lib/reading-calendar";
import december14 from "../public/data/archive/2026/12/2026-12-14-daily.json";
import november11 from "../public/data/archive/2026/11/2026-11-11-daily.json";
import november6 from "../public/data/archive/2026/11/2026-11-06-daily.json";
import november7 from "../public/data/archive/2026/11/2026-11-07-daily.json";
import legacy from "../public/data/archive/2026/08/2026-08-21-pm.json";
import type { BriefEdition, BriefManifest, BriefSearchIndex } from "./types";

const edition = latest as BriefEdition;
const manifest = manifestData as BriefManifest;
const search: BriefSearchIndex = { schemaVersion: 1, updatedAt: edition.generatedAt, entries: [
  { editionId: "2026-08-21-pm", issueNumber: 2, date: "2026-08-21", period: "pm", entryId: "historical-anchor", titleEn: "Archive", titleZhCn: "历史游戏", headline: "历史游戏跨期新闻", summary: "历史归档中的测试内容", platforms: ["PC"], region: "全球", factStatus: "unconfirmed", tracking: true },
] };
const render = (value = edition, english = false) => {
  document.body.innerHTML = renderToStaticMarkup(<ReadingApp initialEdition={value} initialManifest={manifest} initialSearchIndex={search} english={english} />);
};
let root: Root | undefined;

async function followBack(action: () => void) {
  await act(async () => {
    await new Promise<void>((resolve) => {
      window.addEventListener("popstate", () => resolve(), { once: true });
      action();
    });
  });
}

beforeEach(() => {
  vi.spyOn(loaders, "loadArchivedEdition").mockResolvedValue(calendarSnapshot as BriefEdition);
  localStorage.clear();
  window.history.replaceState(null, "", "/daily-game-brief/?view=reading");
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  Object.defineProperty(window, "matchMedia", { configurable: true, value: () => ({ matches: false }) });
});
afterEach(async () => { if (root) { await act(async () => root?.unmount()); root = undefined; } document.body.innerHTML = ""; vi.restoreAllMocks(); });

describe("reading sample", () => {
  it("uses singular and plural English calendar counts without changing Chinese labels", () => {
    const base = (calendarSnapshot as BriefEdition).upcoming[0];
    for (const count of [0, 1, 2]) {
      const value = { ...edition, upcoming: Array.from({ length: count }, (_, index) => ({
        ...base, id: `count-${index}`, title: { ...base.title, title_key: `count-${index}`, title_en: `Game ${index}` },
      })) };
      render(value, true);
      expect(document.querySelector(".r-calendar header")?.textContent).toContain(`${count} game date${count === 1 ? "" : "s"}`);
      render(value);
      expect(document.querySelector(".r-calendar header")?.textContent).toContain(`${count} 个游戏日程`);
    }
  });

  it.each([
    ["game_launch", "游戏发售", "Game launch"],
    ["early_access_launch", "抢先体验上线", "Early Access launch"],
    ["season_update", "赛季更新", "Season update"],
  ])("labels the known %s calendar token and preserves editorial release descriptions", (token, chineseLabel, englishLabel) => {
    const base = (calendarSnapshot as BriefEdition).upcoming[0];
    for (const english of [false, true]) {
      const value = { ...edition, upcoming: [{ ...base, releaseType: token }] };
      render(value, english);
      expect(document.querySelector(".calendar-platform-record")?.textContent).toContain(english ? englishLabel : chineseLabel);
      expect(document.querySelector(".calendar-platform-record")?.textContent).not.toContain(token);
      render({ ...value, upcoming: [{ ...base, releaseType: "Custom platform release" }] }, english);
      expect(document.querySelector(".calendar-platform-record")?.textContent).toContain("Custom platform release");
    }
  });

  it("uses two-line calendar names and honest missing-cover fallbacks in either language", () => {
    const value = structuredClone(edition);
    const base = (calendarSnapshot as BriefEdition).upcoming[0];
    value.upcoming = [
      { ...base, id: "provisional", cover: undefined, cover_status: "unavailable", coverNote: "官方来源暂无可核实封面", title: { title_key: "test", title_en: "Original Game", title_zh_cn: "中文游戏（Original Game，暂译）", title_zh_status: "provisional_translation" } },
      { ...base, id: "original", title: { title_key: "nba", title_en: "NBA 2K27", title_zh_status: "unavailable" } },
      { ...base, id: "same", title: { title_key: "brand", title_en: "Same Brand", title_zh_cn: "Same Brand", title_zh_status: "official_simplified" } },
    ];
    render(value);
    const cards = document.querySelectorAll(".r-calendar-item");
    expect(cards[0].querySelector("h3")?.textContent).toBe("中文游戏");
    expect(cards[0].querySelector(".r-calendar-original")?.textContent).toBe("Original Game");
    expect(cards[0].querySelector(".r-cover-unavailable")?.textContent).toContain("暂无核实封面");
    expect(cards[0].querySelector("small")?.textContent).toBe("官方来源暂无可核实封面");
    expect(cards[0].querySelector("h3")?.textContent).not.toContain("暂译");
    expect(cards[1].querySelector("h3")?.textContent).toBe("NBA 2K27");
    expect(cards[1].querySelector(".r-calendar-original")).toBeNull();
    expect(cards[2].querySelector(".r-calendar-original")).toBeNull();
    render(value, true);
    expect(document.querySelector(".r-calendar-item h3")?.textContent).toBe("Original Game");
    expect(document.querySelector(".r-calendar-original")).toBeNull();
    expect(document.querySelector(".r-cover-unavailable")?.textContent).toContain("No verified cover");
  });

  it("distinguishes a shared credit from a single link without splitting a publisher name", () => {
    const value = structuredClone(december14) as BriefEdition;
    const item = value.upcoming.find(row => row.title.title_key === "sanitarium-enhanced")!;
    value.upcoming = [item];
    render(value);
    const row = document.querySelector(".calendar-platform-record")!;
    expect(row.querySelector(".calendar-credit")?.textContent).toBe(item.source.label);
    expect(row.querySelectorAll("a")).toHaveLength(1);
    expect(row.querySelector("a")?.textContent).toBe("store.steampowered.com");
    expect(row.querySelector("a")?.getAttribute("href")).toBe(item.source.url);
    expect(row.querySelector(".r-calendar-evidence p")?.textContent).toBe(item.note);
    item.source.label = "ZA/UM Steam Community";
    render(value, true);
    expect(document.querySelector(".calendar-credit")).toBeNull();
    expect(document.querySelector(".calendar-platform-record a")?.textContent).toBe(item.source.label);
  });

  it("shows Hutuo once while retaining both platform records, types, notes and source links", () => {
    const value = structuredClone(november11) as BriefEdition;
    value.upcoming = value.upcoming.filter(item => item.title.title_key === "where-winds-meet");
    const before = JSON.stringify(value);
    render(value);
    expect(document.querySelectorAll(".r-calendar-item")).toHaveLength(1);
    expect(document.querySelector(".r-calendar-item h3")?.textContent).toBe("燕云十六声");
    expect(document.querySelector("#r-calendar-title")?.parentElement?.parentElement?.textContent).toContain("1 个游戏日程");
    for (const item of value.upcoming) {
      const row = document.querySelector(`[data-calendar-record="${item.id}"]`)!;
      expect(row.textContent).toContain(item.platforms[0]);
      expect(row.textContent).toContain(item.releaseType);
      expect(row.textContent).toContain(item.note);
      expect(row.querySelector("a")?.getAttribute("href")).toBe(item.source.url);
    }
    render(value, true);
    expect(document.querySelectorAll(".r-calendar-item")).toHaveLength(1);
    expect(document.querySelector(".r-calendar-item h3")?.textContent).toBe("Where Winds Meet");
    expect(document.querySelectorAll(".calendar-platform-record")).toHaveLength(2);
    for (const item of value.upcoming) {
      const row = document.querySelector(`[data-calendar-record="${item.id}"]`)!;
      expect(row.textContent).toContain(item.releaseType);
      expect(row.querySelector("a")?.getAttribute("href")).toBe(item.source.url);
    }
    expect(JSON.stringify(value)).toBe(before);
  });

  it("shows incomplete calendar review even when this edition already has inherited items", () => {
    const value = structuredClone(edition);
    value.upcoming = (calendarSnapshot as BriefEdition).upcoming;
    value.sourceReport = { checked: [], limited: [], note: "", calendarReview: { pages: [{ key: "page", status: "deferred", reason: "Detail unavailable" }], platforms: [] } };
    render(value);
    expect(document.querySelector("#upcoming .r-warning")?.textContent).toContain("尚未完成复核");
    render(value, true);
    expect(document.querySelector("#upcoming .r-warning")?.textContent).toContain("Calendar review is incomplete");
    value.sourceReport.calendarReview!.pages[0].status = "reviewed";
    render(value);
    expect(document.querySelector("#upcoming .r-warning")).toBeNull();
  });
  it("renders showcase gaps with one unique anchor per story across multiple groups", () => {
    const value = structuredClone(edition);
    const brief = value.entries.find(entry => entry.id !== value.leadEntryId)!;
    brief.showcaseBrief = true;
    const group = { id: "direct", title: "任天堂直面会", titleEn: "Nintendo Direct", status: "partial" as const, total: 3, covered: 2, entryIds: [value.leadEntryId!, brief.id] };
    value.showcases = [group, { ...group, id: "regional-direct" }];
    render(value);
    expect(document.querySelector("#direct")?.textContent).toContain("尚在补齐");
    expect(document.querySelectorAll(`article[id="${brief.id}"]`)).toHaveLength(1);
    expect(document.querySelectorAll(`article[id="${value.leadEntryId}"]`)).toHaveLength(1);
    expect(document.querySelector(`#regional-direct a[href$="#${brief.id}"]`)).not.toBeNull();
  });

  it("keeps orphan showcase briefs readable when optional group metadata is absent", () => {
    const value = structuredClone(edition);
    const brief = value.entries.find(entry => entry.id !== value.leadEntryId)!;
    brief.showcaseBrief = true;
    render(value);
    expect(document.querySelectorAll(`article[id="${brief.id}"]`)).toHaveLength(1);
  });
  it("uses the editorial lead even when the first news item is different, without duplicating its article", () => {
    expect(edition.entries[0].id).not.toBe(edition.leadEntryId);
    expect(readingLead(edition)?.id).toBe(edition.leadEntryId);
    render();
    expect(document.querySelectorAll("h1")).toHaveLength(1);
    expect(document.querySelector("h1")?.textContent).toBe(edition.archiveTitle);
    expect(document.querySelector(".r-lead article")?.id).toBe(edition.leadEntryId);
    expect(document.querySelectorAll(`article[id="${edition.leadEntryId}"]`)).toHaveLength(1);
    for (const entry of edition.entries) expect(document.querySelectorAll(`article[id="${entry.id}"]`)).toHaveLength(1);
  });

  it.each([false, true])("links the directory counts to focusable departments without interrupting the lead (English=%s)", english => {
    render(edition, english);
    expect(document.querySelector(".r-lead")?.nextElementSibling).toBe(document.querySelector(".r-news-layout"));
    expect(document.querySelector(".r-header a.r-contents")?.getAttribute("aria-haspopup")).toBe("dialog");
    expect(document.querySelector(".r-edition-directory")).toBeNull();
    expect(document.querySelector(".r-release-index")).toBeNull();
    expect(document.querySelectorAll("#upcoming")).toHaveLength(1);
    window.history.replaceState(null, "", "#edition-directory");
    render(edition, english);
    const shortcuts = document.querySelector(".r-section-nav")!;
    const links = shortcuts.querySelectorAll("a");
    expect(shortcuts.closest("dialog")).toBeTruthy();
    expect(links.length).toBe(document.querySelectorAll(".r-department").length);
    for (const link of links) {
      const target = document.getElementById(link.hash.slice(1))!;
      const section = target.closest(".r-department")!;
      expect(target.getAttribute("tabindex")).toBe("-1");
      expect(target.querySelector("article")).toBe(section.querySelector("article"));
      expect(link.querySelector("span")?.textContent).toBe(String(section.querySelectorAll("article").length));
    }
    expect(document.querySelectorAll(".r-edition-directory li")).toHaveLength(edition.entries.length);
    expect(document.querySelector(".r-edition-directory li:first-child .r-directory-lead")?.textContent).toBe(english ? "Lead" : "头条");
  });

  it("preserves both dates for Daily, legacy and cross-month windows", () => {
    expect(readingWindow(edition)).toBe("2026-09-06 10:10 → 2026-09-07 10:10 (Asia/Shanghai)");
    const old = legacy as BriefEdition;
    expect(readingWindow(old)).toContain(old.windowStart);
    expect(readingWindow(old)).toContain(old.windowEnd);
    expect(readingWindow({ ...edition, windowStart: "2026-08-31 10:10", windowEnd: "2026-09-01 10:10" })).toContain("2026-08-31 10:10 → 2026-09-01 10:10");
    render();
    const note = document.querySelector("#edition-note");
    expect(note?.hasAttribute("open")).toBe(false);
    expect(note?.textContent).toContain(readingWindow(edition));
    expect(document.querySelector(".r-edition-line")?.textContent).not.toContain("计划运行");
  });

  it("keeps uncertainty visible while secondary naming and time details are collapsed", () => {
    const uncertain = { ...edition.entries[0], fact_status: "unconfirmed" as const, time_status: "date_only" as const, tracking: true };
    render({ ...edition, entries: [uncertain], leadEntryId: uncertain.id });
    expect(document.querySelector(".r-lead .r-warning")?.textContent).toContain("未经证实");
    expect(document.querySelector(".r-lead .r-source-line > span")?.textContent).toBe("持续跟踪");
    expect(document.querySelector(".r-lead .r-topic-link")?.textContent).toContain("相关报道");
    expect(document.querySelector("dialog")).toBeNull();
    window.history.replaceState(null, "", "#" + uncertain.id);
    render({ ...edition, entries: [uncertain], leadEntryId: uncertain.id });
    const signals = document.querySelector(".r-signals")!;
    expect(signals.textContent).toContain("未经证实");
    expect(signals.textContent).toContain("仅核日期");
    expect(signals.querySelector("time")).toBeNull();
    expect(document.querySelector("dialog .r-source-line")?.textContent).toContain("持续跟踪");
    expect(signals.closest("details")).not.toBeNull();
    expect(document.querySelector(".r-evidence-panel")?.textContent).toContain(uncertain.timeNote);
    expect(document.querySelector(".r-evidence details")?.hasAttribute("open")).toBe(false);
  });

  it("renders missing media as text without a large artificial image, and keeps empty departments absent", () => {
    const entry = { ...edition.entries[0], images: undefined, imageNote: "来源没有公开可核实配图" };
    window.history.replaceState(null, "", "#" + entry.id);
    render({ ...edition, entries: [entry], leadEntryId: entry.id, upcoming: [] });
    expect(document.querySelector(".r-lead img")).toBeNull();
    expect(document.querySelector(".r-lead")?.textContent).not.toContain(entry.imageNote);
    expect(document.querySelector("dialog .r-evidence")?.textContent).toContain(entry.imageNote);
    expect(document.querySelectorAll(".r-department")).toHaveLength(0);
    expect(document.querySelector('nav a[href="#upcoming"]')).not.toBeNull();
    expect(document.querySelector(".r-pager")).not.toBeNull();
  });

  it("preserves archive dates, full titles and source anchors in sample links", () => {
    render();
    const row = document.querySelector<HTMLAnchorElement>(".r-archive-list a")!;
    expect(row.querySelector("time")?.textContent).toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(row.querySelector("strong")?.textContent).toBe(manifest.editions.find(item => item.id === manifest.latest)?.archiveTitle);
    expect(row.href).toContain("view=reading");
    expect(readingHref("2026-08-21-pm", "historical-anchor", true)).toBe("/daily-game-brief/?view=reading&edition=2026-08-21-pm&lang=en#historical-anchor");
  });

  it("keeps archive and pager chronological after a late supplement allocates a higher issue", () => {
    const supplementId = "2026-09-28-daily";
    const preceding = manifest.editions.find(item => item.id === "2026-09-27-daily")!;
    const supplemented: BriefManifest = { ...manifest, editions: [
      ...manifest.editions.filter(item => item.id !== supplementId),
      { ...preceding, id: supplementId, date: "2026-09-28", issueNumber: Math.max(...manifest.editions.map(item => item.issueNumber)) + 1, archiveTitle: "日报｜历史补刊测试" },
    ] };
    document.body.innerHTML = renderToStaticMarkup(<ReadingApp initialEdition={{ ...edition, id: supplementId, date: "2026-09-28" }} initialManifest={supplemented} initialSearchIndex={search} />);
    const first = document.querySelector(".r-archive-list a");
    expect(first?.querySelector("strong")?.textContent).toBe(manifest.editions.find(item => item.id === manifest.latest)?.archiveTitle);
    const pager = document.querySelector(".r-pager");
    expect(pager?.querySelector('a[href*="edition=2026-09-27-daily"]')).not.toBeNull();
    expect(pager?.querySelector('a[href*="edition=2026-09-29-daily"]')).not.toBeNull();
  });

  it("preserves the calendar for historical editions, including verified source links", () => {
    const old = legacy as BriefEdition;
    expect(old.upcoming.length).toBeGreaterThan(0);
    render(old);
    expect(document.querySelectorAll(".r-calendar-item")).toHaveLength(old.upcoming.length);
    const first = document.querySelector(".r-calendar-item");
    expect(first?.querySelector("a")?.getAttribute("href")).toBe(old.upcoming[0].source.url);
    expect(first?.querySelector("h3")?.textContent).toBe(old.upcoming[0].title.title_zh_cn || old.upcoming[0].title.title_en);
    expect(document.querySelector(".r-photo--cover figcaption")).toBeNull();
  });

  it("supports theme and accent persistence, disclosure, and cross-edition search", async () => {
    const container = document.createElement("div"); document.body.append(container);
    root = createRoot(container);
    await act(async () => root!.render(<ReadingApp initialEdition={edition} initialManifest={manifest} initialSearchIndex={search} />));
    const dark = container.querySelector<HTMLButtonElement>('button[aria-label="切换夜间模式"]')!;
    await act(async () => dark.click());
    expect(container.querySelector(".reading-app")?.getAttribute("data-theme")).toBe("dark");
    expect(localStorage.getItem("brief-theme")).toBe("dark");
    const jade = container.querySelector<HTMLInputElement>('[data-color="jade"] input')!;
    await act(async () => jade.click());
    expect(localStorage.getItem("brief-accent")).toBe("jade");
    expect(container.querySelector('.r-edition-line a')?.getAttribute("href")).toBe("#edition-directory");
    const editionBar = container.querySelector('.r-edition-bar')!;
    expect(editionBar.firstElementChild?.className).toBe('r-edition-line');
    const directory = editionBar.querySelector(".r-contents")!;
    expect(directory.querySelector("time")?.dateTime).toBe(edition.date);
    expect(directory.querySelector(".r-contents-label")?.textContent).toBe("目录");
    expect(directory.hasAttribute("aria-label")).toBe(false); // Keep the visible issue and label in reading order.
    await act(async () => container.querySelector<HTMLButtonElement>(".r-menu-open")!.click());
    expect(container.querySelectorAll('a[href="#edition-directory"]')).toHaveLength(1);
    expect(container.querySelector(".r-menu-body .r-contents")).toBeNull();
    expect(container.querySelector(".r-menu-body a")?.textContent).toContain("主题追踪");
    await act(async () => container.querySelector<HTMLButtonElement>(".r-sheet-close")!.click());
    expect(editionBar.querySelectorAll('.cu-entry a')).toHaveLength(1);
    expect(editionBar.querySelector('.r-weekly-link')).toBeNull();
    expect(editionBar.querySelector('nav a[href="#outlook"]')?.textContent).toBe('风向');
    expect(container.querySelector('#upcoming + #outlook')).not.toBeNull();
    expect(editionBar.querySelector('time')?.textContent).toBe(edition.date.replaceAll('-', '.'));
    expect(container.querySelector<HTMLDetailsElement>("#edition-note")?.open).toBe(false);
    const about = container.querySelector<HTMLElement>("#edition-note summary")!;
    await act(async () => about.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
    expect(container.querySelector<HTMLDetailsElement>("#edition-note")?.open).toBe(true);
    const input = container.querySelector<HTMLInputElement>('input[type="search"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "历史游戏");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const result = container.querySelector<HTMLAnchorElement>(".r-search-result")!;
    expect(result.textContent).toContain("未经证实");
    expect(result.href).toContain("edition=2026-08-21-pm#historical-anchor");
  });

  it("replaces a failed image with an honest message while retaining the article", async () => {
    const container = document.createElement("div"); document.body.append(container);
    root = createRoot(container);
    await act(async () => root!.render(<ReadingApp initialEdition={edition} initialManifest={manifest} initialSearchIndex={search} />));
    const photo = container.querySelector<HTMLImageElement>(".r-lead img")!;
    expect(photo).not.toBeNull();
    await act(async () => photo.dispatchEvent(new Event("error")));
    expect(container.querySelector(".r-lead img")).toBeNull();
    expect(container.querySelector(".r-lead .r-photo-error")?.textContent).toBe("图片暂时无法加载");
    expect(container.querySelector("h1")?.textContent).toBe(edition.archiveTitle);
  });

  it("does not silently show Chinese content when the requested English overlay is unavailable", async () => {
    vi.spyOn(loaders, "loadBriefManifest").mockResolvedValue(manifest);
    vi.spyOn(loaders, "loadPublishedEdition").mockResolvedValue(edition);
    vi.spyOn(loaders, "loadEnglishLocaleIndex").mockResolvedValue({ schemaVersion: 1, locale: "en", updatedAt: edition.generatedAt, latestCanonicalEditionId: edition.id, latestAvailableEditionId: null, editions: [] });
    const overlay = vi.spyOn(loaders, "loadEnglishOverlay");
    vi.spyOn(englishLoader, "loadEnglishSearchIndex").mockResolvedValue(search);
    const container = document.createElement("div"); document.body.append(container);
    root = createRoot(container);
    await act(async () => root!.render(<ReadingApp english />));
    expect(container.querySelector("h1")?.textContent).toBe("This edition is unavailable");
    expect(container.querySelector(".r-lead")).toBeNull();
    expect(container.textContent).toContain("Read in Chinese");
    expect(overlay).not.toHaveBeenCalled();
  });
  it("retains cover intrinsic ratios inside the shared frame and keeps editorial images at 16:9", () => {
    const old = legacy as BriefEdition;
    const item = old.upcoming.find((game) => game.cover)!;
    expect(item.cover).toBeDefined();
    for (const aspect of ["square", "portrait", "landscape"] as const) {
      render({ ...old, upcoming: [{ ...item, cover: { ...item.cover!, aspect } }] });
      const image = document.querySelector<HTMLImageElement>(".r-photo--cover img")!;
      const ratio = Number(image.getAttribute("width")) / Number(image.getAttribute("height"));
      expect(ratio).toBeCloseTo(aspect === "square" ? 1 : aspect === "portrait" ? 57 / 80 : 16 / 9);
      expect(image.parentElement?.style.getPropertyValue("--r-photo-aspect")).toBe(image.getAttribute("width") + " / " + image.getAttribute("height"));
    }
    render();
    const lead = document.querySelector<HTMLImageElement>(".r-lead img")!;
    expect(Number(lead.width) / Number(lead.height)).toBeCloseTo(16 / 9);
    expect(lead.getAttribute("loading")).toBe("eager");
    expect(lead.getAttribute("fetchPriority")).toBe("high");
    expect(lead.getAttribute("decoding")).toBe("async");
  });

  it.each(["#archive", "#outlook", "#upcoming"])("defers the offscreen cover on a direct %s visit", (section) => {
    window.history.replaceState(null, "", section);
    render();
    const image = document.querySelector<HTMLImageElement>(".r-lead img")!;
    expect(image.getAttribute("loading")).toBe("lazy");
    expect(image.getAttribute("fetchPriority")).toBe("auto");
    expect(image.src).toContain(readingLead(edition)!.images![0].url);
  });

  it("keeps icons decorative and outside keyboard order, with no text-glyph substitute", () => {
    render();
    const icons = [...document.querySelectorAll(".reading-app svg")];
    expect(icons.length).toBeGreaterThan(10);
    for (const icon of icons) {
      expect(icon.getAttribute("aria-hidden")).toBe("true");
      expect(icon.getAttribute("focusable")).toBe("false");
    }
    const back = document.querySelector('.r-footer a[href="#top"]')!;
    expect(back.querySelector("svg")).not.toBeNull();
    expect(back.textContent).not.toContain("↑");
  });

  it("marks media ready on load and restores focus when closing reading settings with Escape", async () => {
    const container = document.createElement("div"); document.body.append(container);
    root = createRoot(container);
    await act(async () => root!.render(<ReadingApp initialEdition={edition} initialManifest={manifest} initialSearchIndex={search} />));
    const photo = container.querySelector<HTMLImageElement>(".r-lead img")!;
    await act(async () => photo.dispatchEvent(new Event("load")));
    expect(photo.dataset.loaded).toBe("true");
    const settings = container.querySelector<HTMLDetailsElement>(".r-settings")!;
    settings.open = true;
    settings.querySelector<HTMLInputElement>("input")!.focus();
    await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(settings.open).toBe(false);
    expect(document.activeElement).toBe(settings.querySelector("summary"));
  });

  it("keeps English content in the same lead and evidence structure", () => {
    const lead = readingLead(edition)!;
    const englishEdition = { ...edition, archiveTitle: "Daily | Test English headline", entries: [{ ...lead, headline: "English headline", summary: "English summary" }] };
    window.history.replaceState(null, "", "#" + lead.id);
    render(englishEdition, true);
    expect(document.querySelector("h1")?.textContent).toBe(englishEdition.archiveTitle);
    expect(document.querySelector(".r-lead-summary")?.textContent).toBe("English summary");
    expect(document.querySelector(".r-evidence summary")?.textContent).toBe("Sources & verification");
    expect(document.querySelector(".r-controls a")?.getAttribute("href")).not.toContain("lang=en");
  });
});


describe("restored release calendar", () => {
  it("filters past and out-of-window releases with cross-year dates", () => {
    const item = (calendarSnapshot as BriefEdition).upcoming[0];
    const items = ["12.30", "12.31", "01.14", "01.15", "02.30"].map((date) => ({ ...item, date }));
    expect(calendarWindow(items, "2026-12-30", "2026-12-30").map((entry) => entry.date)).toEqual(["2026-12-31", "2027-01-14"]);
    expect(calendarDate("02.30", "2026-02-01")).toBeUndefined();
    expect(calendarDate("2026-09-08", "2026-09-07")).toBe("2026-09-08");
  });

  it("uses the latest nonempty snapshot without merging superseded records", async () => {
    const snapshot = calendarSnapshot as BriefEdition;
    vi.mocked(loaders.loadArchivedEdition).mockResolvedValueOnce({ ...edition, upcoming: [] }).mockResolvedValueOnce(snapshot);
    const result = await loadReadingCalendar(edition, manifest, false);
    expect(result?.sourceId).toBe(snapshot.id);
    expect(result?.items.length).toBeGreaterThan(0);
    expect(result?.items.every((item) => item.date > "2026-09-07" && item.date <= "2026-09-22")).toBe(true);
    expect(loaders.loadArchivedEdition).toHaveBeenCalledTimes(2);
    expect(edition.upcoming).toEqual([]);
  });

  it("restores visible games and discloses their archive provenance", async () => {
    const container = document.createElement("div"); document.body.append(container);
    root = createRoot(container);
    await act(async () => root!.render(<ReadingApp initialEdition={edition} initialManifest={manifest} initialSearchIndex={search} />));
    const section = container.querySelector("#upcoming")!;
    expect(section.querySelectorAll(".r-calendar-item").length).toBeGreaterThan(0);
    expect(section.textContent).toContain("本期未重新核验");
    expect(section.textContent).toContain("2026-08-31");
    expect(section.querySelector('a[href*="edition=2026-08-31-daily#upcoming"]')).not.toBeNull();
  });

  it("keeps failures distinct from an empty release calendar and supports retry", async () => {
    vi.mocked(loaders.loadArchivedEdition).mockRejectedValueOnce(new Error("network"));
    const container = document.createElement("div"); document.body.append(container);
    root = createRoot(container);
    await act(async () => root!.render(<ReadingApp initialEdition={edition} initialManifest={manifest} initialSearchIndex={search} />));
    expect(container.querySelector("#upcoming")?.textContent).toContain("暂时无法读取");
    await act(async () => container.querySelector<HTMLButtonElement>(".r-calendar-empty button")!.click());
    expect(container.querySelectorAll(".r-calendar-item").length).toBeGreaterThan(0);
  });
});


it("keeps a readable calendar item and a stable cover slot after cover load failure", async () => {
  const old = legacy as BriefEdition;
  const container = document.createElement("div"); document.body.append(container);
  root = createRoot(container);
  await act(async () => root!.render(<ReadingApp initialEdition={old} initialManifest={manifest} initialSearchIndex={search} />));
  const image = container.querySelector<HTMLImageElement>(".r-photo--cover img")!;
  const item = image.closest(".r-calendar-item")!;
  const title = item.querySelector("h3")?.textContent;
  await act(async () => image.dispatchEvent(new Event("error")));
  expect(item.querySelector(".r-cover-unavailable")?.textContent).toContain("封面暂不可用");
  expect(item.querySelector("h3")?.textContent).toBe(title);
  expect(item.querySelector(".r-calendar-date")).not.toBeNull();
});


describe("reader navigation continuity", () => {
  it("tracks the current section and encoded news fragment when changing language", async () => {
    vi.spyOn(window, "requestAnimationFrame").mockReturnValue(0);
    window.history.replaceState(null, "", "/daily-game-brief/?month=2026-09&q=Steam&results=24#archive");
    const container = document.createElement("div"); document.body.append(container);
    root = createRoot(container);
    await act(async () => root!.render(<ReadingApp initialEdition={edition} initialManifest={manifest} initialSearchIndex={search} />));
    for (const hash of ["#upcoming", "#news", "#%E6%B8%B8%E6%88%8F"]) {
      await act(async () => {
        window.history.replaceState(null, "", hash);
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      });
      const link = new URL(container.querySelector<HTMLAnchorElement>(".r-controls a")!.href);
      expect(link.hash).toBe(hash);
      expect(Object.fromEntries(link.searchParams)).toMatchObject({
        edition: edition.id, lang: "en", month: "2026-09", q: "Steam", results: "24",
      });
    }
  });

  it("restores shared search parameters and responds to browser history", async () => {
    vi.spyOn(window, "requestAnimationFrame").mockReturnValue(0); // Scroll restoration is covered by real-browser tests.
    window.history.replaceState(null, "", "/daily-game-brief/?q=历史游戏&results=24#archive");
    const container = document.createElement("div"); document.body.append(container);
    root = createRoot(container);
    await act(async () => root!.render(<ReadingApp initialEdition={edition} initialManifest={manifest} initialSearchIndex={search} />));
    expect(container.querySelector<HTMLInputElement>('input[type="search"]')?.value).toBe("历史游戏");
    expect(container.querySelector(".r-search-result")?.textContent).toContain("历史游戏跨期新闻");
    await act(async () => {
      window.history.replaceState(null, "", "/daily-game-brief/#archive");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(container.querySelector<HTMLInputElement>('input[type="search"]')?.value).toBe("");
    expect(container.querySelector(".r-archive-list")).not.toBeNull();
  });

  it("closes settings when keyboard focus leaves, without stealing the new focus", async () => {
    const container = document.createElement("div"); document.body.append(container);
    root = createRoot(container);
    await act(async () => root!.render(<ReadingApp initialEdition={edition} initialManifest={manifest} initialSearchIndex={search} />));
    const panel = container.querySelector<HTMLDetailsElement>(".r-settings")!;
    const radio = panel.querySelector<HTMLInputElement>("input")!;
    const next = container.querySelector<HTMLAnchorElement>(".r-lead .r-source-line a")!;
    panel.open = true;
    await act(async () => { radio.focus(); next.focus(); });
    expect(panel.open).toBe(false);
    expect(document.activeElement).toBe(next);
  });
});

it("opens and closes the single catch-up entrance while preserving original reading regions", async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root!.render(<ReadingApp initialEdition={edition} initialManifest={manifest} initialSearchIndex={search} />));
  const entrance = container.querySelector('.cu-entry a') as HTMLAnchorElement;
  await act(async () => entrance.click());
  expect(window.location.search).toContain('catchup=1');
  expect(container.querySelector('#catchup')).not.toBeNull();
  expect(container.querySelector('#content')?.closest('[hidden]')).not.toBeNull();
  expect(container.querySelector('#archive')).not.toBeNull();
  expect(container.querySelector('#upcoming')).not.toBeNull();
  expect(container.querySelectorAll(".cu-back")).toHaveLength(1);
  expect(container.querySelector(".r-header a.r-contents")).toBeNull();
  expect(container.querySelector('.r-header a[href="#content"]')).toBeNull();
  await followBack(() => container.querySelector<HTMLAnchorElement>(".cu-back")!.click());
  expect(window.location.search).not.toContain('catchup=1');
  expect(container.querySelector('#content')?.closest('[hidden]')).toBeNull();
});


describe("topic history navigation", () => {
  it("links only to topics that contain another indexed story", () => {
    const standalone = { ...edition.entries[0], title: { ...edition.entries[0].title, title_key: "unpublished-singleton" } };
    const value = { ...edition, entries: [standalone, ...edition.entries.slice(1)] };
    render(value);
    expect(document.getElementById(standalone.id)?.querySelector(".r-topic-link")).toBeNull();
    for (const entry of value.entries) {
      const key = topicKey({ titleKey: entry.title.title_key, titleEn: entry.title.title_en });
      const link = document.getElementById(entry.id)?.querySelector<HTMLAnchorElement>(".r-topic-link");
      if (!chineseTopics.has(key)) {
        expect(link).toBeNull();
        continue;
      }
      const params = new URL(link!.href).searchParams;
      expect(params.get("cuTopic")).toBe(key);
      expect(params.get("edition")).toBe(edition.id);
      expect(params.get("cuDays")).toBe("all");
    }
  });
  it("keeps the language-switch target synchronized with catch-up filters", async () => {
    window.history.replaceState(null, "", "/daily-game-brief/?catchup=1&cuDays=all");
    document.body.innerHTML = '<div id="root"></div>';
    root = createRoot(document.getElementById("root")!);
    await act(async () => root!.render(<ReadingApp initialEdition={edition} initialManifest={manifest} initialSearchIndex={search} />));
    await act(async () => { await vi.dynamicImportSettled(); });
    await act(async () => document.querySelector<HTMLInputElement>("#cu-topic-search")!.focus());
    await act(async () => document.querySelector<HTMLElement>('[role="option"][data-topic="title:archive"]')!.click());
    const href = document.querySelector<HTMLAnchorElement>('.r-controls a[lang="en"]')!.href;
    const params = new URL(href).searchParams;
    expect(params.get("cuTopic")).toBe("title:archive");
    expect(params.get("cuDays")).toBe("all");
    expect(params.get("cuFrom")).toBe("2026-08-21");
    expect(params.get("cuTo")).toBe("2026-08-21");
    expect(params.get("lang")).toBe("en");
  });
});


it.each([false, true])("links both real November GTA VI editions to the same reviewed dossier (English=%s)", english => {
  for (const snapshot of [november6, november7]) {
    const value = snapshot as BriefEdition;
    const story = value.entries.find(item => item.title.title_en === "Grand Theft Auto VI")!;
    const originalKey = story.title.title_key;
    render(value, english);
    const href = document.querySelector<HTMLAnchorElement>(`article[id="${story.id}"] .r-topic-link`)!.href;
    const params = new URL(href).searchParams;
    expect(params.get("cuTopic")).toBe("grand-theft-auto-vi");
    expect(params.get("edition")).toBe(value.id);
    expect(params.get("lang")).toBe(english ? "en" : null);
    expect(story.title.title_key).toBe(originalKey);
  }
});

it.each([false, true])("moves keyboard focus when opening and closing catch-up (English=%s)", async english => {
  vi.spyOn(window, "requestAnimationFrame").mockReturnValue(0);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  const container = document.createElement("div"); document.body.append(container);
  root = createRoot(container);
  await act(async () => root!.render(<ReadingApp initialEdition={edition} initialManifest={manifest} initialSearchIndex={search} english={english} />));
  for (let i = 0; i < 2; i++) {
    const entrance = container.querySelector<HTMLAnchorElement>(".cu-entry a")!;
    await act(async () => { entrance.focus(); entrance.click(); });
    expect(document.activeElement).toBe(container.querySelector("#cu-title"));
    expect(container.querySelector("#cu-title")?.getAttribute("tabindex")).toBe("-1");
    const close = container.querySelector<HTMLAnchorElement>(".cu-back")!;
    close.focus();
    await followBack(() => close.click());
    expect(document.activeElement).toBe(container.querySelector(".cu-entry a"));
  }
});

it("moves from Topics to archive search without a second focus or scroll stop", async () => {
  vi.spyOn(window, "requestAnimationFrame").mockReturnValue(0);
  window.history.replaceState(null, "", "/daily-game-brief/?catchup=1&q=archive#catchup");
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root!.render(<ReadingApp initialEdition={edition} initialManifest={manifest} initialSearchIndex={search} />));
  const archive = container.querySelector<HTMLElement>("#archive")!;
  const input = archive.querySelector("input")!;
  const focus = vi.spyOn(input, "focus");
  const sectionFocus = vi.spyOn(archive, "focus");
  archive.scrollIntoView = vi.fn(() => expect(archive.closest("[hidden]")).toBeNull());
  const push = vi.spyOn(window.history, "pushState");
  await act(async () => container.querySelector<HTMLButtonElement>(".r-find")!.click());
  expect(push).toHaveBeenCalledOnce();
  expect(window.location.hash).toBe("#archive");
  expect(input.value).toBe("archive");
  expect(document.activeElement).toBe(input);
  expect(focus).toHaveBeenCalledOnce();
  expect(sectionFocus).not.toHaveBeenCalled();
  expect(archive.scrollIntoView).toHaveBeenCalledOnce();
});

it.each(["content", "upcoming", "archive"])("leaves catch-up for %s in a single history step and restores it on Back", async anchor => {
  vi.spyOn(window, "requestAnimationFrame").mockReturnValue(0);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  const savedSearch = "?view=reading&edition=2026-09-07-daily&lang=en&q=archive&results=24&catchup=1&cuDays=all&cuTopic=title%3Aarchive&cuLimit=24";
  window.history.replaceState(null, "", `/daily-game-brief/${savedSearch}#catchup`);
  const container = document.createElement("div"); document.body.append(container);
  root = createRoot(container);
  await act(async () => root!.render(<ReadingApp initialEdition={edition} initialManifest={manifest} initialSearchIndex={search} english />));
  const push = vi.spyOn(window.history, "pushState");
  const target = container.querySelector<HTMLElement>(`#${anchor}`)!;
  target.scrollIntoView = vi.fn(() => expect(target.closest("[hidden]")).toBeNull());
  const link = container.querySelector<HTMLAnchorElement>(`.r-header nav a[href$="#${anchor}"]`)!;
  const href = new URL(link.href);
  expect(href.searchParams.has("catchup")).toBe(false);
  expect(href.searchParams.has("cuTopic")).toBe(false);
  expect(href.searchParams.has("cuDays")).toBe(false);
  expect(href.searchParams.get("q")).toBe("archive");
  expect(href.searchParams.get("lang")).toBe("en");
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
  await act(async () => { link.dispatchEvent(event); });
  expect(event.defaultPrevented).toBe(true); // No second native anchor-history entry.
  expect(push).toHaveBeenCalledTimes(1);
  expect(window.location.href).toBe(href.href);
  expect(container.querySelector("#catchup")).toBeNull();
  if (anchor !== "content") expect(target.scrollIntoView).toHaveBeenCalledWith({ block: "start", behavior: "instant" });
  expect(document.activeElement).toBe(target);
  expect(target.tabIndex).toBe(-1);
  await act(async () => {
    await new Promise<void>(resolve => {
      window.addEventListener("popstate", () => resolve(), { once: true });
      window.history.back();
    });
  });
  expect(window.location.search).toBe(savedSearch);
  expect(container.querySelector("#catchup")).not.toBeNull();
  expect(container.querySelector<HTMLInputElement>("#cu-topic-search")?.dataset.topic).toBe("title:archive");
  expect(container.querySelector("#cu-title")).not.toBe(document.activeElement);
  await act(async () => {
    await new Promise<void>(resolve => {
      window.addEventListener("popstate", () => resolve(), { once: true });
      window.history.forward();
    });
  });
  expect(window.location.href).toBe(href.href);
  expect(container.querySelector("#catchup")).toBeNull();
});

it.each([{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }])("keeps modified main-navigation clicks native without closing catch-up (%j)", async modifiers => {
  vi.spyOn(window, "requestAnimationFrame").mockReturnValue(0);
  window.history.replaceState(null, "", "/daily-game-brief/?catchup=1&cuDays=30&cuTo=2026-11-07#catchup");
  const container = document.createElement("div"); document.body.append(container);
  root = createRoot(container);
  await act(async () => root!.render(<ReadingApp initialEdition={edition} initialManifest={manifest} initialSearchIndex={search} />));
  const before = window.location.href;
  const push = vi.spyOn(window.history, "pushState");
  const link = container.querySelector<HTMLAnchorElement>('.r-header nav a[href$="#archive"]')!;
  let preventedByApp = true;
  // Stop jsdom's unsupported navigation only after React has handled the event.
  const stopNative = (event: MouseEvent) => { preventedByApp = event.defaultPrevented; event.preventDefault(); };
  document.addEventListener("click", stopNative, { once: true });
  await act(async () => { link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...modifiers })); });
  expect(preventedByApp).toBe(false);
  expect(push).not.toHaveBeenCalled();
  expect(window.location.href).toBe(before);
  expect(container.querySelector("#catchup")).not.toBeNull();
  expect(new URL(link.href).searchParams.has("catchup")).toBe(false);
});

it.each(["content", "upcoming", "archive", "outlook"])("does not let stale archive-search restoration override an explicit %s destination", async anchor => {
  const frames = new Map<number, FrameRequestCallback>();
  let frameId = 0;
  vi.spyOn(window, "requestAnimationFrame").mockImplementation(callback => { frames.set(++frameId, callback); return frameId; });
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(id => { frames.delete(id); });
  const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  const originalState = { readingSearch: { query: "archive", y: 6700 }, unrelated: "keep" };
  window.history.replaceState(originalState, "", "/daily-game-brief/?q=archive&results=24&catchup=1#catchup");
  const container = document.createElement("div"); document.body.append(container);
  root = createRoot(container);
  await act(async () => root!.render(<ReadingApp initialEdition={edition} initialManifest={manifest} initialSearchIndex={search} />));
  const initialTarget = container.querySelector<HTMLElement>("#catchup")!;
  initialTarget.scrollIntoView = vi.fn();
  await act(async () => {
    for (const [id, callback] of frames) { frames.delete(id); callback(0); }
  });
  const target = container.querySelector<HTMLElement>(`#${anchor}`)!;
  target.scrollIntoView = vi.fn();
  const control = container.querySelector<HTMLAnchorElement>(`.r-header nav a[href$="#${anchor}"]`)!;
  await act(async () => control.click());
  expect(window.history.state).toEqual({ unrelated: "keep", catchupPosition: null, readingSearch: null });
  await act(async () => {
    for (const [id, callback] of frames) { frames.delete(id); callback(0); }
  });
  expect(scroll).not.toHaveBeenCalledWith({ top: 6700, behavior: "instant" });
  expect(document.activeElement).toBe(target);
  if (anchor === "content") expect(scroll).toHaveBeenCalledWith({ top: 0 });
  else expect(target.scrollIntoView).toHaveBeenCalledWith({ block: "start", behavior: "instant" });
  await act(async () => {
    await new Promise<void>(resolve => {
      window.addEventListener("popstate", () => resolve(), { once: true });
      window.history.back();
    });
  });
  expect(window.history.state).toMatchObject(originalState);
  expect(container.querySelector("#catchup")).not.toBeNull();
});

it("labels the skip link for the current view and targets a focusable section", async () => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  window.history.replaceState(null, "", "/daily-game-brief/?catchup=1");
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root!.render(<ReadingApp initialEdition={edition} initialManifest={manifest} initialSearchIndex={search} />));
  const link = container.querySelector<HTMLAnchorElement>(".r-skip")!;
  expect(link.textContent).toBe("跳到主题追踪");
  expect(link.hash).toBe("#catchup");
  expect(container.querySelector(link.hash)?.getAttribute("tabindex")).toBe("-1");
  await act(async () => container.querySelector<HTMLAnchorElement>(".cu-back")!.click());
  expect(link.textContent).toBe("跳到新闻正文");
  expect(link.hash).toBe("#content");
  expect(container.querySelector(link.hash)?.getAttribute("tabindex")).toBe("-1");
});
