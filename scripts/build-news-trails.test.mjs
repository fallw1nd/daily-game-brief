import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openNewsArchive } from "./lib/archive-news.mjs";
import { buildNewsTrails } from "./lib/news-trails.mjs";
import { readTrailStories } from "./lib/news-trail-reader.mjs";

const cli = resolve("scripts/build-news-trails.mjs");
const edition = {
  id: "2026-12-13-daily", date: "2026-12-13", leadEntryId: "game",
  entries: [{
    id: "game", title: { title_key: "game", title_en: "Game" }, headline: "新作定于12月18日发售",
    summary: "Publisher 公司发布。", fact_status: "official", sources: [{ url: "https://example.org" }],
  }],
};
const meta = { id: edition.id, date: edition.date, path: "archive/2026/12/2026-12-13-daily.json" };

describe("news trail CLI in a disposable checkout", () => {
  let cwd;
  const file = path => resolve(cwd, "public/data", path);
  const run = (...args) => execFileSync(process.execPath, [cli, ...args], { cwd, encoding: "utf8", stdio: "pipe" });
  const artifact = () => readFile(resolve(cwd, "artifacts/news-trails.json"), "utf8");
  beforeEach(async () => {
    cwd = await mkdtemp(resolve(tmpdir(), "brief-trail-"));
    await mkdir(file("archive/2026/12"), { recursive: true });
    await writeFile(file("manifest.json"), JSON.stringify({ editions: [meta] }));
    await writeFile(file(meta.path), JSON.stringify(edition));
  });
  afterEach(async () => { await rm(cwd, { recursive: true, force: true }); });

  it("only replaces one local file, leaving input and public index untouched even during historical queries", async () => {
    run();
    const first = await artifact();
    run();
    expect(await artifact()).toBe(first);
    expect(JSON.parse(first).items[0].checkDates).toEqual(["2026-12-18"]);
    expect(JSON.parse(run("--query", "publisher", "--evidence")).records[0].original.sources).toEqual(edition.entries[0].sources);
    expect(JSON.parse(run("--as-of=2026-12-12")).scanned).toBe(0);
    expect(JSON.parse(run("--as-of=2027-01-30", "--topic=game")).records[0]).toMatchObject({
      via: "archive", asReported: { dates: ["2026-12-18"] },
    });
    expect(JSON.parse(run("--week", "--evidence")).records).toHaveLength(1);
    expect(await artifact()).toBe(first);
    expect(await readdir(resolve(cwd, "artifacts"))).toEqual(["news-trails.json"]);
    expect((await readdir(file("."))).sort()).toEqual(["archive", "manifest.json"]);
    expect(await readFile(file(meta.path), "utf8")).toBe(JSON.stringify(edition));
  });

  it("reads only selected editions from a saved snapshot and refuses manifest or source drift", async () => {
    const old = { id: "2026-12-01-daily", date: "2026-12-01", path: "archive/2026/12/2026-12-01-daily.json" };
    await writeFile(file("manifest.json"), JSON.stringify({ editions: [old, meta] }));
    await writeFile(file(old.path), JSON.stringify({ ...old, entries: [] }));
    run();
    const saved = await artifact();
    await writeFile(file(old.path), "{");
    const archive = await openNewsArchive(file("."));
    const exact = await readTrailStories(archive, JSON.parse(saved), { edition: meta.id, entry: "game", evidence: true });
    expect(exact.records.map(row => row.trail.entryId)).toEqual(["game"]);
    await expect(readTrailStories(archive, JSON.parse(saved), { edition: old.id })).rejects.toThrow();
    const active = JSON.parse(run("--active", "--evidence"));
    expect(active.records.map(r => r.trail.entryId)).toEqual(["game"]);
    expect(active.records[0].original.headline).toBe(edition.entries[0].headline);
    expect(() => run("--active", "--week")).toThrow(/saved snapshot/);
    const revised = { ...edition, entries: [{ ...edition.entries[0], summary: "revised" }] };
    await writeFile(file(meta.path), JSON.stringify(revised));
    expect(() => run("--active")).toThrow(/Changed news/);
    await writeFile(file("manifest.json"), JSON.stringify({ editions: [meta] }));
    expect(() => run("--active")).toThrow(/Stale or invalid/);
    expect(await artifact()).toBe(saved);
  });

  it("rejects invalid dates, traversal, duplicate or unreadable records and leaves the previous result intact", async () => {
    run();
    const first = await artifact();
    expect(() => run("--as-of=2026-02-29")).toThrow(/Invalid news date/);
    expect(() => run("--week", "--from=2026-12-13")).toThrow(/full week/);
    await writeFile(file(meta.path), JSON.stringify({ ...edition, entries: [...edition.entries, ...edition.entries] }));
    expect(() => run()).toThrow(/duplicate story/);
    await writeFile(file(meta.path), "{");
    expect(() => run()).toThrow();
    // A corrupt future archive must not be opened at an earlier cutoff.
    expect(JSON.parse(run("--as-of=2026-12-12")).items).toEqual([]);
    await writeFile(file("manifest.json"), JSON.stringify({ editions: [{ ...meta, path: "../private.json" }] }));
    expect(() => run()).toThrow(/Invalid news edition/);
    expect(await artifact()).toBe(first);
    expect(await readdir(resolve(cwd, "artifacts"))).toEqual(["news-trails.json"]);
  });
});

it("replays the actual archive with a sparse release, separate milestones and a month-only lawsuit", async () => {
  const archive = await openNewsArchive();
  const early = await buildNewsTrails(archive, "2026-11-25");
  expect(early.items.find(i => i.topic === "欠番343")?.level).toBe("brief");
  expect(early.items.some(i => i.topic === "grand-theft-auto-vi" && i.level === "focus")).toBe(true);
  const late = await buildNewsTrails(archive, "2026-12-13");
  const records = (await readTrailStories(archive, late, { week: true, evidence: true })).records;
  expect(records.some(r => r.trail.topic === "palworld" && r.trail.checkDates?.includes("2026-12-15"))).toBe(true);
  expect(records.find(r => r.trail.entryId === "2026-11-24-daily-releases-2").trail)
    .toMatchObject({ checkDates: ["2026-12-17"], later: ["2027-01-28"] });
  expect(records.find(r => r.trail.topic === "valve-antitrust-class-action").trail)
    .toMatchObject({ later: ["2027-05"], factStatus: "media_report" });
  expect(records.some(r => r.trail.topic === "caladrius-2-dark-element" && r.trail.reviewDates?.includes("2026-12-10"))).toBe(false);
  expect(records.every(r => r.trail.factStatus === r.original.fact_status)).toBe(true);
});
