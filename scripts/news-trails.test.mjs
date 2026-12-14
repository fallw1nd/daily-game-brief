import { describe, expect, it } from "vitest";
import { splitNews } from "./lib/archive-news.mjs";
import { scheduleHints } from "./lib/news-trail-dates.mjs";
import { readTrailStories } from "./lib/news-trail-reader.mjs";
import {
  buildNewsTrails, encodeSnapshot, projectTrail, storyRef, trailPolicy, trailTopic,
} from "./lib/news-trails.mjs";

const entry = (id, key = "small-game", overrides = {}) => ({
  id, section: "releases", title: { title_key: key, title_en: key },
  headline: `《${key}》发售 · ${id}`, summary: "一条原始报道", fact_status: "media_report", time_status: "date_only",
  sources: [{ url: `https://example.org/${id}`, kind: "media" }], ...overrides,
});
const issue = (date, entries, leadEntryId) => ({ id: date + "-daily", date, entries, leadEntryId });
function memory(...editions) {
  const sorted = editions.toSorted((a, b) => b.date.localeCompare(a.date));
  return {
    latest: sorted[0].date,
    *stories({ asOf, from = "" }) {
      for (const edition of sorted) if (edition.date <= asOf && edition.date >= from) yield* splitNews(edition);
    },
  };
}
const run = (archive, asOf) => buildNewsTrails(archive, asOf);
const view = async (archive, options, asOf) => (await readTrailStories(archive, await run(archive, asOf), options)).records;

describe("one trail per canonical news entry", () => {
  it("does not split sentences or count calendar, translation or tracking notes as stories", async () => {
    const first = entry("a", "small-game", { eventKey: "same", summary: "句子一。句子二。" });
    const second = entry("b", "different", { eventKey: "same", sources: [], time_status: undefined });
    const edition = { ...issue("2026-11-01", [first, second]), upcoming: [first], tracking: ["a"], en: [first] };
    const archive = memory(edition, issue("2026-11-02", [entry("a")]));
    const original = structuredClone(edition);
    const output = await view(archive, { evidence: true });
    expect(edition).toEqual(original);
    expect(output).toHaveLength(3);
    expect(new Set(output.map(row => storyRef(row.trail))).size).toBe(3);
    expect(output.find(row => row.trail.entryId === "b").trail).toMatchObject({ timeStatus: "unknown", reasons: ["verify"] });
    expect(output.at(-2).original.summary).toBe("句子一。句子二。");
    expect(JSON.stringify(await run(archive))).not.toMatch(/句子|example\.org|一条原始报道/);
  });

  it("preserves cheap releases, expands a cold-start lead without a brand list, and keeps the grade", async () => {
    const big = entry("big", "gta-7");
    const small = entry("tiny");
    const archive = memory(issue("2026-11-03", [small, big], "big"));
    const [brief, focus] = (await view(archive, { week: true })).map(row => row.trail);
    expect(brief).toMatchObject({ kind: "release", level: "brief" });
    expect(brief).not.toHaveProperty("lookFor");
    expect(brief).not.toHaveProperty("title");
    expect(focus).toMatchObject({ level: "focus", reasons: ["lead"], factStatus: "media_report", coverageKinds: ["release"] });
    expect(focus.lookFor).toContain("销量");
    expect((await run(memory(issue("2026-11-03", [big])))).items[0].level).toBe("brief");
    expect((await run(memory(issue("2026-11-03", [small], "tiny")))).items[0].level).toBe("focus");
  });

  it("promotes a surprise across days, cools, expires, and recovers the older story on demand", async () => {
    const archive = memory(
      issue("2026-11-01", [entry("a")]),
      issue("2026-11-02", [entry("b", "small-game", { headline: "销量突破预期" })]),
      issue("2026-11-03", [entry("c", "small-game", { headline: "首个更新" })]),
    );
    for (const [day, level] of [["01", "brief"], ["02", "watch"], ["03", "focus"], ["10", "watch"]]) {
      const snapshot = await run(archive, "2026-11-" + day);
      expect(snapshot.items.find(e => e.entryId === "a").level).toBe(level);
      if (day === "03") expect(snapshot.items[0].coverageKinds).toEqual(["business", "release", "update"]);
    }
    expect((await run(archive, "2026-11-17")).items).toEqual([]);
    const [old] = await view(archive, { entry: "a", evidence: true }, "2026-11-17");
    expect(old.via).toBe("archive");
    expect(old.original.sources[0].url).toBe("https://example.org/a");
    expect((await run(archive, "2026-10-31")).scanned).toBe(0);
  });

  it("does not turn reruns, relays, same-day volume, missing sources or rumors into extra coverage days", async () => {
    const common = "https://example.org/shared";
    const shared = query => [{ url: common + query }];
    const archive = memory(
      issue("2026-11-01", [entry("one", "a", { sources: shared("?utm_source=one#top") })]),
      issue("2026-11-02", [entry("two", "a", { sources: shared("?fbclid=1") })]),
      issue("2026-11-03", [entry("three", "a", { sources: shared("") }), entry("four", "a")]),
      issue("2026-11-04", [entry("five", "a", { sources: [] })]),
      issue("2026-11-05", [entry("six", "a", { fact_status: "unconfirmed", tracking: true })], "six"),
    );
    const snap = await run(archive);
    expect(snap.items.every(row => row.coverageDays === undefined)).toBe(true);
    expect(snap.items).toHaveLength(trailPolicy.maxPerTopic);
    const result = await view(archive, { week: true });
    expect(result).toHaveLength(6);
    expect(result[0].trail).toMatchObject({ level: "focus", factStatus: "unconfirmed", lookFor: expect.stringContaining("确认或否认") });
    expect(encodeSnapshot(await run(archive))).toEqual(encodeSnapshot(snap));
  });

  it("uses exact reviewed keys for grouping and keeps namesakes and sequels distinct", async () => {
    expect(trailTopic("gta-6")).toBe("grand-theft-auto-vi");
    expect(trailTopic("gta-7")).toBe("gta-7");
    expect(trailTopic("gta-online")).toBe("gta-online");
    const archive = memory(issue("2026-12-01", [
      entry("a", "gta6"), entry("b", "gta-6"), entry("c", "gta-7"),
      ...["one", "two"].map(key => entry(key, key, { title: { title_key: key, title_en: "Same" } })),
    ]));
    expect(await view(archive, { query: "ＧＴＡ ６" })).toHaveLength(2);
    expect(await view(archive, { topic: "grand-theft-auto-vi" })).toHaveLength(2);
    expect(await view(archive, { query: "same" })).toHaveLength(2);
    expect(await view(archive, { topic: "one" })).toHaveLength(1);
    const missing = [...splitNews(issue("2026-12-01", [entry("z", "", { title: {} })]))][0];
    expect(projectTrail(missing).base.topic).toContain(missing.entryId);
  });
});

describe("forward and retrospective schedule hints", () => {
  it.each([
    ["节目定于日本时间12月17日7时播出，将公布发售日", ["2026-12-17"], []],
    ["将于12月17日上线，完整版定于明年1月28日发售", ["2026-12-17", "2027-01-28"], []],
    ["预计最早于2027年5月进入陪审团审判，尚无判决", ["2027-05"], []],
    ["最早明年5月开庭，没有宣判日", ["2027-05"], []],
    ["原定12月1日延期至12月3日", ["2026-12-03"], ["2026-12-01"]],
    ["由2026年12月10日延期至2027年1月28日", ["2027-01-28"], ["2026-12-10"]],
    ["原定2026年再次延期至2027年7月22日", ["2027-07-22"], []],
    ["原定12月10日上线，原因不明", [], []],
    ["定于2月29日举行。原定2025年12月20日发售。10月15日公布。", [], []],
    ["将于1月2日发售。2027年2月30日开放。12月35日上线。", ["2027-01-02"], []],
    ["记者于12月18日在场，报道提到玩家反馈", [], []],
  ])("reads the actual precision of %s", (text, dates, withdrawn) => {
    expect(scheduleHints(text, "2026-11-23")).toEqual({ dates, withdrawn });
  });

  it("parks and wakes separate dates from the same story without a new issue or an inferred court result", async () => {
    const archive = memory(issue("2026-11-01", [
      entry("case", "lawsuit", { headline: "案件最早将于2027年5月开庭" }),
      entry("game", "game", { headline: "12月17日上线，明年1月28日发售完整版" }),
    ]));
    expect((await run(archive)).items.find(i => i.kind === "legal").later).toEqual(["2027-05"]);
    expect((await run(archive, "2026-11-25")).items).toHaveLength(0);
    expect((await run(archive, "2026-12-10")).items[0]).toMatchObject({ checkDates: ["2026-12-17"], later: ["2027-01-28"] });
    expect((await run(archive, "2027-01-21")).items[0].checkDates).toEqual(["2027-01-28"]);
    const [court] = await view(archive, { week: true }, "2027-04-25");
    expect(court.trail.checkDates).toEqual(["2027-05"]);
    expect(court.trail.lookFor).not.toMatch(/判决|胜诉/);
    expect((await run(archive, "2027-06-01")).items).toHaveLength(0);
  });

  it("suppresses a withdrawn date across editions, but never lets a rumor cancel a confirmed lead", async () => {
    const early = issue("2026-09-15", [entry("a", "game", { headline: "12月10日上线" })]);
    const changed = issue("2026-11-20", [entry("b", "game", { headline: "由12月10日延期至2027年1月28日" })]);
    const archive = memory(early, changed);
    expect((await run(archive, "2026-12-06")).items).toEqual([]);
    expect((await run(archive, "2027-01-24")).items[0].entryId).toBe("b");
    changed.entries[0].fact_status = "unconfirmed";
    expect((await run(archive, "2026-12-06")).items[0].entryId).toBe("a");
  });

  it("separates elapsed dates under review from future checks", async () => {
    const archive = memory(
      issue("2026-09-15", [entry("a", "game", { headline: "正式版12月11日推出" })]),
      issue("2026-12-12", [entry("b", "game")]),
    );
    const rows = (await run(archive, "2026-12-13")).items;
    const old = rows.find(row => row.entryId === "a");
    expect(old.reviewDates).toEqual(["2026-12-11"]);
    expect(old.checkDates).toBeUndefined();
    expect((await run(archive, "2026-12-18")).items.map(r => r.entryId)).toEqual(["b"]);
  });
});

describe("bounded storage and cold recall", () => {
  it("caps count, bytes including delimiters, a single outlier and each topic, without dropping weekly stories", async () => {
    const ordinary = Array.from({ length: 600 }, (_, i) => entry(String(i), "g" + i));
    const first = await run(memory(issue("2026-12-13", ordinary)));
    expect(first.items.length).toBe(trailPolicy.maxItems);
    const long = Array.from({ length: 300 }, (_, i) => entry("wide" + i, '多字节🎮"'.repeat(25) + i, { tracking: true }));
    const repeated = Array.from({ length: 300 }, (_, i) => entry("hot" + i, "blockbuster", { tracking: true }));
    const stories = [entry("huge", "太长".repeat(800)), ...repeated, ...long, ...ordinary];
    const archive = memory(issue("2026-12-13", stories, "huge"));
    const snapshot = await run(archive);
    expect(snapshot.scanned).toBe(stories.length);
    expect(snapshot.items.length).toBeLessThan(trailPolicy.maxItems);
    expect(snapshot.items.every(item => Buffer.byteLength(JSON.stringify(item)) <= trailPolicy.maxItemBytes)).toBe(true);
    expect(snapshot.items.some(item => item.entryId === "huge")).toBe(false);
    expect(snapshot.items.filter(item => item.topic === "blockbuster")).toHaveLength(trailPolicy.maxPerTopic);
    expect(Buffer.byteLength(encodeSnapshot(snapshot))).toBeLessThanOrEqual(trailPolicy.maxBytes);
    const reversed = memory(issue("2026-12-13", stories.toReversed(), "huge"));
    expect(encodeSnapshot(await run(reversed))).toEqual(encodeSnapshot(snapshot));
    expect((await readTrailStories(archive, snapshot, { week: true })).records).toHaveLength(stories.length);
  });

  it("does not use the hot pool as a permanent history or double-count older articles", async () => {
    const featured = Array.from({ length: 12 }, (_, i) => entry("lead" + i, "topic-" + i, { headline: "定于12月17日上线" }));
    const old = Array.from({ length: 120 }, (_, i) => entry("old" + i, "topic-" + (i % 12)));
    const archive = memory(issue("2026-12-13", featured), issue("2026-01-02", old));
    const records = await view(archive, { week: true });
    expect(records.filter(r => r.via === "related").length).toBe(trailPolicy.maxHistory);
    expect(Math.max(...Object.values(Object.groupBy(records.filter(r => r.via === "related"), r => r.trail.topic))
      .map(rows => rows.length))).toBeLessThanOrEqual(trailPolicy.maxHistoryPerTopic);
    expect(new Set(records.map(r => storyRef(r.trail))).size).toBe(records.length);
    expect(await view(archive, { topic: "topic-0", from: "2026-05-01" })).toHaveLength(1);
  });

  it("invalidates changed or removed entries, preserving a single stable reference on rebuild", async () => {
    const ed = issue("2026-11-01", [entry("a")]);
    const archive = memory(ed);
    const before = await run(archive);
    ed.entries[0].sources[0].url = "https://example.org/corrected";
    await expect(readTrailStories(archive, before, { week: true })).rejects.toThrow(/Changed news/);
    const after = await run(archive);
    expect(after.items).toHaveLength(1);
    expect(storyRef(before.items[0])).toBe(storyRef(after.items[0]));
    expect(before.items[0].stamp).not.toBe(after.items[0].stamp);
    ed.entries = [];
    await expect(readTrailStories(archive, after, { week: true })).rejects.toThrow(/Missing active/);
    expect((await run(archive)).items).toHaveLength(0);
  });
});

it("protects upcoming dates from a burst of leads on the same topic, without making extra slots", async () => {
  const archive = memory(
    issue("2026-08-15", [
      entry("plan-a", "game", { headline: "计划12月15日上线" }),
      entry("plan-b", "game", { headline: "定于12月17日举行活动" }),
      entry("relay", "game", { headline: "将于12月15日上线" }),
    ]),
    ...[10, 11, 12, 13].map(day => issue("2026-12-" + day, [entry("lead" + day, "game")], "lead" + day)),
  );
  const snap = await run(archive);
  expect(snap.items).toHaveLength(3);
  expect(snap.omittedByTopic).toBe(4);
  expect(snap.items[0].entryId).toBe("lead13");
  expect(snap.items.flatMap(r => r.checkDates ?? []).sort()).toEqual(["2026-12-15", "2026-12-17"]);
  expect(await view(archive, { topic: "game" })).toHaveLength(7);
});
