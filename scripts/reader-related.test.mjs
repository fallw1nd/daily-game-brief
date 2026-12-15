import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { readerRelated, relatedTopics } from "./lib/reader-related.mjs";

function item(entryId, titleKey, translated = true) {
  const copy = { headline: "Archived headline", summary: "Archived summary" };
  return {
    editionId: "2026-08-21-am",
    issue: 1,
    date: "2026-08-21",
    period: "am",
    entryId,
    titleKey,
    titleEn: "A shared name",
    platforms: [],
    region: "Global",
    factStatus: "media_report",
    availableLocales: translated ? ["zh-CN", "en"] : ["zh-CN"],
    copy: { "zh-CN": copy, ...(translated ? { en: copy } : {}) },
  };
}

describe("reader related reporting", () => {
  it("groups reviewed aliases by distinct story and uses only published translations", () => {
    const repeated = item("one", "one-off");
    const payload = {
      schemaVersion: 2,
      items: [
        repeated,
        repeated,
        item("two", "same-name-other-key"),
        item("three", "gta-6"),
        item("four", "grand-theft-auto-vi"),
        item("five", "local-only"),
        item("six", "local-only", false),
      ],
    };
    expect(relatedTopics(payload)).toEqual({ english: ["grand-theft-auto-vi"], chineseOnly: ["local-only"] });
    expect(payload.items[3].titleKey).toBe("gta-6");
  });

  it("loads an independent public directory and emits no article text or singletons", async () => {
    const dir = await mkdtemp(join(tmpdir(), "reader-related-"));
    try {
      const plugin = readerRelated();
      plugin.configResolved({ publicDir: dir });
      const id = plugin.resolveId("virtual:reader-related");
      const addWatchFile = vi.fn();
      const load = () => plugin.load.call({ addWatchFile }, id);
      const file = join(dir, "data/search-index.json");
      expect(await load()).toContain("new Set([])");
      await mkdir(join(dir, "data"));
      await writeFile(
        file,
        JSON.stringify({ schemaVersion: 2, items: [item("one", "single"), item("two", "series"), item("three", "series")] })
      );
      const code = await load();
      expect(addWatchFile).toHaveBeenCalledWith(file);
      expect(code).toContain('"series"');
      expect(code).not.toContain("Archived");
      expect(code).not.toContain("single");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
