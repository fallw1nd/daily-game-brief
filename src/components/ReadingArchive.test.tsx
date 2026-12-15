import { act, useRef, useState, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReadingArchive } from "./ReadingArchive";
import { editionsNewestFirst } from "../lib/edition-order";
import type { BriefEdition, BriefManifest, BriefSearchIndex } from "../types";
import manifest from "../../public/data/manifest.json";
import august from "../../public/data/archive/2026/08/2026-08-31-daily.json";
import september from "../../public/data/archive/2026/09/2026-09-07-daily.json";

const editions = editionsNewestFirst((manifest as BriefManifest).editions);
const index: BriefSearchIndex = {
  schemaVersion: 1, updatedAt: september.generatedAt,
  entries: ([september, august] as BriefEdition[]).flatMap(edition => edition.entries.map(entry => ({
    editionId: edition.id, issueNumber: edition.issueNumber, period: edition.period, date: edition.date, entryId: entry.id,
    titleEn: entry.title.title_en, titleZhCn: entry.title.title_zh_cn, headline: entry.headline, summary: entry.summary,
    platforms: entry.platforms, region: entry.region, factStatus: entry.fact_status,
  }))),
};

let root: Root;
const retry = vi.fn();
type Overrides = Partial<ComponentProps<typeof ReadingArchive>>;
function Reader({ error, data, options }: { error: boolean; data: BriefSearchIndex; options?: Overrides }) {
  const [search, setSearch] = useState(window.location.search);
  const ref = useRef<HTMLElement>(null);
  return <ReadingArchive ref={ref} english={false} editionId={august.id} editions={editions}
    manifestState="ready" searchIndex={error ? undefined : data} searchError={error}
    requestSearch={vi.fn()} retrySearch={retry} search={search} onLocationChange={setSearch} {...options} />;
}
async function render(search: string, error = false, data = index, options?: Overrides) {
  window.history.replaceState({ other: true }, "", `/daily-game-brief/${search}#archive`);
  await act(async () => root.render(<Reader error={error} data={data} options={options} />));
}
const rows = () => document.querySelectorAll<HTMLAnchorElement>(".r-archive-list > a");
const results = () => document.querySelectorAll<HTMLAnchorElement>(".r-search-result");
const button = (text: string) => [...document.querySelectorAll("button")].find(node => node.textContent === text)!;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root")!);
  retry.mockClear();
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("edition and story lookup", () => {
  it("narrows editions by month, keeps both AM and PM links and focuses the first newly revealed row", async () => {
    await render("?cuDays=30&editions=18");
    const select = document.querySelector("select")!;
    const push = vi.spyOn(window.history, "pushState");
    await act(async () => {
      select.value = "2026-08";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(rows()).toHaveLength(6);
    expect(Array.from(rows()).every(row => row.querySelector("time")!.dateTime.startsWith("2026-08-"))).toBe(true);
    expect(rows()[0].getAttribute("href")).toBe("#content");
    expect(rows()[0].textContent).toContain("NO.021");
    expect(rows()[1].href).toContain("edition=2026-08-30-pm");
    expect(rows()[0].getAttribute("aria-current")).toBe("page");
    await act(async () => button("浏览更多期次").click());
    expect(rows()).toHaveLength(18);
    expect(document.activeElement).toBe(rows()[6]);
    expect(window.location.search).toBe("?cuDays=30&month=2026-08&editions=18");
    expect(window.history.state.other).toBe(true);
    expect(push).not.toHaveBeenCalled();
    await act(async () => button("浏览更多期次").click());
    expect(rows()).toHaveLength(editions.filter(item => item.date.startsWith("2026-08")).length);
    expect(document.querySelector('a[href*="edition=2026-08-21-am"]')).not.toBeNull();
    expect(document.querySelector('a[href*="edition=2026-08-21-pm"]')).not.toBeNull();
  });

  it("shows the actual matching platform and keeps the source edition and entry link", async () => {
    await render("?month=2026-08&editions=18&q=sTeAm&results=24");
    expect(results().length).toBeGreaterThan(0);
    expect(Array.from(results()).every(row => row.href.includes("edition=2026-08-"))).toBe(true);
    const match = document.querySelector('a[href$="edition=2026-08-31-daily#2026-08-31-daily-news-2"]')!;
    expect(match.querySelector(":scope > div > small")?.textContent).toBe("平台 · PC（Steam）");
    expect(match.querySelector("mark")?.textContent).toBe("Steam");
    const original = index.entries.find(item => item.entryId === "2026-08-31-daily-news-2")!;
    expect(match.querySelector("h3")?.textContent).toBe(original.headline);
    expect(match.querySelector("p")?.textContent).toBe(original.summary);
    await act(async () => document.querySelector<HTMLButtonElement>('[aria-label="清除搜索"]')!.click());
    expect(document.activeElement).toBe(document.querySelector("input"));
    expect(rows()).toHaveLength(18);
    expect(window.location.search).toBe("?month=2026-08&editions=18");
  });

  it("records keyboard focus even for nonzero link click counts, leaving modified clicks alone", async () => {
    await render("?month=2026-08&editions=18");
    const row = rows()[9];
    row.focus();
    const click = (ctrlKey: boolean) => {
      // Prevent jsdom navigation after React has handled the link.
      document.addEventListener("click", event => event.preventDefault(), { once: true });
      row.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, ctrlKey }));
      row.dispatchEvent(new MouseEvent("click", { detail: 1, bubbles: true, cancelable: true, ctrlKey }));
    };
    click(true);
    expect(window.history.state).toEqual({ other: true });
    click(false);
    expect(window.history.state).toMatchObject({
      other: true, readingSearch: { search: window.location.search, href: row.href, keyboard: true },
    });
    document.addEventListener("click", event => event.preventDefault(), { once: true });
    row.dispatchEvent(new MouseEvent("click", { detail: 1, bubbles: true, cancelable: true }));
    expect(window.history.state.readingSearch.keyboard).toBe(false);
  });

  it("does not offer a second empty search when a literal query misses every month", async () => {
    await render("?q=%5B.*%5D%2B&month=2026-08");
    expect(results()).toHaveLength(0);
    expect(document.querySelector('[role="status"]')?.textContent).toContain("没有匹配");
    const buttons = document.querySelectorAll("button");
    expect(buttons).toHaveLength(1);
    expect(buttons[0].getAttribute("aria-label")).toBe("清除搜索");
    await act(async () => buttons[0].click());
    expect(rows()).toHaveLength(6);
    expect(window.location.search).toBe("?month=2026-08");
  });

  it("can leave an unavailable month and an impossible query in a single explicit action", async () => {
    await render("?q=%5B.*%5D%2B&month=2099-02&cuDays=30");
    expect(document.body.textContent).toContain("此月暂无可读简报");
    expect(document.querySelector("select")?.value).toBe("2099-02");
    await act(async () => button("浏览全部往期").click());
    expect(rows()).toHaveLength(6);
    expect(document.activeElement).toBe(rows()[0]);
    expect(window.location.search).toBe("?cuDays=30");
  });

  it("links only to known matches outside the selected month and keeps the query", async () => {
    const outside = { ...index, entries: [{ ...index.entries[0], headline: "A Steam update" }] };
    await render("?month=2026-08&q=Steam&editions=18&results=24", false, outside, { english: true });
    expect(results()).toHaveLength(0);
    await act(async () => button("See 1 story across all months").click());
    expect(results()).toHaveLength(1);
    expect(document.activeElement).toBe(results()[0]);
    expect(results()[0].href).toContain("lang=en#");
    expect(window.location.search).toBe("?q=Steam&results=12");
  });

  it("keeps restored dates literal and preserves AM/PM even when full text is unavailable", async () => {
    await render("?q=2026-08-29", true);
    expect(document.querySelector('[role="status"]')?.textContent).toBe("2 期");
    expect(rows()[0].href).toContain("edition=2026-08-29-pm");
    expect(rows()[1].href).toContain("edition=2026-08-29-am");
    expect(document.body.textContent).not.toContain("搜索暂时不可用");
    const input = document.querySelector("input")!;
    input.focus();
    await act(async () => { input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    expect(document.activeElement).toBe(rows()[0]);
  });

  it("finds the displayed issue number without discarding an explicit month", async () => {
    await render("?q=NO.018&month=2026-09");
    expect(rows()).toHaveLength(0);
    await act(async () => button("查看全部月份的 1 期").click());
    expect(rows()).toHaveLength(1);
    expect(rows()[0].href).toContain("edition=2026-08-29-pm");
    expect(document.querySelector("input")?.value).toBe("NO.018");
  });

  it("does not write a cross-page bookmark for an in-place story or intercept modified links", async () => {
    const onRead = vi.fn<NonNullable<Overrides["onRead"]>>(event => event.preventDefault());
    await render("?q=Steam", false, index, { onRead });
    const row = results()[0];
    expect(row.getAttribute("aria-haspopup")).toBe("dialog");
    document.addEventListener("click", event => event.preventDefault(), { once: true });
    row.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, metaKey: true }));
    expect(onRead).not.toHaveBeenCalled();
    await act(async () => row.click());
    expect(onRead).toHaveBeenCalledOnce();
    expect(window.history.state).toEqual({ other: true });
  });

  it("keeps month selection usable through a catalogue outage without a duplicate warning", async () => {
    await render("?q=Steam", false, index, { editions: [], manifestState: "error", retryManifest: vi.fn() });
    expect(document.querySelector("select")?.options).toHaveLength(3);
    expect(document.body.textContent).not.toContain("归档目录暂时无法读取");
    expect(results().length).toBeGreaterThan(0);
    await act(async () => document.querySelector<HTMLButtonElement>('[aria-label="清除搜索"]')!.click());
    expect(button("重试归档目录")).toBeDefined();
  });

  it.each([true, false])("uses a single Enter while the index is pending, only with input focus (%s)", async keepFocus => {
    await render("?q=Steam", false, index, { searchIndex: undefined });
    const field = document.querySelector("input")!;
    field.focus();
    await act(async () => { field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    const other = document.querySelector("select")!;
    if (!keepFocus) other.focus();
    await act(async () => root.render(<Reader error={false} data={index} />));
    expect(document.activeElement).toBe(keepFocus ? results()[0] : other);
  });

  it("clears a query on Escape without cancelling composition or changing the selected month", async () => {
    await render("?month=2026-08&q=Steam&results=24");
    const input = document.querySelector("input")!;
    const escape = (isComposing: boolean) => input.dispatchEvent(new KeyboardEvent("keydown", {
      key: "Escape", bubbles: true, cancelable: true, isComposing,
    }));
    await act(async () => { escape(true); });
    expect(input.value).toBe("Steam");
    await act(async () => { escape(false); });
    expect(input.value).toBe("");
    expect(document.activeElement).toBe(input);
    expect(window.location.search).toBe("?month=2026-08");
  });

  it("keeps an unavailable index separate from no matches and preserves the query for retry", async () => {
    await render("?month=2026-09&q=Steam", true);
    expect(document.body.textContent).toContain("搜索暂时不可用");
    expect(document.body.textContent).not.toContain("没有匹配");
    await act(async () => button("重新加载").click());
    expect(retry).toHaveBeenCalledOnce();
    expect(window.location.search).toBe("?month=2026-09&q=Steam");
  });
});

it("matches normalized names without replacing original ligatures, whitespace, diacritics or platform punctuation", async () => {
  const source = index.entries[0];
  const data = { ...index, entries: [
    { ...source, headline: "Ｏﬃce  Cafe\u0301 · Ｏﬃce  Cafe\u0301", summary: "Unchanged", platforms: ["ＰＣ（Ｓｔｅａｍ）"] },
  ] };
  await render("?q=office+caf%C3%A9", false, data);
  const row = results()[0];
  expect(row.querySelector("h3")?.textContent).toBe(data.entries[0].headline);
  expect(Array.from(row.querySelectorAll("mark"), mark => mark.textContent)).toEqual(["Ｏﬃce  Cafe\u0301", "Ｏﬃce  Cafe\u0301"]);
  const field = document.querySelector("input")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "PC(Steam)");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(results()[0].querySelector("small mark")?.textContent).toBe("ＰＣ（Ｓｔｅａｍ）");
  expect(results()[0].querySelector("h3")?.textContent).toBe(data.entries[0].headline);
});

it("does not publish phonetic drafts or advance to a result until Chinese composition is committed", async () => {
  await render("?q=Steam&results=24");
  const field = document.querySelector("input")!;
  field.focus();
  const replace = vi.spyOn(window.history, "replaceState");
  const type = async (value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new InputEvent("input", { bubbles: true, isComposing: true }));
  });
  const enter = async () => act(async () => {
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  });
  await act(async () => { field.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true })); });
  await type("ping");
  expect(field.value).toBe("ping");
  await enter();
  expect(document.activeElement).toBe(field);
  expect(replace).not.toHaveBeenCalled();
  const committed = index.entries[0].headline.slice(0, 4);
  await type(committed);
  await act(async () => { field.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: committed })); });
  expect(replace).toHaveBeenCalledTimes(1);
  expect(new URLSearchParams(window.location.search).get("q")).toBe(committed);
  expect(new URLSearchParams(window.location.search).get("results")).toBe("12");
  await enter();
  expect(document.activeElement).toBe(results()[0]);
});

it("identifies reported rumors and provisional names without downgrading the published evidence grade", async () => {
  const item = { ...index.entries[0], headline: "Story", factStatus: "media_report" as const, section: "rumors" as const, titleStatus: "provisional_translation" as const };
  await render("?q=Story", false, { ...index, entries: [item] });
  expect(results()[0].querySelector(".r-archive-meta")?.textContent).toContain("传闻 · 媒体报道");
  expect(results()[0].querySelectorAll(".r-warning")).toHaveLength(2);
  expect(results()[0].querySelector("h3")?.textContent).toBe("Story");
  expect(results()[0].querySelector("p")?.textContent).toBe(item.summary);
});


it("maps a ligature even when folding and space removal cancel out in the overall text length", async () => {
  const item = { ...index.entries[0], headline: "ﬃ   test", summary: "Original" };
  await render("?q=ffi", false, { ...index, entries: [item] });
  expect(results()[0].querySelector("h3 mark")?.textContent).toBe("ﬃ");
  expect(results()[0].querySelector("h3")?.textContent).toBe(item.headline);
});

it("distinguishes an empty search index from an unsuccessful keyword or month", async () => {
  await render("?q=Steam&month=2026-08", false, { ...index, entries: [] });
  expect(document.querySelector(".r-result-count")?.textContent).toBe("暂无可搜索的新闻。");
  expect(document.body.textContent).not.toContain("没有匹配");
  expect(document.body.textContent).not.toContain("查看全部月份");
  await act(async () => document.querySelector<HTMLButtonElement>('[aria-label="清除搜索"]')!.click());
  expect(rows()).toHaveLength(6);
  expect(window.location.search).toBe("?month=2026-08");
});

it("restores an unavailable archive at its retry control, then the original row without stealing subsequent scroll", async () => {
  const search = "?month=2026-08&editions=18";
  const href = new URL("/daily-game-brief/?view=reading&edition=2026-08-26-pm", location.href).href;
  const saved = { search, href, top: 220, keyboard: true };
  history.replaceState({ readingSearch: saved, other: true }, "", "/daily-game-brief/" + search + "#archive");
  const frame = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(1);
  const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  let resize: (() => void) | undefined;
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: () => void) { resize = callback; }
    observe() {}
    disconnect() { resize = undefined; }
  });
  const unavailable: Overrides = { manifestState: "error", retryManifest: retry, editions: [] };
  try {
    await act(async () => root.render(
      <Reader error={false} data={index} options={unavailable} />
    ));
    const archive = document.getElementById("archive")!;
    archive.scrollIntoView = vi.fn();
    frame.mock.calls.at(-1)![0](0);
    expect(archive.scrollIntoView).toHaveBeenCalled();
    expect(document.activeElement).toBe(button("重试归档目录"));
    expect(history.state.readingSearch).toEqual(saved);
    await act(async () => button("重试归档目录").click());
    await act(async () => root.render(<Reader error={false} data={index} />));
    const row = rows()[9];
    expect(row.href).toBe(href);
    row.getBoundingClientRect = () => new DOMRect(0, 250, 300, 50);
    frame.mock.calls.at(-1)![0](0);
    expect(document.activeElement).toBe(row);
    expect(scroll).toHaveBeenCalledWith({ top: 30, behavior: "instant" });
    expect(history.state).toEqual({ readingSearch: null, other: true });
    row.getBoundingClientRect = () => new DOMRect(0, 350, 300, 50);
    resize?.();
    expect(scroll).toHaveBeenLastCalledWith({ top: 130, behavior: "instant" });
    window.dispatchEvent(new Event("wheel"));
    expect(resize).toBeUndefined();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("lands a missing search bookmark on the input, preserving filters and unrelated state", async () => {
  const search = "?month=2026-08&q=unfindable&results=24";
  const saved = { search, href: "https://localhost/no-longer-present", top: 275, keyboard: true };
  history.replaceState({ readingSearch: saved, other: 8 }, "", "/daily-game-brief/" + search + "#archive");
  const frame = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(1);
  await act(async () => root.render(<Reader error={false} data={index} />));
  const archive = document.getElementById("archive")!;
  archive.scrollIntoView = vi.fn();
  frame.mock.calls.at(-1)![0](0);
  expect(archive.scrollIntoView).toHaveBeenCalled();
  expect(document.activeElement).toBe(document.querySelector("input"));
  expect(location.search).toBe(search);
  expect(history.state).toEqual({ readingSearch: null, other: 8 });
});

it("discards legacy document coordinates and aligns only the requested archive", async () => {
  history.replaceState({ readingSearch: { query: "Steam", y: 9999 }, other: 8 }, "", "/daily-game-brief/?q=Steam#archive");
  const frame = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(1);
  await act(async () => root.render(<Reader error={false} data={index} />));
  const archive = document.getElementById("archive")!;
  archive.scrollIntoView = vi.fn();
  frame.mock.calls.at(-1)![0](0);
  expect(archive.scrollIntoView).toHaveBeenCalled();
  expect(history.state).toEqual({ readingSearch: null, other: 8 });
  expect(document.activeElement).toBe(document.body);
});

it("keeps a focused query stationary during a late layout shift and yields to a scroll gesture", async () => {
  await render("?month=2026-08");
  const frame = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(15);
  const cancel = vi.spyOn(window, "cancelAnimationFrame");
  const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  const field = document.querySelector("input")!;
  field.getBoundingClientRect = () => new DOMRect(0, 196, 300, 44);
  field.focus();
  const type = async (value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new InputEvent("input", { bubbles: true }));
  });
  await type("Steam");
  field.getBoundingClientRect = () => new DOMRect(0, 513, 300, 44);
  frame.mock.calls.at(-1)![0](0);
  expect(scroll).toHaveBeenCalledWith({ top: 317, behavior: "instant" });
  await type("Steamz");
  cancel.mockClear();
  window.dispatchEvent(new Event("wheel"));
  expect(cancel).toHaveBeenCalledWith(15);
});
