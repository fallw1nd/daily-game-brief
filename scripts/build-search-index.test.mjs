import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

let searchIndex, localeIndex;

beforeAll(async () => {
  const cwd = await mkdtemp(resolve(tmpdir(), "brief-index-"));
  const data = resolve(cwd, "public/data");
  const read = async path => JSON.parse(await readFile(path, "utf8"));
  const run = name => execFileSync(process.execPath, [resolve("scripts", name)], { cwd, stdio: "pipe" });
  try {
    // Only public data is needed. No publisher configuration or previous indexes.
    const archive = "archive/2026/08";
    const locales = "locales/en/" + archive;
    const statuses = "locales/en/status/2026/08";
    for (const dir of [archive, locales, statuses]) await mkdir(resolve(data, dir), { recursive: true });
    // A late backfill must not displace the newest issue in either index.
    const ids = ["2026-08-22-pm", "2026-08-22-am", "2026-08-21-am", "2026-08-23-am", "2026-08-23-pm", "2026-08-21-pm"];
    const editions = ids.map(id => ({ id, path: archive + "/" + id + ".json" }));
    await writeFile(resolve(data, "manifest.json"), JSON.stringify({ updatedAt: "now", latest: "2026-08-23-pm", editions }));
    for (const { id, path } of editions) {
      await copyFile(resolve("public/data", path), resolve(data, path));
      const target = resolve(data, locales, id + ".json");
      const overlay = await read(resolve("public/data", locales, id + ".json"));
      if (id === "2026-08-22-am") continue;
      if (id === "2026-08-21-am") overlay.factsDigest = "sha256:" + "0".repeat(64);
      if (id === "2026-08-23-am") {
        const status = { schemaVersion: 1, locale: "en", editionId: id, factsDigest: overlay.factsDigest,
          reasonCode: "editorial-overlay-missing", summary: "Unavailable", observedAt: "earlier" };
        await writeFile(resolve(data, statuses, id + ".json"), JSON.stringify(status));
        continue;
      }
      await writeFile(target, id === "2026-08-23-pm" ? "{" : JSON.stringify(overlay));
    }
    run("build-search-index.mjs");
    run("build-locale-index.mjs");
    searchIndex = await read(resolve(data, "search-index.json"));
    localeIndex = await read(resolve(data, "locales/en/index.json"));
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});

describe("search index v2", () => {
  it("includes English copy only when a validated English Overlay exists", () => {
    expect(searchIndex.schemaVersion).toBe(2);
    expect(Array.isArray(searchIndex.items)).toBe(true);
    const item = searchIndex.items.find((entry) => entry.entryId === "2026-08-21-pm-news-0");
    expect(item.availableLocales).toEqual(["zh-CN", "en"]);
    expect(item.copy["zh-CN"].headline).toBeTruthy();
    expect(item.copy.en?.headline).toBeTruthy();
    expect(item.copy.en?.summary).toBeTruthy();
  });

  it("preserves true tracking flags for archive search results", () => {
    const tracked = searchIndex.items.find((entry) => entry.entryId === "2026-08-22-pm-observations-0");
    expect(tracked?.tracking).toBe(true);
  });

  it("keeps stale, absent and unreadable English out of search and preserves each reason", () => {
    const byId = new Map(localeIndex.editions.map(item => [item.editionId, item]));
    expect(byId.get("2026-08-21-am").reasonCode).toBe("overlay-stale");
    expect(byId.get("2026-08-22-am").reasonCode).toBe("overlay-missing");
    expect(byId.get("2026-08-23-am")).toMatchObject({ reasonCode: "editorial-overlay-missing", observedAt: "earlier" });
    expect(byId.get("2026-08-23-pm")).toMatchObject({ reasonCode: "overlay-invalid-json", observedAt: "now" });
    for (const item of searchIndex.items) {
      const available = byId.get(item.editionId).status === "available";
      expect(item.availableLocales).toEqual(available ? ["zh-CN", "en"] : ["zh-CN"]);
      expect(!!item.copy.en).toBe(available);
    }
  });

  it("uses edition dates for search and the latest translation, preserving manifest order in the locale index", () => {
    const ids = localeIndex.editions.map(item => item.editionId);
    expect(ids[0]).toBe("2026-08-22-pm");
    expect(localeIndex.latestAvailableEditionId).toBe("2026-08-22-pm");
    expect([...new Set(searchIndex.items.map(item => item.editionId))]).toEqual([...ids].sort().reverse());
  });

  it("keeps false tracking explicit and stable in v2", () => {
    const untracked = searchIndex.items.find((entry) => entry.entryId === "2026-08-21-pm-news-0");
    expect(untracked?.tracking).toBe(false);
  });
});
