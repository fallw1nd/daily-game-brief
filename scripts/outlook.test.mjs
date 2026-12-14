import { readFile } from "node:fs/promises";
import { beforeAll, describe, expect, it } from "vitest";
import { openNewsArchive } from "./lib/archive-news.mjs";
import { compileWithExcerpts } from "./lib/weekly-ai.mjs";
import { weeklyMaterial } from "./lib/weekly-material.mjs";
import { attachFollowup } from "./lib/weekly-publication.mjs";
import { verifyWeekly } from "./lib/weekly-review.mjs";

const read = async day => JSON.parse(await readFile("weekly/editions/" + day + ".json", "utf8"));
let material, issue, prior, update;

// Replay actual source text without calling a provider or saving an issue.
beforeAll(async () => {
  const archive = await openNewsArchive();
  prior = await read("2026-12-06");
  issue = await read("2026-12-13");
  material = await weeklyMaterial(archive, issue.end, prior);
  update = material.current.find(r => r.topic === "steam-next-fest");
});

function singleLead() {
  const lead = issue.highlights.find(h => h.title.includes("流放之路2"));
  const prediction = issue.forecasts.find(p => p.subject.includes("流放之路2"));
  const excerpts = [...new Set([...lead.refs, ...prediction.refs])].map(ref => ({ ref, quote: issue.sources[ref].excerpt }));
  return compileWithExcerpts(material, {
    highlights: [lead], forecasts: [prediction], schedule: [], reviews: [], excerpts,
  }, "editorial");
}

describe("a weekly follow-up independent from the next lead", () => {
  it("does not promote a new outlet relaying Silksong's already announced December 11 date", async () => {
    const earlier = await read("2026-11-29");
    const data = await weeklyMaterial(await openNewsArchive(), prior.end, earlier);
    const current = verifyWeekly(data, prior);
    const repeat = data.current.find(row => row.topic === "hollow-knight-silksong");
    expect(repeat.summary).toContain("此前的公告");
    attachFollowup(data, current);
    expect(current.followup).toBeUndefined();
    const delayed = { ...repeat, headline: "免费更新推迟", summary: "原定12月11日的免费更新推迟。" };
    attachFollowup({ ...data, current: [delayed], rows: new Map(data.rows).set(delayed.id, delayed) }, current);
    expect(current.followup.title).toBe(delayed.headline);
  });

  it("finds the December 8 report if the December 13 lead changed, without modifying the approved record", () => {
    const article = singleLead();
    const original = structuredClone(article);
    attachFollowup(material, article);
    expect(article.followup.refs).toEqual([update.id]);
    expect(article.followup.body).toContain("招聘");
    expect(article.sources[update.id].day).toBe("2026-12-08");
    expect(article.reviews).toEqual([]);
    expect(article.highlights).toEqual(original.highlights);
    expect(article.forecasts).toEqual(original.forecasts);
    expect(verifyWeekly(material, original)).toEqual(original);
    expect(prior.highlights[0].body).not.toContain("招聘");
  });

  it("does not repeat an existing follow-up or replace an explicit prediction check", () => {
    const actual = verifyWeekly(material, issue);
    attachFollowup(material, actual);
    expect(actual.followup).toBeUndefined();
    const article = singleLead();
    attachFollowup({ ...material, previous: { ...prior, forecasts: issue.forecasts } }, article);
    expect(article.followup).toBeUndefined();
  });

  it.each([
    ["same title, other game", { topic: "unrelated" }],
    ["unverified", { rumor: true }],
    ["missing date", { reported: undefined }],
    ["late report", { reported: "2026-12-14" }],
    ["uncertain time", { time: "unknown" }],
    ["discovery only", { discoveryOnly: true }],
    ["no link", { links: [] }],
  ])("ignores %s as a source for a new follow-up", (_, fields) => {
    const article = singleLead();
    attachFollowup({ ...material, current: [{ ...update, ...fields }] }, article);
    expect(article.followup).toBeUndefined();
  });

  it("skips a tracked URL variant and retains only the latest eligible report", () => {
    const old = prior.sources[prior.highlights[0].refs[0]];
    const copied = { ...update, links: [{ url: old.links[0].url + "#mirror" }] };
    const article = singleLead();
    attachFollowup({ ...material, current: [copied] }, article);
    expect(article.followup).toBeUndefined();
    const newer = { ...update, id: "followup-test", day: issue.end, reported: issue.end,
      headline: "同一件事的后续", summary: "测试用的后续报道。", links: [{ label: "示例", url: "https://test.invalid/new" }] };
    const rows = new Map(material.rows).set(newer.id, newer);
    attachFollowup({ ...material, current: [update, newer], rows }, article);
    expect(article.followup.refs).toEqual([newer.id]);
    expect(article.sources[update.id]).toBeUndefined();
  });
});
