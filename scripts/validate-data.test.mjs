import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { windowForEditionId } from "./lib/edition-window.mjs";

const archivePath = id => `archive/${id.slice(0, 4)}/${id.slice(5, 7)}/${id}.json`;
const validate = resolve("scripts/validate-data.mjs");

describe("archive validation in a disposable checkout", () => {
  let cwd, am, pm;
  const data = path => resolve(cwd, "public/data", path);
  const run = () => spawnSync(process.execPath, [validate], { cwd, encoding: "utf8" });
  const write = async (latest = JSON.stringify(pm)) => {
    // This morning edition was backfilled after the evening one.
    const editions = [pm, am].map(({ id, issueNumber, period, leadEntryId, archiveTitle }) =>
      ({ id, issueNumber, period, leadEntryId, archiveTitle, path: archivePath(id) }));
    await writeFile(data("manifest.json"), JSON.stringify({ schemaVersion: 1, latest: pm.id, editions }));
    await writeFile(data("latest.json"), latest);
    for (const item of [pm, am]) {
      const file = data(archivePath(item.id));
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, JSON.stringify(item));
    }
  };
  beforeEach(async () => {
    cwd = await mkdtemp(resolve(tmpdir(), "brief-validation-"));
    await mkdir(data("."), { recursive: true });
    [pm, am] = await Promise.all(["pm", "am"].map(async (period, index) => {
      const file = archivePath("2026-08-21-" + period);
      const body = JSON.parse(await readFile(resolve("public/data", file), "utf8"));
      const first = { ...body.entries[0], images: [], image_status: "unavailable", imageNote: "Fixture" };
      return { ...body, issueNumber: index + 1, entries: [first], leadEntryId: first.id, upcoming: [] };
    }));
  });
  afterEach(async () => { await rm(cwd, { recursive: true, force: true }); });

  it("compares the newest dated copy, distinguishing byte drift from changed content", async () => {
    await write();
    expect(run().status).toBe(0);
    await write(JSON.stringify(pm) + "\n");
    expect(run().stderr.trim()).toBe("- latest.json must be byte-identical to the latest archived edition");
    await write(JSON.stringify({ ...pm, issueNumber: 9 }));
    expect(run().stderr).toContain("latest.json must match the latest archived edition");
  });

  it("reports an unreadable latest archive once, with its original path", async () => {
    await write();
    await rm(data(archivePath(pm.id)));
    const result = run();
    expect(result.status).toBe(1);
    expect(result.stderr.trim().split("\n")).toHaveLength(1);
    expect(result.stderr).toContain(archivePath(pm.id) + ": ENOENT");
  });

  it("validates a parsed JSON null or false instead of treating it as an absent read", async () => {
    await write("null");
    await writeFile(data(archivePath(am.id)), "false");
    const result = run();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("latest.json: edition must be an object");
    expect(result.stderr).toContain(archivePath(am.id) + ": edition must be an object");
    expect(result.stderr).toContain("latest.json must be byte-identical");
  });

  it("rejects a rolled-over month or day, including invalid components in a multi-date row", async () => {
    const { title, sources } = am.entries[0];
    const row = { id: "game", title, source: sources[0], cover_status: "unavailable", coverNote: "Fixture" };
    am.upcoming = [{ ...row, date: "08.22／08.33" }];
    await write();
    expect(run().stderr).toContain("upcoming game: date must fall in the next-15-day window");
    for (const [issue, date, dates] of [[am, "2023-12-30", "12.31／01.01、01.02"], [pm, "2024-02-28", "02.29,03.01/03.02"]]) {
      Object.assign(issue, windowForEditionId(date + "-" + issue.period), { date });
      issue.entries[0].time_status = "date_only";
      issue.upcoming = [{ ...row, date: dates }];
    }
    await write();
    expect(run().status).toBe(0);
    am.upcoming[0].date = "13.01";
    pm.upcoming[0].date = "02.30";
    await write();
    const result = run();
    expect(result.status).toBe(1);
    for (const issue of [am, pm]) expect(result.stderr).toContain(archivePath(issue.id) + ": upcoming game: date must fall");
  });

  it("retains independent diagnostics when entry lists, sources and event fields are malformed", async () => {
    const entry = am.entries[0];
    am.entries = [null, { ...entry, fact_status: "official", sources: [null], images: {} },
      { ...entry, id: "second", fact_status: "multi_source_verified", sources: {}, entry_flags: {}, time_status: "verified" }];
    am.upcoming = [null];
    pm.entries = null;
    await write();
    const result = run();
    expect(result.status).toBe(1);
    expect(result.stderr).not.toContain("TypeError");
    for (const message of ["entries must be an array", "every entry needs an id", "source must be an object",
      "images must be an array", "needs a primary source", "invalid entry_flags", "needs two independent source hosts",
      "upcoming item must be an object"]) {
      expect(result.stderr).toContain(message);
    }
  });

  it("keeps media diagnostics in encounter order across batches, including the 500 KB boundary", async () => {
    const directory = "media/briefs/2026/08/" + pm.id;
    const file = name => resolve(cwd, "public", directory, name);
    await mkdir(file("folder.webp"), { recursive: true });
    await writeFile(file("ok.jpg"), Buffer.alloc(500 * 1024));
    await writeFile(file("large.png"), Buffer.alloc(500 * 1024 + 1));
    const missing = Array.from({ length: 20 }, (_, i) => "missing-" + i + ".avif");
    pm.entries[0].images = ["ok.jpg", "large.png", ...missing, "folder.webp"].map(name => ({ url: directory + "/" + name }));
    await write();
    const result = run();
    expect(result.status).toBe(1);
    const lines = result.stderr.trim().split("\n");
    expect(lines).toHaveLength(missing.length + 2);
    expect(lines[0]).toContain("media exceeds 500 KB");
    for (const [i, name] of missing.entries()) expect(lines[i + 1]).toContain("missing local media " + directory + "/" + name);
    expect(lines.at(-1)).toContain("media path is not a file");
  });
});
