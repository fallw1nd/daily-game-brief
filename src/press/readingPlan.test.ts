import { describe, expect, it } from "vitest";
import { edition } from "../data/brief";
import type { BriefEdition, BriefEntry, SectionKey } from "../types";
import { readingPlan } from "./readingPlan";

const item = (id: string, section: SectionKey, showcaseBrief = false): BriefEntry => ({
  ...edition.entries[0],
  id,
  section,
  showcaseBrief,
});
const event = (id: string, ids: string[]): NonNullable<BriefEdition["showcases"]>[number] => ({
  id,
  title: id,
  titleEn: id,
  status: "complete",
  entryIds: ids,
  total: ids.length,
  covered: ids.length,
});

describe("edition reading order", () => {
  it("uses the editorial lead and the first placement of a showcase brief only", () => {
    const entries = [
      item("announced", "industry", true),
      item("news", "news"),
      item("lead", "focus", true),
      item("office", "industry"),
      item("release", "news", true),
      item("unplaced", "news", true),
    ];
    const result = readingPlan({
      ...edition,
      entries,
      leadEntryId: "lead",
      showcases: [
        event("morning", ["lead", "announced", "announced", "missing", "office"]),
        event("evening", ["announced", "release", "news"]),
      ],
    });
    expect(result.lead).toBe(entries[2]);
    expect(result.showcases.map(({ rows }) => rows.map(({ entry, full }) => [entry.id, full]))).toEqual([
      [
        ["lead", false],
        ["announced", true],
        ["office", false],
      ],
      [
        ["announced", false],
        ["release", true],
        ["news", false],
      ],
    ]);
    // The first entry in industry belongs to an event, but its department
    // still precedes news. Unplaced briefs remain readable in their department.
    expect(result.sections.map(({ id }) => id)).toEqual(["industry", "news"]);
    expect(result.stories.map(({ id }) => id)).toEqual(["lead", "office", "news", "unplaced", "announced", "release"]);
    expect(result.positions.size).toBe(entries.length);
    result.stories.forEach((entry, i) => expect(result.positions.get(entry.id)).toBe(i));
    expect(entries[0].id).toBe("announced");
  });

  it("does not alias an editorial section to the calendar or a page heading", () => {
    const entries = [item("first", "focus"), item("second", "focus"), item("later", "upcoming")];
    const plan = readingPlan({ ...edition, entries, leadEntryId: "missing" });
    expect(plan.lead).toBe(entries[0]);
    expect(plan.sections.map(({ id }) => id)).toEqual(["focus-news", "release-news"]);
    expect(plan.stories).toEqual(entries);
  });

  it("has no phantom story during loading or in a calendar-only edition", () => {
    for (const result of [readingPlan(), readingPlan({ ...edition, entries: [] })]) {
      expect(result.lead).toBeUndefined();
      expect(result.stories).toHaveLength(0);
      expect(result.positions.size).toBe(0);
    }
  });
});
