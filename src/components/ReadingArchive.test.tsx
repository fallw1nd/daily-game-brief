import { act, useRef, useState } from "react";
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
function Reader({ error, data }: { error: boolean; data: BriefSearchIndex }) {
  const [search, setSearch] = useState(window.location.search);
  const ref = useRef<HTMLElement>(null);
  return <ReadingArchive ref={ref} english={false} editionId={august.id} editions={editions}
    manifestState="ready" searchIndex={error ? undefined : data} searchError={error}
    requestSearch={vi.fn()} retrySearch={retry} search={search} onLocationChange={setSearch} />;
}
async function render(search: string, error = false, data = index) {
  window.history.replaceState({ other: true }, "", `/daily-game-brief/${search}#archive`);
  await act(async () => root.render(<Reader error={error} data={data} />));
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
    expect(Array.from(rows()).every(row => row.href.includes("edition=2026-08-"))).toBe(true);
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

  it("treats punctuation literally and offers recovery from an empty month without broadening the filter", async () => {
    await render("?q=%5B.*%5D%2B&month=2099-02");
    expect(results()).toHaveLength(0);
    expect(document.querySelector('[role="status"]')?.textContent).toContain("没有匹配");
    await act(async () => button("清空关键词，浏览往期").click());
    expect(rows()).toHaveLength(0);
    expect(document.body.textContent).toContain("此月暂无可读简报");
    await act(async () => button("查看全部月份").click());
    expect(rows()).toHaveLength(6);
    expect(window.location.search).toBe("");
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
  expect(document.querySelector(".r-result-count")?.textContent).toBe("索引中暂无可用记录。");
  expect(document.body.textContent).not.toContain("没有匹配");
  expect(document.body.textContent).not.toContain("查看全部月份");
  await act(async () => button("清空关键词，浏览往期").click());
  expect(rows()).toHaveLength(6);
  expect(window.location.search).toBe("?month=2026-08");
});
