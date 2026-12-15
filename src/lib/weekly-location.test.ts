import { describe, expect, it } from "vitest";
import { weeklyHref, withArchiveFilters } from "./weekly-location";

describe("weekly reader links", () => {
  it("puts archive filters before a deep link without recoding its fragment or leaking unrelated options", () => {
    const filters = new URLSearchParams("results=24&month=2026-11&q=Q%23+%26+A&edition=old&backLang=en&foo=9&editions=2");
    expect(withArchiveFilters("/?view=reading&edition=current#%70%32", filters)).toBe(
      "/?view=reading&edition=current&q=Q%23+%26+A&month=2026-11&editions=2&results=24#%70%32"
    );
    expect(withArchiveFilters("/#upcoming", filters)).toBe("/?q=Q%23+%26+A&month=2026-11&editions=2&results=24#upcoming");
    expect(weeklyHref("latest", "current", true, "/", filters)).toBe(
      "/?weekly=latest&edition=current&backLang=en&q=Q%23+%26+A&month=2026-11&editions=2&results=24"
    );
    expect(withArchiveFilters("/#upcoming", new URLSearchParams("q=&lang=en"))).toBe("/#upcoming");
  });
});
