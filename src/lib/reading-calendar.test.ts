import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BriefEdition, BriefManifest, UpcomingEntry } from "../types";
import * as loader from "../data/briefLoader";
import { calendarDate, loadReadingCalendar } from "./reading-calendar";
import { calendarSnapshot, resolveCalendarFocus } from "./calendar-focus";
import { weekday } from "./calendar-dates";
import archive from "../../public/data/archive/2026/11/2026-11-11-daily.json";

vi.mock("../data/briefLoader", () => ({ loadArchivedEdition: vi.fn(), loadEnglishOverlay: vi.fn() }));
const records = (archive.upcoming as UpcomingEntry[]).filter((item) => item.title.title_key === "where-winds-meet");

describe("calendar release groups", () => {
  const focus = (rows: UpcomingEntry[], selectedIds: string[]) =>
    resolveCalendarFocus(rows, "a", "a", {
      version: 1,
      editionId: "a",
      status: "available",
      snapshot: calendarSnapshot(rows),
      selectedIds,
    });

  it("declines ambiguous IDs and partially selected platform groups", () => {
    expect(focus([records[0], records[0]], []).status).toBe("unavailable");
    for (const row of records) {
      const result = focus(records, [row.id]);
      expect(result.status).toBe("unavailable");
      expect(result.focusCards[0].variants).toEqual(records);
    }
    const result = focus(
      records,
      records.map((it) => it.id)
    );
    expect(result.status).toBe("available");
    expect(result.focusCards[0]).toBe(result.all[0]);
  });

  it("reads short dates as publication dates across the year boundary", () => {
    const date = calendarDate("01.01", "2026-12-31")!;
    expect(date).toBe("2027-01-01");
    expect(weekday(date)).toBe("周五");
    expect(weekday(date, true)).toBe("Fri");
    expect(calendarDate("08.27／08.28", "2026-08-20")).toBeUndefined();
  });
});

describe("carried calendar", () => {
  const edition = { ...archive, upcoming: [] } as BriefEdition;
  const previous = { ...edition, id: "2026-11-10-daily", date: "2026-11-10" };
  const manifest = { editions: [previous, { id: "2026-11-09-daily", date: "2026-11-09" }] } as unknown as BriefManifest;

  beforeEach(() => vi.resetAllMocks());

  it("returns an elapsed English calendar without fetching an unneeded translation or reviving a superseded date", async () => {
    vi.mocked(loader.loadArchivedEdition).mockResolvedValueOnce({
      ...previous,
      upcoming: [{ ...records[0], date: "11.11" }],
    });
    expect(await loadReadingCalendar(edition, manifest, true)).toEqual({
      items: [],
      sourceId: previous.id,
      sourceDate: previous.date,
    });
    expect(loader.loadArchivedEdition).toHaveBeenCalledTimes(1);
    expect(loader.loadEnglishOverlay).not.toHaveBeenCalled();
  });

  it("stops scanning older snapshots when a pending response outlives its edition", async () => {
    const request = new AbortController();
    vi.mocked(loader.loadArchivedEdition).mockImplementationOnce(async () => {
      request.abort();
      return previous;
    });
    await expect(loadReadingCalendar(edition, manifest, true, request.signal)).rejects.toMatchObject({ name: "AbortError" });
    expect(loader.loadArchivedEdition).toHaveBeenCalledTimes(1);
    expect(loader.loadEnglishOverlay).not.toHaveBeenCalled();
  });
});
