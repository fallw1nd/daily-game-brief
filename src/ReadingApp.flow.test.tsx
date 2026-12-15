import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import today from "../public/data/archive/2026/12/2026-12-14-daily.json";
import earlier from "../public/data/archive/2026/12/2026-12-12-daily.json";
import * as reader from "./lib/reader-edition";
import { readingPlan } from "./press/readingPlan";
import type { BriefEdition, BriefManifest, BriefSearchIndex } from "./types";
import ReadingApp from "./ReadingApp";

const issue = today as BriefEdition;
const other = earlier as BriefEdition;
const manifest: BriefManifest = {
  schemaVersion: 1,
  updatedAt: issue.generatedAt,
  latest: issue.id,
  editions: [issue, other].map((edition) => ({ ...edition, path: "archive/2026/12/" + edition.id + ".json" })),
};
const search: BriefSearchIndex = {
  schemaVersion: 1,
  updatedAt: issue.generatedAt,
  entries: other.entries.map((item) => ({
    editionId: other.id,
    issueNumber: other.issueNumber,
    date: other.date,
    period: other.period,
    entryId: item.id,
    titleKey: item.title.title_key,
    titleEn: item.title.title_en,
    headline: item.headline,
    summary: item.summary,
    platforms: item.platforms,
    region: item.region,
    factStatus: item.fact_status,
  })),
};

let root: Root;
const get = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const press = (selector: string) => act(async () => get(selector).click());
const row = ".r-search-result";
const archive = "?q=Myrrha&month=2026-12#archive";
const directory = ".r-header .r-contents";
const close = ".r-sheet-close";

async function mount(path = "", state: unknown = null) {
  history.replaceState(state, "", "/daily-game-brief/" + path);
  await act(async () => root.render(<ReadingApp initialEdition={issue} initialManifest={manifest} initialSearchIndex={search} />));
}

// Mirror one real browser traversal. Let the native event reach React
// before examining both the restored document and its focus target.
async function back(selector?: string) {
  await act(async () => {
    await new Promise<void>((resolve) => {
      window.addEventListener("popstate", () => resolve(), { once: true });
      if (selector) get(selector).click();
      else history.back();
    });
  });
  await paint();
}
async function paint() {
  await act(async () => {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  });
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  vi.spyOn(window, "scrollBy").mockImplementation(() => {});
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
  document.body.innerHTML = "<div></div>";
  root = createRoot(get("div"));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("one directory, one reading order", () => {
  it("returns from a story to its directory row, then to the page that opened the directory", async () => {
    await mount("?edition=" + issue.id + "#upcoming");
    const from = location.href;
    expect(document.querySelector("#edition-directory")).toBeNull();
    await press(directory);
    expect(location.hash).toBe("#edition-directory");
    const contents = location.href;
    const rows = document.querySelectorAll<HTMLAnchorElement>("#edition-directory ol a");
    expect([...rows].map((link) => link.hash.slice(1))).toEqual(readingPlan(issue).stories.map((story) => story.id));
    await press("#edition-directory li:nth-child(2) a");
    expect(document.querySelectorAll("dialog[open]")).toHaveLength(1);
    expect(location.href).toBe(rows[1].href);
    await press(".r-sheet-pager button:last-child");
    expect(location.href).toBe(rows[2].href);
    await back(close);
    expect(location.href).toBe(contents);
    expect(document.activeElement).toBe(get("#edition-directory li:nth-child(2) a"));
    await back(close);
    expect(location.href).toBe(from);
    expect(document.querySelector("dialog")).toBeNull();
  });

  it("jumps directly from the directory to the first real article of a department", async () => {
    await mount();
    await press(directory);
    const first = get(".r-section-nav a") as HTMLAnchorElement;
    await press(".r-section-nav a");
    expect(location.href).toBe(first.href);
    expect(document.activeElement?.id).toBe(first.hash.slice(1));
    expect(document.activeElement?.querySelector(".r-story")).toBeTruthy();
    expect(document.querySelector("dialog")).toBeNull();
    await back();
    expect(location.hash).toBe("");
  });

  it("treats a copied or reloaded directory as standalone and never goes back to an unrelated page", async () => {
    const stale = { readingBackground: { document: performance.timeOrigin - 10, href: location.href } };
    await mount("?q=Myrrha#edition-directory", stale);
    const go = vi.spyOn(history, "back");
    await press(close);
    expect(go).not.toHaveBeenCalled();
    expect(location.hash).toBe("");
    expect(location.search).toBe("?q=Myrrha");
    expect(document.activeElement).toBe(get(directory));
  });

  it("keeps browser gestures native for directory, topics, stories and search results", async () => {
    await mount(archive);
    const original = location.href;
    for (const selector of [directory, ".cu-entry a", ".r-lead-link", row]) {
      for (const modifiers of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
        let handled = true;
        document.addEventListener(
          "click",
          (event) => {
            handled = event.defaultPrevented;
            event.preventDefault();
          },
          { once: true }
        );
        const event = new MouseEvent("click", { bubbles: true, cancelable: true, ...modifiers });
        await act(async () => {
          get(selector).dispatchEvent(event);
        });
        expect(handled).toBe(false);
      }
    }
    expect(location.href).toBe(original);
    expect(document.querySelector("dialog")).toBeNull();
  });
});

describe("reader history", () => {
  it.each([issue.upcoming[0].id, "expired"])("does not pull readers back to a previously visited release %s", async (id) => {
    await mount("#release-" + id);
    await paint();
    const target = id === "expired" ? "upcoming" : "release-" + id;
    expect(document.activeElement?.id).toBe(target);
    const refocus = vi.spyOn(document.getElementById(target)!, "focus");
    await press(directory);
    await back(close);
    const headline = get(".r-lead-link");
    headline.focus();
    await press(".r-lead-link");
    await back(close);
    expect(document.activeElement).toBe(headline);
    expect(location.hash).toBe("#release-" + id);
    expect(refocus).not.toHaveBeenCalled();
  });

  it("takes scroll ownership only for an opening row and releases it on return", async () => {
    const prior = Object.getOwnPropertyDescriptor(history, "scrollRestoration");
    Object.defineProperty(history, "scrollRestoration", { configurable: true, writable: true, value: "auto" });
    const modes: ScrollRestoration[] = [];
    const original = history.pushState.bind(history);
    vi.spyOn(history, "pushState").mockImplementation((...args) => {
      modes.push(history.scrollRestoration);
      original(...args);
    });
    try {
      await mount();
      await press(directory);
      await back(close);
      await press(".r-lead-link");
      expect(history.scrollRestoration).toBe("auto");
      expect(modes).toEqual(["auto", "manual"]);
      history.scrollRestoration = "manual"; // The mode of the entry being revisited.
      await back(close);
      expect(history.scrollRestoration).toBe("auto");
      history.scrollRestoration = "manual";
      await press(".r-lead-link");
      await back(close);
      expect(history.scrollRestoration).toBe("manual");
    } finally {
      if (prior) Object.defineProperty(history, "scrollRestoration", prior);
      else Reflect.deleteProperty(history, "scrollRestoration");
    }
  });

  it("keeps the exact story as the return destination across a trip to the topic footer", async () => {
    await mount(archive);
    await press(".r-lead-link");
    const story = location.href;
    await press("dialog .r-topic-link");
    const before = history.state.readerOrigin;
    expect(before.href).toBe(story);
    const length = history.length;
    await press('.r-footer a[href="#catchup"]');
    expect(document.activeElement?.id).toBe("cu-title");
    expect(history.length).toBe(length);
    expect(history.state.readerOrigin).toEqual(before);
    await back(".cu-back");
    expect(location.href).toBe(story);
    expect(document.activeElement).toBe(get("dialog .r-topic-link"));
    await back();
    expect(location.search + location.hash).toBe(archive);
  });

  it("retries an unavailable search hit in place and keeps the reader's filters and selected row", async () => {
    const read = vi.spyOn(reader, "readEdition").mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(other);
    await mount(archive);
    const hit = get(row) as HTMLAnchorElement;
    const heading = get("#r-edition-title");
    await press(row);
    expect(location.href).toBe(hit.href);
    const dialog = get("dialog");
    expect(get("dialog [role=alert]").textContent).toContain("暂时无法读取");
    expect(document.querySelector("dialog h2")).toBeNull();
    await press("dialog .r-recovery-actions button");
    expect(read).toHaveBeenCalledTimes(2);
    expect(get("dialog")).toBe(dialog);
    expect(document.activeElement).toBe(get(close));
    expect(read.mock.calls[1].slice(0, 2)).toEqual([other.id, false]);
    expect(get("dialog h2").textContent).toBe(other.entries[0].headline);
    expect(document.querySelector("#r-edition-title")).toBe(heading);
    await back(close);
    expect(location.search + location.hash).toBe(archive);
    expect(document.activeElement).toBe(hit);
  });

  it("finishes an animated dismissal even when the original issue arrives in the middle", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("no-preference") }));
    let resolve!: (value: BriefEdition) => void;
    vi.spyOn(reader, "readEdition").mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        })
    );
    const leave = vi.spyOn(history, "back").mockImplementation(() => {});
    await mount(archive);
    await press(row);
    const dialog = get("dialog");
    await press(close);
    expect(dialog.dataset.exit).toBe("true");
    await act(async () => resolve(other));
    expect(get("dialog")).toBe(dialog);
    expect(get("dialog h2").textContent).toBe(other.entries[0].headline);
    const finished = Object.assign(new Event("animationend", { bubbles: true }), { animationName: "press-leave" });
    await act(async () => {
      dialog.dispatchEvent(finished);
    });
    expect(leave).toHaveBeenCalledOnce();
  });

  it("aborts a dismissed article and ignores its late response", async () => {
    let resolve!: (value: BriefEdition) => void;
    const read = vi.spyOn(reader, "readEdition").mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        })
    );
    await mount(archive);
    await press(row);
    expect(get("dialog [role=status]").textContent).toContain("正在读取报道");
    await back(close);
    expect(read.mock.calls[0][2].aborted).toBe(true);
    await press(".r-lead-link");
    await act(async () => resolve(other));
    expect(get("dialog h2").textContent).toBe(readingPlan(issue).lead?.headline);
  });

  it("offers the source issue without a futile retry for a missing story", async () => {
    vi.spyOn(reader, "readEdition").mockResolvedValue({ ...other, entries: [] });
    await mount(archive);
    await press(row);
    expect(get("dialog [role=alert]").textContent).toContain("未收录");
    expect(document.querySelector("dialog .r-recovery-actions button")).toBeNull();
    expect(get("dialog .r-recovery-actions a").getAttribute("href")).toContain("edition=" + other.id);
    await back(close);
    expect(location.search + location.hash).toBe(archive);
  });
});
