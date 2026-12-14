import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { weeklyCatalog, type WeeklyIssue } from "../weekly/catalog";
import { createOutlookReader, useOutlook, type Outlook, type OutlookOptions } from "./index";

const oldWeek = "2026-12-06";
const thisWeek = "2026-12-13";
const files = import.meta.glob<WeeklyIssue>("../../weekly/editions/*.json", { import: "default" });
const { readWeekly } = weeklyCatalog(files);
const makeReader = () => createOutlookReader({ weeklyDates: [oldWeek, thisWeek], readWeekly });
let result: ReturnType<typeof useOutlook>;
let root: Root;
function Probe(options: OutlookOptions) {
  result = useOutlook(options);
  return null;
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  window.history.replaceState({ x: 5 }, "", "/daily-game-brief/?q=team&edition=old#content");
  root = createRoot(document.createElement("div"));
  await Promise.all([oldWeek, thisWeek].map(readWeekly));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
  vi.restoreAllMocks();
});
const mount = (options: OutlookOptions) => act(async () => root.render(createElement(Probe, options)));
const flush = async () => { await act(async () => { await new Promise(r => setTimeout(r, 2)); }); };
const ready = async () => {
  for (let i = 0; result.status === "loading" && i < 100; i++) await flush();
  expect(result.status).toBe("ready");
};

describe("outlook controller without a presentation layer", () => {
  it("does not start for offscreen content and handles a direct link, history and unrelated fragments", async () => {
    const reader = makeReader();
    const load = vi.spyOn(reader, "loadOutlook");
    const review = vi.spyOn(reader, "loadReview");
    await mount({ enabled: false, reader });
    expect(result.status).toBe("idle");
    expect(load).not.toHaveBeenCalled();
    await act(async () => { expect(result.select(oldWeek)).toBe(true); });
    await ready();
    expect(location.hash).toBe("#outlook-" + oldWeek);
    expect(location.search).toBe("?q=team&edition=old");
    expect(history.state).toEqual({ x: 5 });
    expect(result.story?.end).toBe(oldWeek);
    expect(review).not.toHaveBeenCalled();
    await act(async () => { result.select(); });
    await ready();
    expect(result.story?.end).toBe(thisWeek);
    await act(async () => {
      const done = new Promise(resolve => window.addEventListener("popstate", resolve, { once: true }));
      history.back();
      await done;
    });
    await ready();
    expect(result.story?.end).toBe(oldWeek);
    await act(async () => {
      history.replaceState({}, "", "#upcoming");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(result.status).toBe("idle");
  });

  it("keeps evidence, review and source state separate and closes the innermost layer first", async () => {
    const reader = makeReader();
    const review = vi.spyOn(reader, "loadReview");
    await mount({ reader });
    await ready();
    await act(async () => { result.toggle("sources"); });
    const ref = result.story!.lead.refs[0];
    expect(result.openSource("__proto__")).toBe(false);
    expect(result.openSource("unlisted")).toBe(false);
    await act(async () => { expect(result.openSource(ref)).toBe(true); });
    expect(result.source?.ref).toBe(ref);
    await act(async () => result.close());
    expect(result.source).toBeNull();
    expect(result.panel).toBe("sources");
    expect(review).not.toHaveBeenCalled();
    await act(async () => { result.toggle("review"); });
    for (let i = 0; result.review.status === "loading" && i < 100; i++) await flush();
    expect(result.panel).toBe("review");
    expect(result.review.data?.followups).toHaveLength(1);
    const id = result.review.data!.followups[0].update.refs[0];
    await act(async () => { result.openSource(id); });
    expect(result.source?.day).toBe("2026-12-08");
    await act(async () => { result.select(oldWeek); });
    await ready();
    expect(result.panel).toBeNull();
    expect(result.source).toBeNull();
    expect(result.review.status).toBe("idle");
    expect(result.openSource(id)).toBe(false);
  });

  it("ignores an out-of-order response and keeps the selected URL", async () => {
    const reader = makeReader();
    const first = await reader.loadOutlook(thisWeek);
    let complete!: (value: Outlook) => void;
    vi.spyOn(reader, "loadOutlook").mockImplementationOnce(() => new Promise(ok => { complete = ok; }));
    await mount({ reader });
    expect(result.status).toBe("loading");
    await act(async () => { result.select(oldWeek); });
    await ready();
    await act(async () => { complete(first); });
    expect(result.story?.end).toBe(oldWeek);
    expect(location.hash).toBe("#outlook-" + oldWeek);
  });

  it("retries only the failed operation, without clearing the current story on review failure", async () => {
    const reader = makeReader();
    const load = vi.spyOn(reader, "loadOutlook").mockRejectedValueOnce(new Error("offline"));
    vi.spyOn(reader, "loadReview").mockRejectedValueOnce(new Error("later data unavailable"));
    await mount({ reader });
    expect(result.status).toBe("error");
    await act(async () => result.retry());
    await ready();
    const before = result.story;
    await act(async () => { result.toggle("review"); });
    expect(result.review.status).toBe("error");
    expect(result.story).toBe(before);
    await act(async () => result.review.retry());
    for (let i = 0; result.review.status === "loading" && i < 100; i++) await flush();
    expect(result.review.status).toBe("ready");
    expect(load).toHaveBeenCalledTimes(2);
    expect(result.story).toBe(before);
  });

  it("distinguishes empty data from a missing date and refuses invalid selections", async () => {
    history.replaceState({}, "", "#outlook-1999-01-03");
    const empty = createOutlookReader({ weeklyDates: [], readWeekly });
    await mount({ reader: empty });
    expect(result.status).toBe("empty");
    expect(result.select()).toBe(false);
    await mount({ reader: makeReader() });
    expect(result.status).toBe("missing");
    expect(result.select("../pilots")).toBe(false);
    await act(async () => { result.select(); });
    await ready();
    expect(location.hash).toBe("#outlook");
  });

  it("expires a visible observation at 10:10 in Shanghai without refetching or dismissing its citation", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-20T02:09:59.000Z"));
    const reader = createOutlookReader({weeklyDates: [oldWeek,thisWeek],readWeekly}, () => Date.now());
    const load = vi.spyOn(reader,"loadReview");
    await mount({reader});
    await act(async () => result.toggle("review"));
    expect(result.review.data?.results.map(row => row.status)).toEqual(["pending","pending"]);
    const ref = result.review.data!.results[0].forecast.refs[0];
    await act(async () => {result.openSource(ref);});
    await act(async () => {await vi.advanceTimersByTimeAsync(1000);});
    expect(result.review.data?.results.map(row => row.status)).toEqual(["awaiting","awaiting"]);
    expect(result.review.data?.results.every(row => row.check === null)).toBe(true);
    expect(result.source?.ref).toBe(ref);
    expect(load).toHaveBeenCalledOnce();
  });

  it("removes only the previous week’s citation when navigating", async () => {
    await mount({reader:makeReader()});
    await ready();
    history.replaceState({outlookCitation:{end:thisWeek},x:5}, "");
    await act(async () => {result.select(oldWeek);});
    await ready();
    expect(history.state).toEqual({x:5});
  });
});
