import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createOutlookReader, type Outlook, type OutlookReader, type OutlookReview } from "../outlook";
import { weeklyCatalog, type WeeklyIssue } from "../weekly/catalog";
import { OutlookSection } from "./OutlookSection";

const files = import.meta.glob<WeeklyIssue>("../../weekly/editions/*.json", { import: "default" });
const { readWeekly } = weeklyCatalog(files);
const dates = ["2026-12-13", "2026-12-06", "2026-11-29"];
const archive = () => createOutlookReader({ weeklyDates: dates, readWeekly }, () => Date.parse("2026-12-14T06:00Z"));
let root: Root;
const node = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const click = async (selector: string) => {
  await act(async () => node(selector).click());
};

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  history.replaceState(null, "", "/daily-game-brief/?edition=old#outlook");
  document.body.innerHTML = '<main id="root"></main>';
  root = createRoot(node("main"));
  await Promise.all(dates.map(readWeekly));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

async function mount(reader: OutlookReader) {
  await act(async () => root.render(<OutlookSection english={false} reader={reader} />));
}

describe("outlook inside the daily edition", () => {
  it("separates an empty catalogue from an unavailable permalink and keeps the current edition", async () => {
    await mount(createOutlookReader({ weeklyDates: [], readWeekly }));
    expect(node("#outlook").dataset.state).toBe("empty");
    expect(node(".o-select")).toBeNull();
    history.replaceState(null, "", "#outlook-2000-01-02");
    await act(async () => {
      window.dispatchEvent(new Event("hashchange"));
    });
    await mount(archive());
    expect(node("#outlook").dataset.state).toBe("missing");
    expect(node(".o-issue")).toBeNull();
    await click(".o-empty button");
    expect(location.hash).toBe("#outlook");
    expect(location.search).toBe("?edition=old");
    expect(node(".o-copy h3").textContent).toContain("流放之路");
  });

  it("shows a real loading and retry state, and retries the review without losing the lead", async () => {
    const reader = archive();
    let reject!: () => void;
    const load = vi.spyOn(reader, "loadOutlook").mockImplementationOnce(
      () =>
        new Promise((_, fail) => {
          reject = fail;
        })
    );
    vi.spyOn(reader, "loadReview").mockRejectedValueOnce(new Error("unavailable"));
    await mount(reader);
    expect(node("#outlook").dataset.state).toBe("loading");
    expect(node(".o-issue")).toBeNull();
    await act(async () => reject());
    await click("#outlook [role=alert] button");
    const lead = node(".o-copy h3");
    expect(lead.textContent).toContain("流放之路");
    expect(node(".o-call h4").textContent).toContain("预测");
    await click('[aria-controls="o-review"]');
    expect(node("#o-review [role=alert]").textContent).toContain("回看");
    await click("#o-review [role=alert] button");
    expect(document.querySelectorAll('[data-outcome="pending"]')).toHaveLength(2);
    expect(node(".o-copy h3")).toBe(lead);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("keeps the December 8 update out of the December 6 lead and excludes the repeated November report", async () => {
    await mount(archive());
    await click('[aria-label="上一周"]');
    expect(location.hash).toBe("#outlook-2026-12-06");
    expect(node(".o-copy h3").textContent).toContain("Steam");
    expect(node(".o-lead").textContent).not.toContain("招聘");
    expect(node(".o-call")).toBeNull();
    await click('[aria-controls="o-sources"]');
    expect(node("#o-sources").hidden).toBe(false);
    await click('[aria-controls="o-review"]');
    expect(node("#o-sources").hidden).toBe(true);
    expect(node("#o-review").textContent).toContain("招聘");
    expect(node("#o-review [data-outcome]")).toBeNull();
    expect(node("#o-review time").getAttribute("datetime")).toBe("2026-12-08");
    await click('[aria-label="上一周"]');
    expect(node(".o-copy h3").textContent).toContain("Silksong");
    expect(node("#o-review").hidden).toBe(true);
    await click('[aria-controls="o-review"]');
    expect(node("#o-review article")).toBeNull();
  });

  it("renders a question once when a week has no forecast, and opens confirmed dates as evidence", async () => {
    const reader = archive();
    const data = await reader.loadOutlook();
    const ref = data.lead.refs[0];
    const question = "后续安排何时公布？";
    const story: Outlook = {
      ...data,
      lead: { ...data.lead, unknown: question },
      prediction: null,
      watch: question,
      schedule: [{ ref, title: "发布日期", date: "2026-12-12" }],
    };
    vi.spyOn(reader, "loadOutlook").mockResolvedValue(story);
    await mount(reader);
    expect(node(".o-lead").textContent?.split(question)).toHaveLength(2);
    expect(node(".o-call h4").textContent).toBe("待跟进");
    expect(node(".o-schedule h4").textContent).toBe("已公布日程");
    const before = location.href;
    await click(".o-schedule button");
    expect(location.href).toBe(before);
    expect(node("dialog .o-original").getAttribute("href")).toBe(story.sources[ref].href);
    expect(node(".o-source-links a").getAttribute("href")).toBe(story.sources[ref].links[0].url);
    expect(node("dialog").getAttribute("aria-label")).toBe(story.sources[ref].headline);
    await act(async () => {
      history.replaceState(null, "", before);
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(node("dialog")).toBeNull();
    expect(node(".o-lead")).not.toBeNull();
  });

  it("distinguishes completed reviews, outstanding checks and open observation periods", async () => {
    const reader = archive();
    const review = await reader.loadReview();
    const sample = review.results[0];
    const verdicts = ["验证", "证伪", "尚无法判断"] as const;
    const results: OutlookReview["results"] = verdicts.map((verdict) => ({
      ...sample,
      key: verdict,
      status: "reviewed",
      check: { ...sample.forecast, previousEnd: sample.end, verdict, reason: "核对记录" },
    }));
    results.push({ ...sample, key: "awaiting", status: "awaiting" }, sample);
    vi.spyOn(reader, "loadReview").mockResolvedValue({ ...review, results });
    await mount(reader);
    await click('[aria-controls="o-review"]');
    expect([...document.querySelectorAll("[data-outcome]")].map((el) => el.textContent)).toEqual([
      ...verdicts,
      "待核查",
      "观察期内",
    ]);
  });
});
