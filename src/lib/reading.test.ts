import { describe, expect, it } from "vitest";
import { readingLanguageHref } from "./reading";

describe("changing the daily reader language", () => {
  const link = (source: URL, target?: string) => new URL(readingLanguageHref(source, target, false), source);

  it.each(["#outlook-2026-12-13", "#outlook", "#archive", "#upcoming", "#content", "#catchup"])(
    "recovers from malformed edition IDs while retaining %s and filters", hash => {
      const source = new URL(`https://example.org/?lang=en&edition=..%2Flatest&q=Steam&month=2026-12&results=24${hash}`);
      const url = link(source, "../latest");
      expect(url.hash).toBe(hash);
      expect(url.searchParams.has("lang")).toBe(false);
      expect(url.searchParams.has("edition")).toBe(false);
      expect(Object.fromEntries(url.searchParams)).toEqual({ view: "reading", q: "Steam", month: "2026-12", results: "24" });
      expect(source.searchParams.get("edition")).toBe("../latest");
    },
  );

  it("keeps the exact encoded story only on its own edition", () => {
    const source = new URL("https://example.org/?lang=en&edition=2026-08-21-am#%E8%AF%81%E6%8D%AE%252F");
    expect(link(source, "2026-08-21-am").hash).toBe(source.hash);
    expect(link(source, "2026-08-21-pm").hash).toBe("");
    source.searchParams.set("edition", "2026-02-30-daily");
    expect(link(source).hash).toBe("");
    expect(link(source).searchParams.has("edition")).toBe(false);
    source.searchParams.delete("edition");
    expect(link(source, "2026-08-21-am").hash).toBe(source.hash);
  });
});
