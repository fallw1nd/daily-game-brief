import { describe, expect, it, vi } from "vitest";
import { weeklyCatalog, type WeeklyIssue } from "../weekly/catalog";
import { createOutlookReader, legacyOutlookHref, outlookDate, outlookHash } from "./index";

const recent = "2026-12-13";
const previous = "2026-12-06";
const next = "2026-12-20";
const versions = import.meta.glob<WeeklyIssue>("../../weekly/editions/*.json", { import: "default" });
const published = weeklyCatalog(versions);

function fixture(issues: WeeklyIssue[], now = "2026-12-14T06:00:00Z") {
  const files = Object.fromEntries(issues.map(s => ["/editions/" + s.end + ".json", async () => s]));
  const source = weeklyCatalog(files);
  const readWeekly = vi.fn(source.readWeekly);
  const reader = createOutlookReader({ ...source, readWeekly }, () => Date.parse(now));
  return { ...reader, readWeekly };
}

async function checked() {
  const original = structuredClone(await published.readWeekly(recent));
  original.forecasts = [original.forecasts[1]];
  original.forecasts[0].id = "p1";
  const p = original.forecasts[0];
  const old = original.sources[p.refs[0]];
  const after: WeeklyIssue = {
    version: 1, end: next, start: "2026-12-14", until: "2026-12-27", storyCount: 1, mode: "editorial",
    highlights: [{ title: "测试用更新", body: "测试用更新已修复新章节问题。", unknown: "", refs: ["new"] }],
    forecasts: [], schedule: [],
    sources: { new: { ...old, day: "2026-12-16", editionId: "2026-12-16-daily",
      headline: "测试用更新已修复新章节问题", links: [{ label: "样例", url: "https://test.invalid/new" }] } },
    reviews: [{ id: p.id, claim: p.claim, subject: p.subject, previousEnd: recent, verdict: "验证",
      reason: "模拟核对", quote: "测试用更新已修复新章节问题", refs: ["new"] }],
  };
  return { original, after };
}

describe("reading published outlooks", () => {
  it("returns one linked story and opens only its citations, without reading adjacent or trial files", async () => {
    const readWeekly = vi.fn(published.readWeekly);
    const r = createOutlookReader({ ...published, readWeekly });
    const [a, b] = await Promise.all([r.loadOutlook(recent), r.loadOutlook(recent)]);
    expect(readWeekly.mock.calls).toEqual([[recent]]);
    expect(a).toEqual(b);
    expect(a.lead.title).toContain("流放之路2");
    expect(a.prediction?.id).toBe("p2");
    expect(a.storyCount).toBe(78);
    expect(a.schedule).toEqual([]);
    expect(Object.keys(a.sources)).toEqual(a.lead.refs);
    for (const ref of a.lead.refs) {
      const s = a.sources[ref];
      expect(s.href).toContain("?view=reading&edition=" + s.editionId + "#" + ref);
      expect(s.day <= recent).toBe(true);
    }
    expect(JSON.stringify(a)).not.toMatch(/洛克人|幻兽帕鲁|模拟|pilot/);
    for (const id of ["", "2026-12-12", "../pilots/" + recent, "unknown", "__proto__"]) {
      await expect(r.loadOutlook(id)).rejects.toThrow("Unknown");
    }
    expect(readWeekly).toHaveBeenCalledOnce();
  });

  it("keeps a later Steam update out of the original and never scores it as a forecast", async () => {
    const { loadOutlook, loadReview, readWeekly } = fixture(await Promise.all([previous, recent].map(published.readWeekly)));
    const past = await loadOutlook(previous);
    expect(past.lead.title).toContain("Steam");
    expect(past.prediction).toBeNull();
    expect(JSON.stringify(past)).not.toMatch(/招聘|2026-12-08-daily/);
    expect(readWeekly.mock.calls).toEqual([[previous]]);
    const follow = await loadReview(previous);
    expect(follow.results).toHaveLength(0);
    expect(follow.followups[0].update.body).toContain("招聘");
    expect(follow.sources[follow.followups[0].update.refs[0]].day).toBe("2026-12-08");
    const latest = await loadReview();
    expect(latest.followups).toEqual(follow.followups);
    expect(latest.results.map(x => x.status)).toEqual(["pending", "pending"]);
    expect(latest.results.every(x => x.check === null)).toBe(true);
    expect(JSON.stringify(past)).not.toContain("招聘");
  });

  it("does not force a forecast from a homonym or a rumor, and keeps an unknown visible", async () => {
    const { original } = await checked();
    original.highlights = [original.highlights[0]];
    original.highlights[0].title = original.forecasts[0].subject;
    const { loadOutlook } = fixture([original]);
    const article = await loadOutlook();
    expect(article.prediction).toBeNull();
    expect(article.watch).toContain("尚未公布");
    const ref = original.forecasts[0].refs[0];
    original.sources[ref].grade = "unconfirmed";
    original.sources[ref].rumor = true;
    await expect(loadOutlook()).rejects.toThrow("forecast");
  });

  it("uses the weekly cutoff in Shanghai, not a missing report, for pending state", async () => {
    const { original } = await checked();
    const early = await fixture([original], next + "T02:09:59Z").loadReview();
    const late = await fixture([original], next + "T02:10:00Z").loadReview();
    expect(early.results[0].status).toBe("pending");
    expect(late.results[0]).toMatchObject({ status: "awaiting", check: null });
  });

  it.each(["验证", "证伪", "尚无法判断"] as const)("keeps the original claim and the dated verdict %s", async verdict => {
    const { original, after } = await checked();
    after.reviews[0].verdict = verdict;
    if (verdict === "尚无法判断") {
      after.reviews[0].refs = [];
      delete after.reviews[0].quote;
    }
    const reader = fixture([original, after]);
    const a = await reader.loadReview(recent);
    const b = await reader.loadReview(next);
    expect(a.results).toEqual(b.results);
    expect(a.results[0]).toMatchObject({
      key: recent + "/p1", until: next, status: "reviewed", check: { verdict }, forecast: original.forecasts[0],
    });
    expect(a.sources.new?.day).toBe(verdict === "尚无法判断" ? undefined : "2026-12-16");
  });

  it.each(["copied", "reprint", "undated", "other", "claim", "missing", "pilot"])("rejects a corrupt review (%s) independently of the article", async issue => {
    const { original, after } = await checked();
    if (issue === "copied") after.sources.new.links[0].url = original.sources[original.forecasts[0].refs[0]].links[0].url + "#news";
    if (issue === "reprint") after.sources.new.headline = " " + original.sources[original.forecasts[0].refs[0]].headline;
    if (issue === "undated") after.sources.new.time = "unknown";
    if (issue === "other") after.sources.new.topic = "different-game";
    if (issue === "claim") after.reviews[0].claim = "修改过的判断";
    if (issue === "missing") after.reviews = [];
    if (issue === "pilot") after.mode = "pilot";
    const r = fixture([original, after]);
    await expect(r.loadReview(recent)).rejects.toThrow();
    expect((await r.loadOutlook(recent)).end).toBe(recent);
  });

  it("cannot select a pilot through a different registry", async () => {
    const { original } = await checked();
    original.mode = "pilot";
    const r = createOutlookReader(weeklyCatalog({ ["/pilots/" + recent + ".json"]: async () => original }, true));
    await expect(r.loadOutlook()).rejects.toThrow("published");
  });

  it.each(["missingDate", "unverified", "duplicate", "wrongEdition"] as const)("rejects an untraceable published schedule (%s)", async fault => {
    const { original } = await checked();
    const event = original.schedule[0];
    const source = original.sources[event.ref];
    if (fault === "missingDate") source.time = "";
    if (fault === "unverified") source.time = "time_unverified";
    if (fault === "duplicate") original.schedule.push({ ...event, title: "另一个标题" });
    if (fault === "wrongEdition") source.editionId = "2026-11-30-daily";
    await expect(fixture([original]).loadOutlook()).rejects.toThrow(/Invalid (citation|schedule)/);
  });

  it("keeps dated forecasts distinct from unverified reports and pilot-only coverage tests", async () => {
    const { original } = await checked();
    const forecast = original.forecasts[0];
    Object.assign(forecast, { measure: { direction: "up" } });
    await expect(fixture([original]).loadOutlook()).rejects.toThrow("Invalid forecast");
    Reflect.deleteProperty(forecast, "measure");
    for (const ref of forecast.refs) original.sources[ref].time = "uncertain";
    await expect(fixture([original]).loadOutlook()).rejects.toThrow("Invalid forecast");
  });

  it.each(["unrelated", "undated", "shortQuote", "conflict"] as const)("keeps every resolved citation accountable (%s)", async fault => {
    const { original, after } = await checked();
    if (fault === "shortQuote") after.reviews[0].quote = "短";
    else {
      const ref = fault === "conflict" ? original.forecasts[0].refs[0] : "another";
      const row = structuredClone(after.sources.new);
      if (fault === "unrelated") row.topic = "unrelated";
      if (fault === "undated") row.time = "time_unverified";
      after.sources[ref] = row;
      after.reviews[0].refs.push(ref);
    }
    const r = fixture([original,after]);
    await expect(r.loadReview(recent)).rejects.toThrow(/Invalid review|Unrelated review|Conflicting review/);
    expect((await r.loadOutlook(recent)).end).toBe(recent);
  });

  it("preserves daily filters and language in the legacy link adapter", () => {
    const old = new URL("https://example.org/daily-game-brief/?weekly=" + previous + "&edition=old&backLang=en&q=GTA#p1");
    expect(legacyOutlookHref(old)).toBe("/daily-game-brief/?edition=old&q=GTA&lang=en&view=reading#outlook-" + previous);
    old.searchParams.set("catchup", "1");
    expect(legacyOutlookHref(old)).not.toContain("catchup");
    expect(outlookDate(outlookHash(previous))).toBe(previous);
    expect(outlookDate("#outlook")).toBe("latest");
    expect(outlookDate("#archive")).toBeNull();
    old.searchParams.set("weekly", "../draft");
    expect(legacyOutlookHref(old)).toBeNull();
  });
});
