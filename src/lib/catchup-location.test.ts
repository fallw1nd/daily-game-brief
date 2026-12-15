import { describe, expect, it } from "vitest";
import { catchupEntryHref, catchupExitHref, catchupLanguageHref, catchupLocationRange, catchupShareUrl, catchupTopicHref, readCatchupLocation, writeCatchupLocation } from "./catchup-location";

describe("catch-up location", () => {
  it("requests recent coverage on fresh visits without reordering saved or shared timelines", () => {
    const site = "https://example.org/";
    const entry = (query: string) => new URL(catchupEntryHref(query), site).searchParams;
    const daily = entry("?lang=en&edition=original&q=Steam");
    expect(daily.get("cuOrder")).toBe("latest");
    expect(daily.get("q")).toBe("Steam");
    expect(entry("?catchup=1").has("cuOrder")).toBe(false);
    expect(entry("?cuTopic=gta-6&cuLimit=24").has("cuOrder")).toBe(false);
    const related = new URL(catchupTopicHref("gta-6", "original", false), site);
    expect(related.searchParams.get("cuOrder")).toBe("latest");
    const target = new URL(catchupEntryHref("?q=Steam", related), site);
    expect(readCatchupLocation(target.search)).toMatchObject({ days: "all", topic: "grand-theft-auto-vi", order: "latest" });
    expect(catchupExitHref(daily.toString(), "content")).not.toContain("cuOrder");
  });
  it("keeps archive context but retires topic filters in an independent reader link", () => {
    const search = "?view=reading&edition=2026-11-07-daily&lang=en&q=007&results=24&catchup=1&cuDays=custom&cuFrom=2026-11-01&cuTo=2026-11-07&cuTopic=gta-6&cuLimit=36";
    const original = new URLSearchParams(search);
    for (const key of ["catchup", "cuDays", "cuFrom", "cuTo", "cuTopic", "cuLimit"]) original.delete(key);
    for (const anchor of ["content", "upcoming", "archive"]) {
      const target = new URL(catchupExitHref(search, anchor), "https://example.com");
      expect(target.pathname).toBe("/daily-game-brief/");
      expect(target.searchParams.toString()).toBe(original.toString());
      expect(target.hash).toBe(`#${anchor}`);
    }
    expect(catchupExitHref("?catchup=1", "archive")).toBe("/daily-game-brief/#archive");
  });
  it("limits related-story navigation to topic keys while preserving the host edition", () => {
    const related = new URL("https://example.com/?edition=other&cuDays=all&cuTopic=gta-6&private=private");
    const dest = new URL(catchupEntryHref("?edition=original&q=007&cuLimit=12&cuFrom=old", related), related);
    expect(Object.fromEntries(dest.searchParams)).toEqual({ edition: "original", q: "007", catchup: "1", cuDays: "all", cuTopic: "gta-6" });
    expect(dest.hash).toBe("#catchup");
  });
  it("uses the report language for the dossier without losing the reader's archive filters", () => {
    const story = new URL("https://example.org/?view=reading&cuDays=all&cuTopic=steam-next-fest");
    const destination = new URL(catchupEntryHref("?lang=en&month=2026-11", story), story);
    expect(destination.searchParams.has("lang")).toBe(false);
    expect(destination.searchParams.get("month")).toBe("2026-11");
    story.searchParams.set("lang", "en");
    const translated = new URL(catchupEntryHref("", story), story);
    expect(translated.searchParams.get("lang")).toBe("en");
  });
  it("safely parses absent and malformed pagination and presets", () => {
    expect(readCatchupLocation("")).toEqual({ days: 7, start: "", end: "", topic: "", limit: 12 });
    for (const limit of ["NaN", "Infinity", "-1", "12.5", "0"]) expect(readCatchupLocation(`?cuLimit=${limit}&cuDays=bad`).limit).toBe(12);
    expect(readCatchupLocation("?cuLimit=9999999999").limit).toBe(1200);
    expect(readCatchupLocation("?cuDays=30&cuTopic=game%26company&cuLimit=24")).toMatchObject({ days: 30, topic: "game&company", limit: 24 });
  });
  it("pins shared presets and full coverage while leaving fresh presets current", () => {
    const range = (query: string) => catchupLocationRange(readCatchupLocation(query), "2026-08-01", "2026-11-07");
    expect(range("")).toEqual({ start: "2026-11-01", end: "2026-11-07" });
    expect(range("?cuTo=2026-11-01")).toEqual({ start: "2026-10-26", end: "2026-11-01" });
    expect(range("?cuDays=all")).toEqual({ start: "2026-08-01", end: "2026-11-07" });
    expect(range("?cuDays=all&cuFrom=2026-09-01&cuTo=2026-10-01")).toEqual({ start: "2026-09-01", end: "2026-10-01" });
    expect(range("?cuDays=custom&cuFrom=2026-99-01")).toEqual({ start: "2026-99-01", end: "" });
    expect(range("?cuTo=2026-99-01")).toEqual(range(""));
  });
  it("round trips dates, exact identity and limit without losing other reader state", () => {
    const original = new URL("https://example.com/daily-game-brief/?edition=old&lang=en&q=test&results=24#archive");
    const location = { days: "custom" as const, start: "2026-09-01", end: "2026-10-01", topic: "title:alpha & β", limit: 36 };
    const next = writeCatchupLocation(original, location);
    expect(readCatchupLocation(next.search)).toEqual(location);
    expect(next.searchParams.get("q")).toBe("test");
    expect(next.searchParams.get("edition")).toBe("old");
    expect(next.searchParams.get("lang")).toBe("en");
    expect(next.hash).toBe("#catchup");
    expect(original.hash).toBe("#archive");
    const reset = writeCatchupLocation(next, { ...location, topic: "", limit: 12 });
    expect(reset.searchParams.has("cuTopic")).toBe(false);
    expect(reset.searchParams.has("cuLimit")).toBe(false);
  });
  it("links story topics and language changes without fuzzy names or lost filters", () => {
    const href = catchupTopicHref("studio:a/b & c", "2026-11-07-daily", false);
    const params = new URL(href, "https://example.com").searchParams;
    expect(params.get("cuTopic")).toBe("studio:a/b & c");
    expect(params.get("cuDays")).toBe("all");
    expect(params.get("edition")).toBe("2026-11-07-daily");
    const switched = new URL(catchupLanguageHref(params.toString(), true), "https://example.com");
    expect(switched.searchParams.get("cuTopic")).toBe("studio:a/b & c");
    expect(switched.searchParams.get("lang")).toBe("en");
    expect(new URL(catchupLanguageHref(switched.search, false), "https://example.com").searchParams.has("lang")).toBe(false);
  });
});


it.each([
  ["gta-6", "grand-theft-auto-vi"],
  ["phantom blade zero", "phantom-blade-zero"],
  ["steam-4115450", "phantom-blade-zero"],
  ["from the anime to the game free", "cyberpunk-2077"],
].flatMap(([alias, canonical]) => [false, true].map(english => ({ alias, canonical, english }))))("keeps old $alias links, copy links and language switches on the same identity (English=$english)", ({ alias, canonical, english }) => {
  const old = new URL("https://example.com/daily-game-brief/?catchup=1&edition=2026-11-07-daily&cuDays=custom&cuFrom=2026-11-06&cuTo=2026-11-07&cuLimit=24#catchup");
  old.searchParams.set("cuTopic", alias);
  const location = readCatchupLocation(old.search);
  expect(location).toEqual({ days: "custom", start: "2026-11-06", end: "2026-11-07", topic: canonical, limit: 24 });
  const copy = writeCatchupLocation(old, { ...location, topic: alias });
  expect(copy.searchParams.get("cuTopic")).toBe(canonical);
  expect(readCatchupLocation(copy.search)).toEqual(location);
  const switched = new URL(catchupLanguageHref(old.search, english), old);
  expect(switched.searchParams.get("cuTopic")).toBe(canonical);
  expect(readCatchupLocation(switched.search)).toEqual(location);
  const href = new URL(catchupTopicHref(alias, "2026-11-07-daily", english), old);
  expect(href.searchParams.get("cuTopic")).toBe(canonical);
  expect(href.searchParams.get("edition")).toBe("2026-11-07-daily");
  expect(href.searchParams.get("lang")).toBe(english ? "en" : null);
});

it("recovers pages beyond the old ceiling once today's index is known, without trusting arbitrary URL counts", () => {
  expect(readCatchupLocation("?cuLimit=1212", 1453).limit).toBe(1212);
  expect(readCatchupLocation("?cuLimit=999999", 1453).limit).toBe(1464);
  expect(readCatchupLocation("?cuLimit=0x30", 1453).limit).toBe(12);
  expect(readCatchupLocation("?cuLimit=1e3").limit).toBe(12);
});

it("shares only the reading context and selected window, retaining local search state on this device", () => {
  const current = new URL("https://example.test/?edition=old&view=reading&lang=en&q=local&month=2026-08&private=other&cuTopic=gta-6#catchup");
  const location = { ...readCatchupLocation(current.search), start: "2026-11-01", end: "2026-11-07", order: "latest" as const };
  const copied = catchupShareUrl(current, location);
  expect(readCatchupLocation(copied.search)).toEqual(location);
  expect([...copied.searchParams.keys()]).toEqual(["view", "edition", "lang", "catchup", "cuDays", "cuFrom", "cuTo", "cuTopic", "cuOrder"]);
  expect(copied.hash).toBe("#catchup");
  expect(current.searchParams.get("q")).toBe("local");
  expect(writeCatchupLocation(current, location).searchParams.get("month")).toBe("2026-08");
  expect(writeCatchupLocation(copied, { ...location, order: undefined }).searchParams.has("cuOrder")).toBe(false);
  expect(readCatchupLocation("?cuOrder=unsupported").order).toBeUndefined();
});
