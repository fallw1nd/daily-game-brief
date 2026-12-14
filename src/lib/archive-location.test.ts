import { describe, expect, it } from "vitest";
import { readArchiveFilters, writeArchiveFilters } from "./archive-location";

describe("archive URLs", () => {
  it("keeps existing search links and ignores invalid months and limits", () => {
    expect(readArchiveFilters("?q=Steam&results=24")).toEqual({ query: "Steam", resultLimit: 24, editionLimit: 6, month: "" });
    for (const value of ["2026-00", "2026-13", "2026-9", "2026", "not-a-month"]) {
      expect(readArchiveFilters(`?month=${value}&editions=6.7&results=Infinity`)).toEqual({
        query: "", month: "", editionLimit: 6, resultLimit: 12,
      });
    }
  });

  it("round-trips a month and both list lengths without clobbering other reader settings", () => {
    const url = new URL("https://example.org/?edition=2026-08-31-daily&lang=en&cuDays=30#content");
    const filters = { query: "A + B & C", month: "2026-08", editionLimit: 18, resultLimit: 24 };
    const updated = writeArchiveFilters(url, filters);
    expect(readArchiveFilters(updated.search)).toEqual(filters);
    expect(updated.hash).toBe("#archive");
    expect(url.hash).toBe("#content");
    const cleared = writeArchiveFilters(updated, { ...filters, query: " ", month: "", editionLimit: 6 });
    expect(cleared.search).toBe(url.search);
  });
});

it("does not interpret a malformed month, hexadecimal or exponential page counts as an archive choice", () => {
  expect(readArchiveFilters("?month=0000-01&editions=0x20&results=1e2&q=Steam")).toEqual({
    month: "", editionLimit: 6, resultLimit: 12, query: "Steam",
  });
});
