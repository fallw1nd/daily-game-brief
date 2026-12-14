import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WeeklyApp from "./WeeklyApp";
import * as catalog from "./catalog";
import { readingHref } from "../lib/reading";
import { weeklyHref } from "../lib/weekly-location";

// Keep the simulation fixtures independent from newly generated regular issues.
vi.mock("./catalog", async importActual => {
  const api = await importActual<typeof import("./catalog")>();
  const pilots = import.meta.glob<catalog.WeeklyIssue>("../../weekly/pilots/*.json", { import: "default" });
  return { ...api, ...api.weeklyCatalog(pilots, true) };
});

let root: Root;
const sample = "2026-12-13";
const element = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const open = async (query: string) => {
  window.history.replaceState(null, "", "/daily-game-brief/?" + query);
  await act(async () => root.render(<WeeklyApp />));
  await vi.waitFor(() => expect(document.querySelector("main h1")).toBeTruthy());
};

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  Object.defineProperty(window, "matchMedia", { configurable: true, value: () => ({ matches: false }) });
  localStorage.clear();
  document.body.innerHTML = "<div id='root'></div>";
  root = createRoot(element("#root"));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("weekly issues", () => {
  it("makes the latest issue shareable without losing the daily edition or language", async () => {
    const latest = catalog.weeklyDates[0];
    const issue = await catalog.readWeekly(latest);
    await open("weekly=latest&edition=2026-12-03-daily&backLang=en");
    expect(new URLSearchParams(location.search).get("weekly")).toBe(latest);
    expect(element(".ww-lead h1").textContent).toBe(issue.highlights[0].title);
    expect(element<HTMLSelectElement>("select").value).toBe(latest);
    expect(element(".r-header nav a").textContent).toBe("英文日报");
    expect(element(".r-header nav a").getAttribute("href")).toBe(readingHref("2026-12-03-daily", undefined, true));
    expect(element('[aria-label="上一期周刊"]').getAttribute("href")).toBe(weeklyHref(catalog.weeklyDates[1], "2026-12-03-daily", true));
    expect(document.querySelector('[aria-label="下一期周刊"]')).toBeNull();
    expect(document.documentElement.lang).toBe("zh-CN");
  });

  it("renders distinguishable pilot data, traced sources, official plans and conditional forecasts", async () => {
    const issue = await catalog.readWeekly(sample);
    await open("weekly=" + sample);
    expect(element(".ww-title span").textContent).toBe("模拟试刊");
    expect(document.title).toContain("2026.12.07");
    expect(element(".ww-lead img").getAttribute("alt")).toBe(issue.image?.alt);
    expect(document.querySelectorAll(".ww-date")).toHaveLength(issue.schedule.length);
    expect(document.querySelectorAll(".ww-day")).toHaveLength(new Set(issue.schedule.map(s => s.date)).size);
    expect(element(".ww-day time").textContent).toBe("12.15周二");
    expect(document.querySelectorAll(".ww-prediction")).toHaveLength(2);
    expect(element("#forecasts time").getAttribute("datetime")).toBe("2026-12-20");
    const details = element<HTMLDetailsElement>("#p1 details");
    expect(details.open).toBe(false);
    await act(async () => details.querySelector("summary")!.click());
    expect(details.open).toBe(true);
    expect(details.textContent).toContain(issue.forecasts[0].change);
    expect(details.textContent).toContain(issue.forecasts[0].check);
    const ref = issue.forecasts[0].refs[0];
    expect(element("#p1 .ww-origin").getAttribute("href")).toBe(readingHref(issue.sources[ref].editionId, ref));
    const link = element<HTMLAnchorElement>("#p1 .ww-external a");
    expect(link.href).toMatch(/^https:\/\//);
    expect(link.rel).toBe("noreferrer");
    expect(element(".ww-reviews").textContent).toContain("尚无法判断");
    expect(element(".ww-reviews").textContent).toContain("证伪");
    expect(element("#review-p2").textContent).toContain("证伪");
    expect(element(".ww-original-claim").getAttribute("href")).toBe(weeklyHref("2026-12-06") + "#p1");
    for (const jump of document.querySelectorAll<HTMLAnchorElement>(".ww-jump a")) {
      expect(element(jump.hash).tabIndex).toBe(-1);
    }
  });

  it("moves focus to a prior prediction when following a review link", async () => {
    const scroll = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { value: scroll, configurable: true });
    try {
      await catalog.readWeekly("2026-12-06");
      await open("weekly=2026-12-06#p2");
      await vi.waitFor(() => expect(document.activeElement?.id).toBe("p2"));
      expect(element<HTMLDetailsElement>("#p2 details").open).toBe(true);
      expect(element("#p2 .ww-follow").getAttribute("href")).toBe(weeklyHref(sample) + "#review-p2");
      expect(scroll).toHaveBeenCalledWith({ block: "start" });
      expect(element(".ww-verdict[data-verdict='验证']").textContent).toBe("验证");
      expect(document.querySelectorAll(".ww-period a")).toHaveLength(2);
    } finally { Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView"); }
  });

  it("omits empty sections, promotional copy and nonexistent forecasts in extract mode", async () => {
    const issue = await catalog.readWeekly(sample);
    vi.spyOn(catalog, "readWeekly").mockResolvedValueOnce({
      ...issue, mode: "extract", image: undefined, highlights: issue.highlights.slice(0, 1),
      schedule: [], reviews: [], forecasts: [],
    });
    await open("weekly=" + sample);
    expect(element(".ww-title span").textContent).toBe("日报摘编");
    expect(document.querySelector(".ww-jump, .ww-grid section, .ww-outlook, .r-photo")).toBeNull();
    expect(element("main").textContent).not.toMatch(/下周预测|尚无法判断|AI 编辑|让我们|总而言之/);
  });

  it("consolidates an exact photo credit and keeps a distinct image from the same publisher linked separately", async () => {
    const issue = structuredClone(await catalog.readWeekly(sample));
    const [lead, other] = issue.highlights;
    const same = issue.sources[lead.refs[0]].links[0];
    const different = issue.sources[other.refs[0]].links[0];
    issue.image = { ...issue.image!, sourceUrl: same.url, credit: "供图机构" };
    other.image = { ...issue.image, sourceUrl: different.url + "#photo", credit: different.label };
    vi.spyOn(catalog, "readWeekly").mockResolvedValueOnce(issue);
    await open("weekly=" + sample);
    expect(element(".ww-lead summary").textContent).toContain("报道与图源");
    expect(document.querySelectorAll('.ww-lead a[href="' + same.url + '"]')).toHaveLength(1);
    expect(element(".ww-lead .ww-external a").textContent).toBe(same.label + " · 图源 供图机构");
    expect(element(".ww-news .r-photo a").getAttribute("href")).toBe(other.image.sourceUrl);
    expect(element(".ww-news .ww-external a").getAttribute("href")).toBe(different.url);
  });

  it("restores the exact opened original and other disclosures on Back, without extra history or modified-click effects", async () => {
    const issue = structuredClone(await catalog.readWeekly(sample));
    const id = issue.highlights[0].refs[0];
    issue.forecasts[1].refs = [id];
    vi.spyOn(catalog, "readWeekly").mockResolvedValue(issue);
    await open("weekly=" + sample + "&q=Steam&month=2026-11");
    history.replaceState({ other: 2 }, "", "#forecasts");
    const length = history.length;
    element<HTMLDetailsElement>(".ww-lead details").open = true;
    element<HTMLDetailsElement>("#p2 details").open = true;
    const trigger = element("#p2 .ww-origin");
    expect(trigger.getAttribute("href")).toContain("&q=Steam&month=2026-11#" + id);
    const activate = (ctrlKey: boolean) => {
      document.addEventListener("click", e => e.preventDefault(), { once: true });
      trigger.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey }));
    };
    activate(true);
    expect(history.state).toEqual({ other: 2 });
    activate(false);
    expect(history.state.weeklyReturn).toMatchObject({ ref: id, end: sample });
    expect(history.length).toBe(length);
    await act(async () => root.render(null));
    await act(async () => root.render(<WeeklyApp />));
    await vi.waitFor(() => expect(element("#p2 .ww-origin")).not.toBeNull());
    expect(document.activeElement).toBe(element("#p2 .ww-origin"));
    expect(element<HTMLDetailsElement>("#p2 details").open).toBe(true);
    expect(element<HTMLDetailsElement>(".ww-lead details").open).toBe(true);
    expect(element<HTMLDetailsElement>("#p1 details").open).toBe(false);
    expect(history.state).toEqual({ other: 2 });
    expect(location.hash).toBe("#forecasts");
  });

  it("isolates real issues from simulations and refuses unsafe links or images", async () => {
    const pilot = await catalog.readWeekly(sample);
    expect(catalog.weeklyCatalog({ "../pilots/2026-12-13.json": async () => pilot }).weeklyDates).toEqual([]);
    const mislabeled = { ...structuredClone(pilot), mode: "ai" as const };
    await expect(catalog.weeklyCatalog({ "../editions/2026-12-13.json": async () => mislabeled })
      .readWeekly(sample)).rejects.toThrow("Invalid review");
    const regular = structuredClone((await import("../../weekly/editions/2026-12-13.json")).default) as catalog.WeeklyIssue;
    const release = catalog.weeklyCatalog({
      "../pilots/2026-12-06.json": async () => pilot,
      "../editions/2026-12-13.json": async () => regular,
    });
    expect(release.weeklyDates).toEqual([sample]);
    await expect(release.readWeekly(sample)).resolves.toMatchObject({ mode: "editorial" });
    await expect(release.readWeekly("2026-12-06")).rejects.toThrow("Unknown issue");
    regular.image!.sourceUrl = "javascript:alert(0)";
    await expect(release.readWeekly(sample)).rejects.toThrow("Invalid image");
    regular.image = undefined;
    regular.sources[regular.highlights[0].refs[0]].links[0].url = "https://user:pass@example.org/";
    await expect(release.readWeekly(sample)).rejects.toThrow("Invalid citation");
  });

  it("rejects corrupt dates, unsafe thumbnails and objects where the reader expects prose", async () => {
    const issue = structuredClone(await catalog.readWeekly(sample));
    const testCatalog = catalog.weeklyCatalog({
      "../pilots/2026-12-13.json": async () => issue,
      "../pilots/2026-02-30.json": async () => issue,
    }, true);
    expect(testCatalog.weeklyDates).toEqual([sample]);
    issue.highlights[1].image = { ...issue.image!, url: "media/briefs/../../other.png" };
    await expect(testCatalog.readWeekly(sample)).rejects.toThrow("Invalid image");
    delete issue.highlights[1].image;
    issue.schedule[0].date = issue.end;
    await expect(testCatalog.readWeekly(sample)).rejects.toThrow("Invalid schedule");
    issue.schedule[0].date = issue.until;
    Object.assign(issue.forecasts[0], { why: { x: "bad copy" } });
    await expect(testCatalog.readWeekly(sample)).rejects.toThrow("Invalid forecast");
  });

  it("provides a way back for missing and invalid weeks without fetching a user-controlled URL", async () => {
    const load = vi.spyOn(catalog, "readWeekly");
    const network = vi.fn();
    vi.stubGlobal("fetch", network);
    await open("weekly=..%2F..%2Funknown");
    expect(element("h1").textContent).toBe("这期周刊尚未收录");
    expect(element("main a").getAttribute("href")).toBe(weeklyHref(catalog.weeklyDates[0]));
    expect(load).not.toHaveBeenCalled();
    expect(network).not.toHaveBeenCalled();
    await expect(catalog.readWeekly("__proto__")).rejects.toThrow("Unknown issue");
  });

  it("keeps the chosen week on read failure and retries explicitly", async () => {
    const issue = await catalog.readWeekly(sample);
    const load = vi.spyOn(catalog, "readWeekly").mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce(issue);
    await open("weekly=" + sample);
    expect(element('[role="alert"] h1').textContent).toContain("暂时无法读取");
    await act(async () => element("main button").click());
    expect(load).toHaveBeenNthCalledWith(2, sample);
    expect(element("main h1").textContent).toBe(issue.highlights[0].title);
  });

  it("follows same-document prediction fragments and closes the current reference with Escape", async () => {
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { value: vi.fn(), configurable: true });
    try {
      await open("weekly="+sample);
      history.replaceState(null,"","#%70%32");
      await act(async () => {window.dispatchEvent(new HashChangeEvent("hashchange"));});
      expect(document.activeElement?.id).toBe("p2");
      const details = element<HTMLDetailsElement>("#p2 details");
      expect(details.open).toBe(true);
      const source = details.querySelector("a")!;
      source.focus();
      await act(async () => {source.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));});
      await act(async () => { await new Promise(requestAnimationFrame); });
      expect(details.open).toBe(false);
      expect(document.activeElement).toBe(details.querySelector("summary"));
    } finally { Reflect.deleteProperty(HTMLElement.prototype,"scrollIntoView"); }
  });

  it("preserves uncertainty and fact grades in legacy source lists", async () => {
    const issue = structuredClone(await catalog.readWeekly(sample));
    const [lead, next] = issue.highlights;
    Object.assign(issue.sources[lead.refs[0]], { grade: "unconfirmed", rumor: true, time: "uncertain" });
    Object.assign(issue.sources[next.refs[0]], { grade: "multi_source_verified", rumor: false, time: "verified" });
    vi.spyOn(catalog, "readWeekly").mockResolvedValueOnce(issue);
    await open("weekly=" + sample);
    expect([...element(".ww-lead .ww-meta").querySelectorAll(".r-warning")].map(row => row.textContent))
      .toEqual(["未经证实", "时间待核"]);
    expect(element(".ww-news .ww-meta").textContent).toContain("多源核实");
  });

  it("keeps archive filters on week switches without leaking unrelated parameters", async () => {
    await open("weekly=latest&edition=old&backLang=en&q=Steam&month=2026-11&results=24&unknown=hidden");
    const daily = element<HTMLAnchorElement>(".r-header nav a");
    const earlier = element<HTMLAnchorElement>('[aria-label="上一期周刊"]');
    for (const href of [daily.href,earlier.href]) {
      expect(href).toContain("q=Steam&month=2026-11&results=24");
      expect(href).not.toContain("unknown");
    }
    expect(element(".r-skip").getAttribute("href")).toBe("#lead");
  });
});
