import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createOutlookReader, type Outlook, type OutlookReader, type OutlookReview } from "../outlook";
import { weeklyCatalog, type WeeklyIssue } from "../weekly/catalog";
import { OutlookSection } from "./OutlookSection";
import { useReaderPage } from "./useReaderPage";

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
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

async function mount(reader: OutlookReader, english = false) {
  await act(async () => root.render(<OutlookSection english={english} reader={reader} />));
}

function Linked({ reader }: { reader: OutlookReader }) {
  const { openStory } = useReaderPage();
  return <OutlookSection english={false} reader={reader} onOpenStory={openStory} />;
}

describe("outlook inside the daily edition", () => {
  it("announces only explicit valid week pins, keeping the selected week when another section is visited", async () => {
    const onWeekChange = vi.fn();
    const reader = archive();
    const move = async (hash: string) =>
      act(async () => {
        history.replaceState(null, "", hash);
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      });
    await act(async () => root.render(<OutlookSection english={false} reader={reader} onWeekChange={onWeekChange} />));
    expect(onWeekChange.mock.calls).toEqual([[undefined]]);
    await click('[aria-label="上一周"]');
    await move("#archive");
    expect(onWeekChange.mock.calls).toEqual([[undefined], [dates[1]]]);
    await click('[aria-label="下一周"]');
    expect(location.hash).toBe("#outlook-" + dates[0]);
    expect(onWeekChange).toHaveBeenLastCalledWith(dates[0]);
    await move("#outlook");
    expect(onWeekChange).toHaveBeenLastCalledWith(undefined);
    const select = document.querySelector("select")!;
    await act(async () => {
      select.value = dates[1];
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(onWeekChange).toHaveBeenLastCalledWith(dates[1]);
    await move("#outlook-2000-02-10");
    expect(onWeekChange).toHaveBeenLastCalledWith(undefined);
  });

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
    expect(node("#o-review summary").textContent).toBe("后续来源");
    expect(document.querySelectorAll("#o-review .o-citations")).toHaveLength(1);
    expect(node("#o-review .o-citations time").getAttribute("datetime")).toBe("2026-12-08");
    await click('[aria-label="上一周"]');
    expect(node(".o-copy h3").textContent).toContain("Silksong");
    expect(node("#o-review").hidden).toBe(true);
    node("#o-review-toggle").focus();
    await click('[aria-controls="o-review"]');
    expect(node("#o-review article")).toBeNull();
    expect(node("#o-review").hidden).toBe(true);
    expect(node('.o-tools [role="status"]').textContent).toBe("暂无回看");
    expect(node('button[aria-controls="o-review"]')).toBeNull();
    expect(document.activeElement).toBe(node("#o-sources-toggle"));
  });

  it("keeps an already visible forecast's status, deadline and original without duplicating the claim or evidence", async () => {
    const reader = archive();
    const story = await reader.loadOutlook();
    const main = story.prediction!;
    await mount(reader);
    await click("#o-review-toggle");
    const article = node('#o-review a[href$="#' + main.id + '"]').closest("article")!;
    expect(article.querySelector("strong")?.textContent).toBe("观察期内");
    expect(article.querySelector("time:last-of-type[datetime*=T]")?.getAttribute("datetime")).toBe("2026-12-20T10:10:00+08:00");
    expect(article.querySelector("details")).toBeNull();
    expect(node(".o-issue").textContent?.split(main.claim)).toHaveLength(2);
    await click("#o-sources-toggle");
    expect(node("#o-sources").textContent).toContain(main.change);
    for (const id of main.refs) expect(node('#o-sources [data-citation="' + id + '"]')).not.toBeNull();
  });

  it("restores old duplicate review bookmarks in the surviving sources list, with credit and filters", async () => {
    const reader = archive();
    const story = await reader.loadOutlook();
    const id = story.lead.refs[0];
    // The published reader adds images to secondary highlights at build time.
    const image = { ...(await readWeekly(story.end)).image!, sourceUrl: story.sources[id].links[0].url, credit: "图像署名" };
    vi.spyOn(reader, "loadOutlook").mockResolvedValue({ ...story, lead: { ...story.lead, image } });
    history.replaceState(
      { outlookCitation: { id, end: story.end, panel: "review", index: 2 } },
      "",
      "?edition=old&q=Steam&month=2026-11#outlook-" + story.end
    );
    await mount(reader);
    expect(node("#o-sources").hidden).toBe(false);
    expect(node("#o-review").hidden).toBe(true);
    expect(node("#o-sources .o-citations button").textContent).toContain("图源");
    expect(node(".o-credit a:not(.o-weekly-link)")).toBeNull();
    expect(node("dialog").getAttribute("aria-label")).toBe(story.sources[id].headline);
    expect(node("dialog .o-source-links a").textContent).toContain("图源 图像署名");
    expect(node("dialog .o-source-links a").getAttribute("href")).toBe(image.sourceUrl);
    const link = node("dialog .o-original");
    expect(link.getAttribute("href")).toContain("&q=Steam&month=2026-11#" + id);
    expect(link.getAttribute("target")).toBeNull();
    expect(link.hasAttribute("aria-haspopup")).toBe(false);
  });

  it("opens the original report in one step without intercepting modified clicks, then restores the citation", async () => {
    const reader = archive();
    history.replaceState(null, "", "?edition=old#outlook-2026-12-06");
    await act(async () => root.render(<Linked reader={reader} />));
    await click("#o-sources-toggle");
    const original = node("#o-sources .o-report") as HTMLAnchorElement;
    const row = (await reader.loadOutlook("2026-12-06")).sources[original.dataset.citation!];
    expect(original.getAttribute("href")).toBe(row.href);
    expect(node("#o-sources .o-attribution a").getAttribute("href")).toBe(row.links[0].url);
    if (row.excerpt && !row.headline.includes(row.excerpt)) {
      expect(original.closest("li")?.textContent).toContain(row.excerpt);
    }
    expect(node("dialog")).toBeNull();
    expect(original.getAttribute("aria-haspopup")).toBe("dialog");
    const url = location.href;
    const before = history.length;
    for (const options of [{ ctrlKey: true }, { metaKey: true }, { button: 1 }]) {
      document.addEventListener("click", (event) => event.preventDefault(), { once: true });
      await act(async () => {
        original.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...options }));
      });
      expect(node("dialog")).toBeNull();
      expect(location.href).toBe(url);
    }
    await click("#o-sources .o-report");
    expect(node("dialog")).toBeNull();
    expect(location.href).toBe(original.href);
    expect(history.state.readingBackground.href).toBe(url);
    expect(history.length).toBe(before + 1);
    await act(async () => {
      const back = new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
      history.back();
      await back;
    });
    expect(location.href).toBe(url);
    expect(node("dialog")).toBeNull();
    expect(node("#o-sources").hidden).toBe(false);
    await act(async () => new Promise(requestAnimationFrame));
    expect(document.activeElement).toBe(original);
  });

  it("returns to the specific review when a closed disclosure also cites the same article", async () => {
    const reader = archive();
    const review = await reader.loadReview();
    const sample = { ...review.results[0], end: dates[1] };
    const results = [sample, { ...sample, key: "another-review" }];
    vi.spyOn(reader, "loadReview").mockResolvedValue({ ...review, results });
    await act(async () => root.render(<Linked reader={reader} />));
    await click("#o-review-toggle");
    await click("#o-review article:nth-of-type(2) summary");
    const first = node("#o-review details .o-report");
    const second = node("#o-review details[open] .o-report");
    expect(second).not.toBe(first);
    expect(second.getAttribute("href")).toBe(first.getAttribute("href"));
    await act(async () => second.click());
    await act(async () => {
      const back = new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
      history.back();
      await back;
    });
    await act(async () => new Promise(requestAnimationFrame));
    expect(document.activeElement).toBe(second);
    expect(first.closest("details")?.open).toBe(false);

    await click("#o-review-toggle");
    expect(node("#o-review").hidden).toBe(true);
    const traverse = async (delta: number) => {
      await act(async () => {
        const done = new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
        history.go(delta);
        await done;
      });
    };
    await traverse(1);
    expect(node("#o-review").hidden).toBe(false);
    await traverse(-1);
    await act(async () => new Promise(requestAnimationFrame));
    expect(node("#o-review article:nth-of-type(1) details").hasAttribute("open")).toBe(false);
    const restored = node("#o-review article:nth-of-type(2) details[open] .o-report");
    expect(restored).not.toBeNull();
    expect(document.activeElement).toBe(restored);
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
    const reviewed = node("#o-review article");
    expect([...reviewed.querySelectorAll("h5")].map((title) => title.textContent)).toEqual(["核查报道", "原预测"]);
    expect(reviewed.querySelectorAll(".o-citations")).toHaveLength(2);
    const pending = node('[data-outcome="pending"]').closest("article")!;
    expect(pending.querySelectorAll(".o-citations")).toHaveLength(1);
    expect(pending.querySelector("h5")).toBeNull();
  });

  it("keeps the original judgment, change conditions and archive context reachable from review", async () => {
    const reader = archive();
    const forecast = (await reader.loadReview()).results[0].forecast;
    history.replaceState(null, "", "?edition=old&lang=en&q=Steam&month=2026-11&results=24#outlook");
    await mount(reader, true);
    expect(node(".o-select span").textContent).toContain("Dec");
    await click("#o-review-toggle");
    const article = node("#o-review article");
    expect(article.textContent).toContain(forecast.why);
    expect(article.textContent).toContain(forecast.change);
    expect(article.textContent).toContain(forecast.check);
    expect(article.querySelector(".o-reasons time")?.getAttribute("datetime")).toBe("2026-12-20T10:10:00+08:00");
    expect(article.querySelector("a")?.getAttribute("href")).toContain(
      "?weekly=2026-12-13&edition=old&backLang=en&q=Steam&month=2026-11&results=24#p1"
    );
    const summary = article.querySelector("summary")!;
    expect(summary.getAttribute("aria-label")).toContain(forecast.subject);
    summary.focus();
    await act(async () => {
      summary.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Escape" }));
    });
    expect(node("#o-review").hidden).toBe(true);
    expect(document.activeElement).toBe(node("#o-review-toggle"));
  });

  it.each(["sources", "review"])("keeps the dated %s panel intact across an archive visit and Back", async (panel) => {
    const reader = archive();
    const load = vi.spyOn(reader, "loadOutlook");
    const week = "#outlook-2026-12-06";
    history.replaceState(null, "", week);
    await mount(reader);
    await click("#o-" + panel + "-toggle");
    if (panel === "review") await click("#o-review summary");
    const citation = node(".o-citations button");
    expect(citation).not.toBeNull();
    await act(async () => {
      history.pushState(null, "", "#archive");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(node(".o-citations button")).toBe(citation);
    await act(async () => {
      const back = new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
      history.back();
      await back;
    });
    expect(location.hash).toBe(week);
    expect(node(".o-citations button")).toBe(citation);
    if (panel === "review") expect(node("#o-review details").hasAttribute("open")).toBe(true);
    expect(load).toHaveBeenCalledOnce();
    await act(async () => {
      history.pushState(null, "", "#outlook");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(node(".o-copy h3").textContent).toContain("流放之路");
    expect(node("#o-" + panel).hidden).toBe(true);
  });

  it("restores same-URL review citations after both disclosures were closed on Back", async () => {
    await mount(archive());
    await click("#o-review-toggle");
    await click("#o-review details summary");
    await click("#o-review .o-citations button");
    const saved = history.state;
    const heading = node("dialog").getAttribute("aria-label");
    const move = async (state: unknown) => {
      await act(async () => {
        history.replaceState(state, "");
        window.dispatchEvent(new PopStateEvent("popstate", { state }));
      });
    };
    await move(null);
    expect(node("dialog")).toBeNull();
    await click("#o-review-toggle");
    await move(saved);
    expect(node("#o-review details").hasAttribute("open")).toBe(true);
    expect(node("dialog").getAttribute("aria-label")).toBe(heading);
    await move(null);
    expect(node("#o-review").hidden).toBe(false);
  });

  it.each([
    [dates[0], ""],
    [dates[1], "#archive"],
  ])("restores a %s source before scrolling from %s", async (end, hash) => {
    const reader = archive();
    const story = await reader.loadOutlook(end);
    const id = story.lead.refs[0];
    history.replaceState({ outlookCitation: { id, end, panel: "sources" } }, "", "?edition=old" + hash);
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe() {}
        disconnect() {}
      }
    );
    await mount(reader);
    expect(node("dialog").getAttribute("aria-label")).toBe(story.sources[id].headline);
    expect(location.hash).toBe(hash);
    expect(node("#o-sources").hidden).toBe(false);
  });

  it("lets the reader leave a failed review restoration without reopening the panel", async () => {
    const reader = archive();
    const id = (await reader.loadReview()).results[0].forecast.refs[0];
    vi.spyOn(reader, "loadReview").mockRejectedValue(new Error("network"));
    history.replaceState({ outlookCitation: { id, end: dates[0], panel: "review" }, archive: 17 }, "");
    await mount(reader);
    expect(node("#o-review [role=alert]")).not.toBeNull();
    await click("#o-sources-toggle");
    expect(node("#o-review").hidden).toBe(true);
    expect(node("#o-sources").hidden).toBe(false);
    expect(history.state).toEqual({ archive: 17 });
  });

  it("omits a repeated source excerpt without dropping its links", async () => {
    const reader = archive();
    const story = await reader.loadOutlook();
    const source = Object.values(story.sources)[0];
    const sources = { ...story.sources, [Object.keys(story.sources)[0]]: { ...source, excerpt: source.headline } };
    vi.spyOn(reader, "loadOutlook").mockResolvedValue({ ...story, sources });
    await mount(reader);
    await click("#o-sources-toggle");
    await click("#o-sources .o-citations button");
    expect(node("dialog blockquote")).toBeNull();
    expect(node("dialog .o-source-links a").getAttribute("href")).toBe(source.links[0].url);
    expect(node("dialog .o-original").getAttribute("href")).toBe(source.href);
  });

  it("scopes scheduled evidence to the story even when review is open", async () => {
    const reader = archive();
    const story = await reader.loadOutlook();
    const ref = story.lead.refs[0];
    vi.spyOn(reader, "loadOutlook").mockResolvedValue({ ...story, schedule: [{ ref, title: "已公布事项", date: "2026-12-18" }] });
    const review = await reader.loadReview();
    const [other] = review.results;
    const sources = Object.fromEntries(other.forecast.refs.map((id) => [id, review.sources[id]]));
    expect(sources).not.toHaveProperty(ref);
    vi.spyOn(reader, "loadReview").mockResolvedValue({ end: story.end, results: [other], followups: [], sources });
    await mount(reader);
    await click("#o-review-toggle");
    await click(".o-schedule button");
    expect(node("dialog .o-original").getAttribute("href")).toBe(story.sources[ref].href);
    expect(node("#o-review").hidden).toBe(false);
  });

  it("shows both years when a selected week spans New Year", async () => {
    const reader = archive();
    const story = await reader.loadOutlook();
    const date = "2027-01-03";
    await mount({
      ...reader,
      dates: [date],
      loadOutlook: async () => ({ ...story, start: "2026-12-28", end: date, until: "2027-01-10" }),
    });
    expect(node(".o-select span").textContent).toMatch(/2026.+2027/);
    expect(node(".o-select option").textContent).toMatch(/2026.+2027/);
  });
});
