import { describe, expect, it } from "vitest";
import { edition, sourceReport } from "../data/brief";
import japaneseOriginal from "../../public/data/archive/2026/08/2026-08-26-pm.json";
import firstMorning from "../../public/data/archive/2026/08/2026-08-21-am.json";
import {
  isEntryInsideEditionWindow,
  normalizeArchiveText,
  searchArchiveEntries,
  validateEdition,
} from "./brief";

describe("brief integrity", () => {
  it("keeps official entries backed by primary sources", () => {
    expect(validateEdition(edition)).toEqual([]);
  });

  it("reports invalid edition dates, rolled-over window times and invalid review details", () => {
    const valid = { ...edition, sourceReport, schemaVersion: 1 };
    for (const invalid of [
      { date: "2026-02-30", id: "2026-02-30-pm" },
      { windowStart: "2026-08-20 24:00" },
      { windowStart: valid.windowEnd },
      { sourceReport: { ...sourceReport, checked: [null] } },
      { sourceReport: { ...sourceReport, calendarReview: { platforms: [], pages: [null] } } },
    ]) {
      expect(validateEdition({ ...valid, ...invalid }, { requireEnvelope: true })).not.toEqual([]);
    }
  });

  it("stops damaged reader fields, untrusted source links and missing calendar records before rendering", () => {
    const first = edition.entries[0];
    for (const invalid of [
      { title: null }, { headline: {} }, { section: "not-a-section" }, { fact_status: "unknown" },
      { entry_flags: null }, { sources: [null] }, { sources: [{ ...first.sources[0], url: "data:text/html,example" }] },
    ]) {
      expect(validateEdition({ ...edition, entries: [{ ...first, ...invalid }] })).not.toEqual([]);
    }
    for (const upcoming of [null, [null], [{ ...edition.upcoming[0], source: null }]]) {
      expect(validateEdition({ ...edition, upcoming }).join()).toContain("upcoming");
    }
  });

  it("allows an original Japanese name without inventing an English name", () => {
    // Two stories in this edition have title_ja but no title_en.
    expect(validateEdition(japaneseOriginal, { requireEnvelope: true })).toEqual([]);
  });

  it("retains optional nulls for missing translations and explicitly unavailable photos", () => {
    const entries = firstMorning.entries.map(entry => ({
      ...entry,
      ...(entry.image_status === "unavailable" ? { images: null } : {}),
      ...(entry.title.title_zh_status === "unavailable" ? { title: { ...entry.title, title_zh_cn: null } } : {}),
    }));
    const published = { ...firstMorning, entries, sourceReport: { ...firstMorning.sourceReport, calendarReview: null } };
    expect(validateEdition(published, { requireEnvelope: true })).toEqual([]);
    const broken = entries.map(entry => entry.image_status === "unavailable" ? { ...entry, imageNote: null } : entry);
    expect(validateEdition({ ...published, entries: broken }).join()).toContain("image or an unavailable reason");
  });

  it("does not let a later valid image hide a broken first image", () => {
    const image = { kind: "editorial", url: "media/example.webp", alt: "Alt", credit: "Studio", sourceUrl: "https://example.org/art" };
    for (const bad of [null, { ...image, alt: "   " }, { ...image, credit: "" }, { ...image, url: "file:///image" }]) {
      const entry = { ...edition.entries[0], images: [bad, image] };
      expect(validateEdition({ ...edition, entries: [entry] }).join()).toContain("invalid editorial media");
    }
  });

  it("requires editorial images and covers after the legacy editions", () => {
    const errors = validateEdition({
      ...edition,
      schemaVersion: 2,
      entries: edition.entries.map((entry) => ({ ...entry, images: undefined })),
      upcoming: edition.upcoming.map((item) => ({ ...item, cover: undefined })),
    });

    expect(errors.some((error) => error.includes("image or an unavailable reason"))).toBe(true);
    expect(errors.some((error) => error.includes("cover or an unavailable reason"))).toBe(true);
  });

  it("accepts an explicit reason instead of forcing an unrelated image", () => {
    const errors = validateEdition({
      ...edition,
      schemaVersion: 2,
      archiveTitle: `${edition.period === "am" ? "早报" : "晚报"}｜测试重磅新闻`,
      leadEntryId: edition.entries[0].id,
      entries: edition.entries.map((entry) => ({
        ...entry,
        images: undefined,
        image_status: "unavailable",
        imageNote: "官方页面未提供可独立核验和转载的新闻图片。",
      })),
      upcoming: edition.upcoming.map((item) => ({
        ...item,
        cover: undefined,
        cover_status: "unavailable",
        coverNote: "官方商店暂无可核实封面。",
      })),
    });

    expect(errors).toEqual([]);
  });

  it("requires a period-matched archive title and a real lead entry", () => {
    const errors = validateEdition({
      ...edition,
      schemaVersion: 2,
      archiveTitle: "早报｜并非本期时段的标题",
      leadEntryId: "missing-entry",
    });

    expect(errors.some((error) => error.includes("archiveTitle"))).toBe(true);
    expect(errors.some((error) => error.includes("leadEntryId"))).toBe(true);
  });

  it("excludes supplements from the current time window", () => {
    const supplement = edition.entries.find((entry) =>
      entry.entry_flags.includes("supplement"),
    );

    expect(supplement).toBeDefined();
    expect(isEntryInsideEditionWindow(supplement!, edition)).toBe(false);
  });

  it("uses an open-start, closed-end edition window", () => {
    const base = edition.entries[0];
    expect(
      isEntryInsideEditionWindow(
        { ...base, beijingTime: edition.windowStart },
        edition,
      ),
    ).toBe(false);
    expect(
      isEntryInsideEditionWindow(
        { ...base, beijingTime: edition.windowEnd },
        edition,
      ),
    ).toBe(true);
  });

  it("uses second-precision evidence inside a boundary display minute", () => {
    const base = edition.entries[0];
    expect(
      isEntryInsideEditionWindow(
        {
          ...base,
          beijingTime: "2026-08-28 17:00",
          timeEvidenceAt: "2026-08-28T09:00:11.000Z",
        },
        {
          ...edition,
          windowStart: "2026-08-28 17:00",
          windowEnd: "2026-08-29 10:10",
        },
      ),
    ).toBe(true);
    expect(
      isEntryInsideEditionWindow(
        {
          ...base,
          beijingTime: "2026-08-29 17:00",
          timeEvidenceAt: "2026-08-29T09:00:01.000Z",
        },
        {
          ...edition,
          windowStart: "2026-08-29 10:10",
          windowEnd: "2026-08-29 17:00",
        },
      ),
    ).toBe(false);
  });

  it("accepts both published time formats without losing seconds at either boundary", () => {
    const event = (beijingTime: string, timeEvidenceAt?: string) =>
      isEntryInsideEditionWindow({ ...edition.entries[0], beijingTime, timeEvidenceAt }, edition);
    expect(event("2026-08-21T10:10:00+08:00")).toBe(false);
    expect(event("2026-08-21T10:10:00.001+08:00")).toBe(true);
    expect(event("2026-08-21T17:00:00+08:00")).toBe(true);
    expect(event("2026-08-21T17:00:01+08:00")).toBe(false);
    expect(event(edition.windowStart, "2026-08-21T02:10:11Z")).toBe(true);
    expect(event(edition.windowStart, "2026-08-21T02:11:11Z")).toBe(false);
    expect(event(edition.windowStart, "2026-08-21T10:10:11")).toBe(false);
  });

  it("normalizes composed accents, full-width forms and mixed whitespace without trimming spans", () => {
    expect(normalizeArchiveText("　ＣＡＦＥ\u0301\n\t 　PS5　")).toBe(" café ps5 ");
    expect(normalizeArchiveText("A\nB C\tD")).toBe("a b c d");
  });

  it("searches compact archive entries across editions", () => {
    const results = searchArchiveEntries([
      {
        editionId: "2026-08-21-am",
        issueNumber: 1,
        date: "2026-08-21",
        period: "am",
        entryId: "story-1",
        titleZhCn: "测试游戏",
        titleEn: "Test Game",
        headline: "确认发售日期",
        summary: "登陆PC与主机平台。",
        platforms: ["PC", "PS5"],
        region: "全球",
        factStatus: "official",
      },
    ], "PS5");

    expect(results).toHaveLength(1);
    expect(results[0].editionId).toBe("2026-08-21-am");
    expect(searchArchiveEntries(results, "测试游戏")).toEqual(results);
    expect(searchArchiveEntries(results, "test game")).toEqual(results);
    expect(searchArchiveEntries(results, "")).toEqual([]);
    expect(searchArchiveEntries(results, "　Ｔｅｓｔ　\t GAME ")).toEqual(results);
    expect(searchArchiveEntries(results, "ｐｓ５")).toEqual(results);
    expect(searchArchiveEntries(results, "PC PS5")).toEqual([]);
    expect(searchArchiveEntries(results, "PC\0PS5")).toEqual([]);
    expect(searchArchiveEntries(results, "游戏 Test")).toEqual([]);
    expect(searchArchiveEntries(results, "Test Game 确认")).toEqual([]);
    expect(searchArchiveEntries(results, "story-1")).toEqual([]);
    const entry = results[0];
    entry.platforms[1] = "Switch";
    entry.titleEn = "New Title";
    expect(searchArchiveEntries(results, "PS5")).toEqual([]);
    expect(searchArchiveEntries(results, "test game")).toEqual([]);
    expect(searchArchiveEntries(results, "switch")).toEqual(results);
    expect(searchArchiveEntries(results, "New Title")).toEqual(results);
  });

  it("accepts numbered platforms and known topic spellings without bridging words or guessing game identities", () => {
    const item = {
      editionId: "2026-08-21-am", issueNumber: 1, date: "2026-08-21", period: "am", entryId: "story-1",
      titleEn: "Grand Theft Auto VI", titleKey: "grand-theft-auto-vi", headline: "开发者访谈",
      summary: "发布时间确认。", platforms: ["Nintendo Switch 2", "PS5"], region: "全球", factStatus: "official",
    } as const;
    const gta = { ...item, platforms: [...item.platforms] };
    const older = { ...gta, titleKey: "gta-6", titleEn: "GTA6" };
    const other = { ...gta, titleEn: "GTA Online", titleKey: "gta-online", platforms: ["Switch 20", "PS", "5"] };
    const entries = [gta, older, other];
    for (const term of ["Ｓｗｉｔｃｈ２", "Nintendo Switch2", "PS 5", "GTA6", "GTA 6", "gta-6", "GTA VI", "gtavi"]) {
      expect(searchArchiveEntries(entries, term), term).toEqual([gta, older]);
    }
    expect(searchArchiveEntries(entries, "GrandTheftAuto")).toEqual([]);
    expect(searchArchiveEntries(entries, "GTA5")).toEqual([]);
    expect(searchArchiveEntries(entries, "GTA V")).toEqual([]);
    expect(searchArchiveEntries([{ ...gta, titleKey: "another-game-vi" }], "AG VI")).toEqual([]);
    expect(searchArchiveEntries(entries, "gta-online")).toEqual([]);
  });
});
