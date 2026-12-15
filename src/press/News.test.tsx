import { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import current from "../../public/data/archive/2026/12/2026-12-14-daily.json";
import early from "../../public/data/archive/2026/08/2026-08-21-am.json";
import september from "../../public/data/archive/2026/09/2026-09-13-daily.json";
import { Photo } from "../components/ReadingPhoto";
import { readingLead } from "../lib/reading";
import type { BriefEdition, BriefEntry, EnglishLocaleOverlay } from "../types";
import { Evidence, Lead, Story, StoryReader } from "./News";
import { fullHeadline, headlineParts } from "./typography";

// New issues can turn today's single-story topic into a series.
vi.mock("virtual:reader-related", () => ({
  englishTopics: new Set(["escape-from-tarkov"]),
  chineseTopics: new Set(["escape-from-tarkov", "injustice-3"]),
}));

const edition = current as BriefEdition;
const old = early as BriefEdition;
const first = readingLead(edition)!;
const second = edition.entries[0];
const originals = import.meta.glob<BriefEdition>("../../public/data/archive/2026/08/2026-08-2[1-4]-*.json", { import: "default" });
const overlays = import.meta.glob<EnglishLocaleOverlay>("../../public/data/locales/en/archive/2026/08/2026-08-2[1-4]-*.json", {
  import: "default",
});
const node = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  document.body.innerHTML = "<main></main>";
  root = createRoot(node("main"));
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function mount(ui: ReactNode) {
  await act(async () => root.render(ui));
}

async function click(selector: string) {
  await act(async () => node(selector).click());
}

async function key(key: string, options: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options });
  await act(async () => {
    document.activeElement!.dispatchEvent(event);
  });
  return event.defaultPrevented;
}

function Reader({ entries = [first, second, edition.entries[1]], english = false }: { entries?: BriefEntry[]; english?: boolean }) {
  const [index, setIndex] = useState(0);
  return (
    <StoryReader
      edition={edition}
      entries={entries}
      index={index}
      english={english}
      move={(id) => setIndex(entries.findIndex((entry) => entry.id === id))}
      close={vi.fn()}
    />
  );
}

describe("daily headlines and evidence", () => {
  it("keeps names, timestamps and closing punctuation together without changing copied text", () => {
    const title = "《战神：劳菲》：2027年5月20日12时59分发售";
    const pieces = headlineParts(title);
    expect(pieces.map((p) => p.text).join("")).toBe(title);
    expect(pieces.filter((p) => p.keep).map((p) => p.text)).toEqual(
      expect.arrayContaining(["《战神：劳菲》：", "2027年5月20日", "12时59分"])
    );
    const prose = headlineParts(first.summary, true);
    expect(prose.map((p) => p.text).join("")).toBe(first.summary);
    expect(prose.at(-1)).toEqual({ text: "原因尚未公开。", keep: true });
    expect(headlineParts("《UNDERGROUND CASINO》")).toEqual([{ text: "《UNDERGROUND CASINO》", keep: false }]);
    expect(headlineParts("《瞄准大作战（AMPANIC，暂译）》").at(-1)).toEqual({ text: "暂译）》", keep: true });
    expect(headlineParts("December 10 at 2:00 PM").at(-1)).toEqual({ text: "2:00 PM", keep: true });
  });

  it("pins copied anchors to the issue and keeps the unabridged archive heading", async () => {
    await mount(
      <>
        <Lead english edition={edition} entry={first} open={vi.fn()} />
        <Story english editionId={edition.id} entry={second} open={vi.fn()} />
      </>
    );
    expect(node("h1").textContent).toBe(edition.archiveTitle);
    const anchors = document.querySelectorAll<HTMLAnchorElement>('a[aria-haspopup="dialog"]');
    expect(anchors).toHaveLength(2);
    expect(node(".r-lead-image img")).not.toBeNull();
    expect(node(".r-lead-image").closest("a")).toBeNull();
    expect(node(".r-lead-summary").closest("a")).toBeNull();
    expect(node(".r-lead-grid h1 a")).toBe(anchors[0]);
    expect(node(".r-lead-grid .r-source").getAttribute("target")).toBe("_blank");
    for (const link of anchors) {
      const target = new URL(link.href);
      expect(target.searchParams.get("edition")).toBe(edition.id);
      expect(target.searchParams.get("lang")).toBe("en");
      expect(target.hash).toBe("#" + link.closest("article")!.id);
      expect(link.getAttribute("aria-hidden")).not.toBe("true");
    }
  });

  it("defers a hidden edition's eager cover, retaining the issue and its headline link", async () => {
    const lead = (loading: "hidden" | "eager") => <Lead edition={edition} entry={first} english={false} open={vi.fn()} loading={loading} />;
    await mount(lead("hidden"));
    expect(node("img")).toBeNull();
    expect(node(".r-lead-link").textContent).toBe(edition.archiveTitle);
    await mount(lead("eager"));
    const image = node<HTMLImageElement>(".r-lead-image img");
    expect(image.getAttribute("loading")).toBe("eager");
    expect(image.src.endsWith(first.images![0].url)).toBe(true);
    expect(image.alt).toBe(first.images![0].alt);
  });

  it("separates the report's status from its verification, next to the source and before sharing", async () => {
    await mount(<Reader />);
    const story = node(".r-story-detail");
    expect(node(".r-kicker .r-report-status").textContent).toBe("媒体转述官方");
    expect(story.textContent?.match(/媒体转述官方/g)).toHaveLength(1);
    expect(node(".r-source-line").nextElementSibling).toBe(node(".r-evidence"));
    expect(node(".r-evidence").nextElementSibling).toBe(node(".r-story-actions"));
    expect(node(".r-evidence-panel").textContent).toContain(first.verification);
    expect(node(".r-evidence-panel").textContent).toContain(first.timeNote);
  });

  it("keeps the unconfirmed qualifier ahead of attribution for a rumor relayed by the press", async () => {
    await mount(<Reader entries={[{ ...first, section: "rumors", fact_status: "media_relay_official" }]} />);
    expect(node(".r-kicker .r-report-status")).toBeNull();
    expect(node(".r-kicker .r-warning").textContent).toContain("未经证实");
    expect(node(".r-signals").textContent).toContain("媒体转述官方");
  });

  it("reverses a photo resize without leaving a stale animation, and respects reduced motion", async () => {
    await mount(<Reader />);
    const photo = node<HTMLDivElement>(".r-story-photo");
    node(".r-sheet-body").getBoundingClientRect = () => new DOMRect(0, 50, 390, 640);
    const cancel = vi.fn();
    const animate = vi.fn(() => ({ cancel }));
    Object.assign(photo, {
      animate,
      getBoundingClientRect: () => photo.dataset.large ? new DOMRect(20, 120, 350, 197) : new DOMRect(230, 127, 140, 79),
    });
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    await click(".r-story-photo button");
    expect(animate).toHaveBeenCalledOnce();
    await click(".r-story-photo button");
    expect(cancel).toHaveBeenCalledOnce();
    expect(animate).toHaveBeenCalledTimes(2);
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    await click(".r-story-photo button");
    expect(cancel).toHaveBeenCalledTimes(2);
    expect(animate).toHaveBeenCalledTimes(2);
    expect(photo.dataset.large).toBe("true");
  });

  it("resizes the illustration in place and resets it when paging, with no control for a text-only story", async () => {
    await mount(<Reader entries={[first, second, { ...edition.entries[1], images: [] }]} />);
    const toggle = node(".r-story-photo button");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    toggle.focus();
    await click(".r-story-photo button");
    expect(document.activeElement).toBe(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(node<HTMLImageElement>(".r-story-photo img").src.endsWith(first.images![0].url)).toBe(true);
    expect(node(".r-summary").textContent).toBe(first.summary);
    await key("ArrowRight");
    expect(node(".r-story-photo button").getAttribute("aria-expanded")).toBe("false");
    await key("ArrowRight");
    expect(node(".r-story-photo")).toBeNull();
    expect(node(".r-evidence-panel")).not.toBeNull();
  });

  it("reveals clipped evidence in the sheet and keeps the disclosure reachable on small screens", async () => {
    await mount(<Reader />);
    const body = node(".r-sheet-body");
    const summary = node("summary");
    const details = node<HTMLDetailsElement>("details");
    const scrollBy = vi.fn();
    body.scrollBy = scrollBy;
    body.getBoundingClientRect = () => new DOMRect(0, 50, 350, 440);
    summary.focus();
    async function toggle(top: number, height: number, open = true) {
      details.getBoundingClientRect = () => new DOMRect(0, top, 350, height);
      await act(async () => {
        details.open = open;
        details.dispatchEvent(new Event("toggle"));
      });
    }
    await toggle(310, 160);
    expect(scrollBy).not.toHaveBeenCalled();
    await toggle(380, 245);
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 143, behavior: "instant" });
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    await toggle(180, 740);
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 122, behavior: "smooth" });
    scrollBy.mockClear();
    await toggle(320, 600, false);
    expect(scrollBy).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(summary);
  });

  it("keeps editorial tracking distinct from related reporting, including single-story topics", async () => {
    const single = { ...edition.entries[1], tracking: true };
    await mount(
      <>
        <Lead edition={edition} entry={single} english={false} open={vi.fn()} />
        <Story editionId={edition.id} entry={single} english={false} open={vi.fn()} />
        <Reader entries={[single]} />
      </>
    );
    expect(document.querySelectorAll(".r-topic-link")).toHaveLength(0);
    expect(node(".r-lead-copy").textContent).toContain("持续跟踪");
    expect(node(".r-story-detail .r-source-line").textContent).toContain("持续跟踪");
    await mount(<Lead edition={edition} entry={first} english={false} open={vi.fn()} />);
    expect(node(".r-topic-link").textContent).toBe("相关报道");
    expect(node(".r-topic-link").getAttribute("href")).toContain("cuTopic=escape-from-tarkov");
  });

  it("exposes a topic only in the languages with another published story", async () => {
    const story = { ...first, title: { ...first.title, title_key: "injustice-3" } };
    await mount(<Reader entries={[story]} />);
    expect(node(".r-topic-link").textContent).toBe("相关报道");
    await mount(<Reader entries={[story]} english />);
    expect(node(".r-topic-link")).toBeNull();
    await mount(<Reader entries={[first]} english />);
    expect(node(".r-topic-link").textContent).toBe("Related stories");
  });

  it("restores missing twice-daily subjects without altering modern reports", async () => {
    const story = readingLead(old)!;
    await mount(<Story entry={story} editionId={old.id} english={false} open={vi.fn()} />);
    expect(node("h3").textContent).toBe(story.title.title_zh_cn + " " + story.headline);
    expect(node(".r-warning").textContent).toContain("未经证实");
    await mount(<Story entry={story} editionId={edition.id} english={false} open={vi.fn()} />);
    expect(node("h3").textContent).toBe(story.headline);
  });

  it.each([
    ["2026-08-21-am", 21, 21],
    ["2026-08-21-pm", 6, 6],
    ["2026-08-22-am", 13, 0],
    ["2026-08-22-pm", 1, 1],
    ["2026-08-23-am", 1, 1],
    ["2026-08-23-pm", 5, 4],
    ["2026-08-24-am", 3, 3],
    ["2026-08-24-pm", 4, 0],
  ] as const)("restores the separate subject column for %s without rewriting any original text", async (id, zh, en) => {
    const issue = await originals["../../public/data/archive/2026/08/" + id + ".json"]();
    const overlay = await overlays["../../public/data/locales/en/archive/2026/08/" + id + ".json"]();
    for (const english of [false, true]) {
      let added = 0;
      for (const { title, headline: original, id: entryId } of issue.entries) {
        const headline = english ? overlay.entries.find((item) => item.entryId === entryId)!.headline : original;
        const visible = fullHeadline({ title, headline }, english, id);
        expect(visible.endsWith(headline)).toBe(true);
        if (visible !== headline) added++;
        if (entryId === "2026-08-23-pm-features-0") expect(visible).toContain(english ? "The Duskbloods" : "黄昏之血");
      }
      expect(added).toBe(english ? en : zh);
    }
  });

  it("keeps names already present despite capitalization, curly apostrophes or a shorter modern title", () => {
    const title = { ...first.title, title_en: "Lazy Witch’s Factory" };
    const headline = "Lazy Witch's Factory opens";
    expect(fullHeadline({ title, headline }, true, old.id)).toBe(headline);
    expect(fullHeadline({ title, headline: headline.toUpperCase() }, true, old.id)).toBe(headline.toUpperCase());
    expect(fullHeadline({ title, headline: "Witch's Factory opens" }, true, "2026-08-25-am")).toBe("Witch's Factory opens");
  });

  it("sends the official shortcut to the primary source without changing the order of evidence", async () => {
    const entry = (september as BriefEdition).entries.find((e) => e.id === "2026-09-13-daily-news-0")!;
    await mount(<Reader entries={[entry]} />);
    expect(node(".r-source").textContent).toBe("Xbox Wire");
    expect(Array.from(document.querySelectorAll(".r-evidence li > :first-child"), (el) => el.textContent)).toEqual(
      entry.sources.map((source) => source.label)
    );
    expect(node(".r-evidence li bdi").textContent).toBe("Xbox Wire");
    const urls = Array.from(document.querySelectorAll<HTMLAnchorElement>('dialog a[target="_blank"]'), (el) => el.href);
    expect(urls.sort()).toEqual(entry.sources.map((source) => source.url).sort());
  });

  it.each([false, true])("credits a matching photo and report once, retaining both evidence roles (English %s)", async (english) => {
    await mount(<Reader entries={[first]} english={english} />);
    await click(".r-evidence summary");
    const source = node<HTMLAnchorElement>(".r-source-line .r-source");
    expect(source.href).toBe(first.sources[0].url);
    expect(source.textContent).toBe(first.images![0].credit);
    expect(node(".r-credit-type").textContent).toBe(english ? "Secondary source · Image" : "补充来源 · 图源");
    expect(node(".r-evidence ul")).toBeNull();
    expect(document.querySelectorAll('dialog a[target="_blank"]')).toHaveLength(1);
  });

  it("keeps a single usable shortcut for the story, evidence and matching photo, with separate credits", async () => {
    const image = { ...first.images![0], credit: "Studio credit" };
    await mount(<Reader entries={[{ ...first, images: [image] }]} />);
    await click(".r-evidence summary");
    expect(node<HTMLAnchorElement>(".r-source-line .r-source").href).toBe(first.sources[0].url);
    expect(document.querySelectorAll('dialog a[target="_blank"]')).toHaveLength(1);
    expect(node(".r-evidence li").textContent).toBe("AUTOMATON补充图源 · Studio credit");
    const separate = { ...image, sourceUrl: image.sourceUrl + "?ref=image" };
    await mount(<Reader entries={[{ ...first, images: [separate] }]} />);
    expect(document.querySelectorAll('dialog a[target="_blank"]')).toHaveLength(2);
    expect(node<HTMLAnchorElement>(".r-evidence a").href).toBe(separate.sourceUrl);
  });

  it("links one source once in the evidence panel even when it supplies the photo", async () => {
    await mount(<Evidence entry={first} english={false} />);
    expect(document.querySelectorAll(".r-evidence a")).toHaveLength(1);
    expect(node(".r-evidence li").textContent).toBe("AUTOMATON补充 · 图源");
    const image = { ...first.images![0], credit: "Studio credit" };
    const story = { ...first, images: [image] };
    await mount(<Evidence entry={story} english />);
    expect(document.querySelectorAll(".r-evidence a")).toHaveLength(1);
    expect(node(".r-evidence li a").textContent).toBe("AUTOMATON");
    expect(node(".r-evidence li span").textContent).toContain("Secondary");
    expect(node(".r-evidence li small").textContent).toBe("Image · Studio credit");
    const different = { ...image, sourceUrl: image.sourceUrl + "?ref=image" };
    await mount(<Evidence entry={{ ...first, images: [different] }} english />);
    expect(document.querySelectorAll(".r-evidence a")).toHaveLength(2);
    expect(node<HTMLAnchorElement>(".r-evidence-panel > a").href).toBe(different.sourceUrl);
  });

  it("distinguishes supplemental records inside ordinary news from this edition's current reports", async () => {
    const story: BriefEntry = { ...first, entry_flags: ["supplement"] };
    await mount(<Evidence entry={story} english={false} />);
    expect(node(".r-signals").textContent).toContain("跨期补遗");
    await mount(<Evidence entry={story} english />);
    expect(node(".r-signals").textContent).toContain("Earlier report");
  });

  it("collapses an exactly repeated subject only in the list", async () => {
    const story = { ...first, headline: "《暗黑破坏神V》：《暗黑破坏神V》已进入全面制作阶段" };
    await mount(<Story entry={story} editionId={edition.id} english={false} open={vi.fn()} />);
    expect(node("h3").textContent).toBe("《暗黑破坏神V》已进入全面制作阶段");
    await mount(<Reader entries={[story]} />);
    expect(node("h2").textContent).toBe(story.headline);
    expect(node(".r-sheet-pager")).toBeNull();
  });

  it("keeps an old absence note out of platform lists while preserving its meaning in either language", async () => {
    const story = readingLead(old)!;
    for (const english of [false, true]) {
      await mount(<Reader entries={[story]} english={english} />);
      expect(node(".r-platforms")).toBeNull();
      expect(node(".r-evidence dl").textContent).toContain(
        english ? "Not listed in the original morning edition" : "原始早报未单列"
      );
    }
  });

  it("marks untranslated platform notes without changing official names on the English page", async () => {
    const platforms = ["PC", "Nintendo Switch 2（计划）", "主机"];
    await mount(<Reader entries={[{ ...first, platforms }]} english />);
    const labels = Array.from(document.querySelectorAll<HTMLElement>(".r-platforms li"));
    expect(labels.map((label) => label.textContent)).toEqual(platforms);
    expect(labels.map((label) => label.lang)).toEqual(["", "zh-CN", "zh-CN"]);
  });

  it("displays a provisional name, exact original and status once", async () => {
    const story: BriefEntry = {
      ...first,
      title: {
        ...first.title,
        title_zh_cn: "瞄准大作战（AMPANIC，暂译）",
        title_en: "AMPANIC",
        title_zh_status: "provisional_translation",
      },
    };
    await mount(<Evidence entry={story} english={false} />);
    expect(node(".r-evidence dl").textContent).toContain("瞄准大作战 · AMPANIC · 暂译（非官方）");
  });

  it("keeps archival uncertainty visible even when the report time is verified", async () => {
    const story: BriefEntry = { ...first, time_status: "uncertain", timeNote: "仅确认计划年份。" };
    await mount(<Reader entries={[story]} />);
    expect(node(".r-kicker").textContent).toContain("时间待核");
    expect(node(".r-signals time")).toBeNull();
    await mount(<Reader entries={[{ ...story, time_status: "verified", entry_flags: ["time_uncertain", "region_difference"] }]} />);
    expect(node(".r-kicker").textContent).toContain("事件时间待核");
    expect(node(".r-signals").textContent).toContain("地区有别");
    expect(node(".r-signals time")).not.toBeNull();
  });

  it("retains ISO precision, avoids duplicate names and does not promote a discovery tip to a verified source", async () => {
    const story: BriefEntry = {
      ...first,
      title: { ...first.title, title_en: "Steam", title_zh_cn: "Steam" },
      time_status: "verified",
      beijingTime: "2026-10-10T11:31:19.125+08:00",
      sources: [{ label: "预告", kind: "discovery", url: "https://example.org/tip" }, ...first.sources],
    };
    await mount(<Reader entries={[story]} />);
    const time = node<HTMLTimeElement>(".r-signals time");
    expect(time.dateTime).toBe(story.beijingTime);
    expect(time.textContent).toBe("2026-10-10 11:31:19.125 北京时间");
    expect(node(".r-source").textContent).toBe(first.sources[0].label);
    expect(node(".r-evidence li").textContent).toBe("预告线索");
    expect(node(".r-evidence dl").textContent?.match(/Steam/g)).toHaveLength(1);
    await mount(<Evidence entry={{ ...story, beijingTime: "2026-10-10 11:31" }} english />);
    expect(node<HTMLTimeElement>("time").dateTime).toBe("2026-10-10T11:31+08:00");
  });
});

describe("story reader", () => {
  it("includes editorial qualifications in the dialog, page announcement and native share title", async () => {
    const pageTitle = document.title;
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { share });
    const uncertain: BriefEntry = {
      ...first,
      fact_status: "unconfirmed",
      time_status: "verified",
      entry_flags: ["time_uncertain"],
    };
    await mount(<Reader entries={[second, uncertain]} />);
    await click(".r-sheet-pager button:last-child");
    const title = "未经证实 · 事件时间待核 · " + first.headline;
    expect(document.title).toBe(title + " · 游戏圈动态");
    expect(node("dialog").getAttribute("aria-label")).toBe(title);
    expect(node('[role="status"]').textContent).toContain(title);
    expect(node("h2").textContent).toBe(first.headline);
    await click(".r-story-actions button:last-child");
    expect(share).toHaveBeenCalledWith({ title, url: expect.stringContaining("#" + first.id) });
    await mount(null);
    expect(document.title).toBe(pageTitle);
  });

  it("preserves a keyboard user's focused region across multiple page changes, with a fresh scroll and evidence state", async () => {
    await mount(<Reader />);
    const body = node(".r-sheet-body");
    const announcements = node('[role="status"]');
    body.focus();
    body.scrollTop = 150;
    node<HTMLDetailsElement>("details").open = true;
    expect(await key("ArrowRight")).toBe(true);
    expect(document.activeElement).toBe(body);
    expect(body.scrollTop).toBe(0);
    expect(node<HTMLDetailsElement>("details").open).toBe(false);
    expect(node('[role="status"]')).toBe(announcements);
    expect(announcements.textContent).toContain(second.headline);
    expect(await key("ArrowRight")).toBe(true);
    expect(node("[data-sheet-dismiss]").textContent).toBe("读完");
    await click(".r-sheet-pager button:first-child");
    node(".r-sheet-pager button:first-child").focus();
    await click(".r-sheet-pager button:first-child");
    expect(document.activeElement).toBe(body);
    expect(await key("ArrowRight", { altKey: true })).toBe(false);
    expect(await key("ArrowRight", { isComposing: true })).toBe(false);
    expect(node("h2").textContent).toBe(first.headline);
  });

  it("restores the related link and scroll when a cross-edition story mounts, without replaying it on paging", async () => {
    const frame = vi.fn((_callback: FrameRequestCallback) => 7);
    const cancel = vi.fn();
    vi.stubGlobal("requestAnimationFrame", frame);
    vi.stubGlobal("cancelAnimationFrame", cancel);
    const previous = history.state;
    try {
      history.replaceState({ readerPosition: { storyId: first.id, sheet: 229 } }, "");
      await mount(<Reader />);
      const body = node(".r-sheet-body");
      expect(body.scrollTop).toBe(229);
      const related = node(".r-story-actions .r-topic-link");
      expect(document.activeElement).toBe(related);
      related.blur();
      expect(document.activeElement).toBe(document.body);
      frame.mock.calls[0][0](0);
      expect(document.activeElement).toBe(related);
      await key("ArrowRight");
      expect(cancel).toHaveBeenCalledWith(7);
      expect(body.scrollTop).toBe(0);
      await key("ArrowLeft");
      expect(body.scrollTop).toBe(0);
      expect(document.activeElement).not.toBe(node(".r-story-actions .r-topic-link"));
      for (const readerPosition of [
        { storyId: second.id, sheet: 229 },
        { storyId: first.id, sheet: Infinity },
      ]) {
        await mount(null);
        history.replaceState({ readerPosition }, "");
        await mount(<Reader />);
        expect(node(".r-sheet-body").scrollTop).toBe(0);
        expect(document.activeElement).not.toBe(node(".r-story-actions .r-topic-link"));
      }
      expect(frame).toHaveBeenCalledTimes(1);
    } finally {
      history.replaceState(previous, "");
    }
  });

  it("leaves selected text and manual-copy caret movement to the browser", async () => {
    vi.stubGlobal("navigator", {});
    await mount(<Reader english />);
    node(".r-sheet-body").focus();
    const range = document.createRange();
    range.selectNodeContents(node(".r-summary"));
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    expect(await key("ArrowRight")).toBe(false);
    window.getSelection()!.removeAllRanges();
    await click(".r-story-actions button");
    const input = node<HTMLInputElement>(".r-story-actions input");
    expect(document.activeElement).toBe(input);
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe(input.value.length);
    expect(await key("ArrowLeft")).toBe(false);
    expect(await key("ArrowRight")).toBe(false);
    expect(input.value).toContain("&lang=en#" + first.id);
  });

  it("ignores late clipboard errors after a successful retry, and cleans up pending feedback when paging", async () => {
    vi.useFakeTimers();
    let fail!: (reason: Error) => void;
    const writeText = vi
      .fn()
      .mockReturnValueOnce(
        new Promise((_, reject) => {
          fail = reject;
        })
      )
      .mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await mount(<Reader />);
    await click(".r-story-actions button");
    await click(".r-story-actions button");
    await act(async () => fail(new Error("permission blocked")));
    expect(node(".r-story-actions input")).toBeNull();
    expect(node(".r-story-actions button").textContent).toContain("已复制");
    const timers = vi.getTimerCount();
    await click(".r-sheet-pager button:last-child");
    expect(vi.getTimerCount()).toBeLessThan(timers);
    expect(node(".r-story-actions button").textContent).not.toContain("已复制");
  });

  it("opens the native share target with the article permalink and treats cancellation as a normal exit", async () => {
    const share = vi
      .fn()
      .mockRejectedValueOnce(new DOMException("Cancelled", "AbortError"))
      .mockRejectedValueOnce(new Error("Denied"));
    vi.stubGlobal("navigator", { share });
    await mount(<Reader />);
    await click(".r-story-actions button:last-child");
    expect(share).toHaveBeenCalledWith({
      title: first.headline,
      url: expect.stringContaining("edition=" + edition.id + "#" + first.id),
    });
    expect(node(".r-story-actions input")).toBeNull();
    await click(".r-story-actions button:last-child");
    expect(node(".r-story-actions input")).not.toBeNull();
  });

  it("tries the original photo once if a preview is missing, without losing the caption or alternative", async () => {
    const asset = first.images![0];
    await mount(<Photo asset={asset} thumbnail="small.webp" english={false} />);
    const image = node<HTMLImageElement>("img");
    expect(image.getAttribute("src")).toBe("small.webp");
    await act(async () => {
      image.dispatchEvent(new Event("error"));
    });
    expect(image.src.endsWith(asset.url)).toBe(true);
    expect(image.alt).toBe(asset.alt);
    expect(node("figcaption").textContent).toContain(asset.credit);
    await act(async () => {
      image.dispatchEvent(new Event("error"));
    });
    expect(node(".r-photo-error")).not.toBeNull();
    await mount(<Photo asset={asset} english={false} />);
    expect(node<HTMLImageElement>("img").src.endsWith(asset.url)).toBe(true);
  });

  it("discards both responsive attributes before retrying a failed cover variant", async () => {
    const asset = first.images![0];
    const sources = { srcSet: "small.webp 840w, original.jpg 1280w", sizes: "91vw" };
    await mount(<Photo asset={asset} lead sources={sources} english={false} />);
    const image = node<HTMLImageElement>("img");
    expect(image.srcset).toBe(sources.srcSet);
    expect(image.sizes).toBe(sources.sizes);
    Object.defineProperty(image, "currentSrc", { value: "https://reader.invalid/small.webp" });
    await act(async () => { image.dispatchEvent(new Event("error")); });
    expect(image.hasAttribute("srcset")).toBe(false);
    expect(image.hasAttribute("sizes")).toBe(false);
    expect(image.src.endsWith(asset.url)).toBe(true);
    await act(async () => { image.dispatchEvent(new Event("error")); });
    expect(node(".r-photo-error")).not.toBeNull();
  });

  it("resets both failed and loaded photos when an offline source replaces the same asset", async () => {
    const photo = (src: string) => <Photo asset={first.images![0]} localSource={src} english={false} />;
    await mount(photo("first.jpg"));
    await act(async () => {
      node("img").dispatchEvent(new Event("error"));
    });
    expect(node(".r-photo-error")).not.toBeNull();
    await mount(photo("offline.jpg"));
    expect(node("img").dataset.loaded).toBe("false");
    await act(async () => {
      node("img").dispatchEvent(new Event("load"));
    });
    expect(node("img").dataset.loaded).toBe("true");
    await mount(photo("first.jpg"));
    expect(node("img").dataset.loaded).toBe("false");
  });
});
