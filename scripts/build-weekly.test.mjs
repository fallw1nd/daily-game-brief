import { execFile } from "node:child_process";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { offsetDay } from "./lib/weekly-material.mjs";
import { openNewsArchive } from "./lib/archive-news.mjs";
import { publishedWeeks } from "./lib/weekly-publication.mjs";

const cli = resolve("scripts/build-weekly.mjs");
const run = promisify(execFile);
const draft = "artifacts/weekly/draft.json";
const target = "weekly/editions/2026-12-13.json";
let cwd;
const path = name => resolve(cwd, name);
const read = async name => JSON.parse(await readFile(path(name), "utf8"));
const write = async (name, json) => writeFile(path(name), JSON.stringify(json));
const command = (args = [], simulated = false) =>
  run(process.execPath, ["--import", "./fake-provider.mjs", cli, ...args], {
    cwd, env: { OPENAI_API_KEY: simulated ? "fake-only" : "", WEEKLY_OPENAI_MODEL: simulated ? "fake" : "" },
  });

beforeEach(async () => {
  cwd = await mkdtemp(resolve(tmpdir(), "weekly-check-"));
  await mkdir(path("public/data/archive/2026/12"), { recursive: true });
  const editions = [];
  for (let i = 0; i < 7; i++) {
    const date = offsetDay("2026-12-13", -i);
    const id = date + "-daily";
    const name = "archive/2026/12/" + id + ".json";
    const row = {
      id: "story-" + i, title: { title_key: "test-" + i }, headline: "游戏新作发布开发演示",
      section: "news", summary: "开发团队公布了主机版演示。", fact_status: "official", time_status: "date_only",
      sources: [{ url: "https://example.test/news/" + i, kind: "primary" }],
    };
    // Keep the titles of each independent event distinct.
    row.headline += " · " + i;
    await write("public/data/" + name, { id, date, entries: [row], leadEntryId: row.id });
    editions.push({ id, path: name, date });
  }
  await write("public/data/manifest.json", { editions });
  // Child processes have no network path to a provider and inherit no API settings.
  await writeFile(path("fake-provider.mjs"), [
    'import { appendFile, readFile } from "node:fs/promises";',
    'globalThis.fetch = async () => {',
    '  await appendFile("calls.txt", "call\\n");',
    '  await new Promise(resolve => setTimeout(resolve, 150));',
    '  if (await readFile("fail", "utf8").catch(() => false)) return new Response("", { status: 503 });',
    '  const body = "开发团队公布了主机版演示。";',
    '  const draft = { highlights: [{ title: "新作公布演示", body, unknown: "", refs: ["story-0"] }],',
    '    schedule: [], forecasts: [], reviews: [], excerpts: [{ ref: "story-0", quote: body }] };',
    '  return Response.json({ status: "completed", output: [{ type: "message",',
    '    content: [{ type: "output_text", text: JSON.stringify(draft) }] }] });',
    '};',
  ].join("\n"));
});
afterEach(async () => { await rm(cwd, { recursive: true, force: true }); });

describe("local weekly command", () => {
  it("separates an editor's supplied draft from a provider response and disables stale approval after a failure", async () => {
    const body = "开发团队公布了主机版演示。";
    const input = { end: "2026-12-13", highlights: [{ title: "新作公布演示", body, unknown: "", refs: ["story-0"] }],
      schedule: [], forecasts: [], reviews: [], excerpts: [{ ref: "story-0", quote: body }] };
    await write("copy.json", input);
    await command(["--editorial=copy.json"]);
    const sample = await read(draft);
    expect(sample.mode).toBe("editorial");
    expect(sample.sources["story-0"].excerpt).toBe(body);
    await write("copy.json", { ...input, excerpts: [{ ref: "story-0", quote: "没有这条原文。" }] });
    await expect(command(["--editorial=copy.json"])).rejects.toThrow("Invalid weekly excerpt");
    await expect(command(["--approve"])).rejects.toThrow("Missing artifacts");
    expect(await read("artifacts/weekly/previous-draft.json")).toEqual(sample);
    await expect(readFile(path("calls.txt"))).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("includes only regular issues and appends a no-key digest only after the next full week", async () => {
    const view = async () => {
      const warnings = [];
      const issues = await publishedWeeks(await openNewsArchive(path("public/data")), path("weekly/editions"), w => warnings.push(w));
      return { issues, warnings };
    };
    expect((await view()).issues.size).toBe(0);
    await command(["--save"]);
    const manifest = await read("public/data/manifest.json");
    const news = await read("public/data/" + manifest.editions[0].path);
    const saveNextDay = async i => {
      const date = offsetDay("2026-12-13", i);
      const id = date + "-daily";
      const name = "archive/2026/12/" + id + ".json";
      const item = { ...news.entries[0], id: "next-" + i, headline: "主机版新作公布演示" + i };
      await write("public/data/" + name, { ...news, id, date, entries: [item] });
      manifest.editions.push({ id, date, path: name });
      await write("public/data/manifest.json", manifest);
    };
    for (let i = 2; i <= 7; i++) await saveNextDay(i);
    const incomplete = await view();
    expect(incomplete.issues.size).toBe(1);
    expect(incomplete.warnings[0]).toContain("Incomplete week");
    await saveNextDay(1);
    const complete = await view();
    expect(complete.warnings).toEqual([]);
    expect(complete.issues.get("2026-12-20")).toMatchObject({ mode: "extract", forecasts: [], storyCount: 7 });
    expect(await readdir(path("weekly/editions"))).toEqual(["2026-12-13.json"]);
    await expect(readFile(path("calls.txt"))).rejects.toMatchObject({ code: "ENOENT" });
    const approved = await read(target);
    await write(target, { ...approved, mode: "pilot" });
    expect((await view()).issues.size).toBe(0);
    approved.sources["story-0"].links[0].url = "https://swapped.example/";
    await write(target, approved);
    expect((await view()).warnings[0]).toContain("does not match");
  });

  it("prepares a private packet, previews offline and approves the exact draft without making a request", async () => {
    const { stdout } = await command(["--packet"]);
    expect(JSON.parse(stdout).reports).toHaveLength(7);
    await expect(read(draft)).rejects.toMatchObject({ code: "ENOENT" });
    await command();
    const { reviewHash, ...prepared } = await read(draft);
    expect(reviewHash).toMatch(/^[0-9a-f]{64}$/);
    expect(prepared.mode).toBe("extract");
    expect(prepared.forecasts).toEqual([]);
    await expect(read(target)).rejects.toMatchObject({ code: "ENOENT" });
    await command(["--approve"]);
    expect(await read(target)).toEqual(prepared);
    expect((await command(["--ai", "--save"])).stdout).toContain("No request sent");
    expect(await readdir(path("weekly/editions"))).toEqual(["2026-12-13.json"]);
    await expect(readFile(path("calls.txt"))).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("prevents accidental approval of a changed draft or a changed cited archive", async () => {
    await command();
    const content = await read(draft);
    await write(draft, { ...content, storyCount: 999 });
    await expect(command(["--approve"])).rejects.toThrow("Draft or source material changed");
    await write(draft, content);
    const name = "public/data/archive/2026/12/2026-12-13-daily.json";
    const edition = await read(name);
    edition.entries[0].summary += "更正。";
    await write(name, edition);
    await expect(command(["--approve"])).rejects.toThrow("Draft or source material changed");
    await expect(read(target)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("makes at most one simulated call for concurrent saves, fails atomically and permits a new explicit retry", async () => {
    const args = ["--ai", "--save"];
    const results = await Promise.allSettled([command(args, true), command(args, true)]);
    expect(results.some(result => result.status === "fulfilled")).toBe(true);
    for (const result of results) if (result.status === "rejected") expect(result.reason.message).toContain("locked");
    const calls = () => readFile(path("calls.txt"), "utf8");
    expect(await calls()).toBe("call\n");
    const original = await read(target);
    expect(original.mode).toBe("ai");
    expect(JSON.stringify(original)).not.toContain("fake-only");
    await writeFile(path("fail"), "yes");
    await expect(command([...args, "--replace"], true)).rejects.toThrow("HTTP 503");
    expect(await calls()).toBe("call\ncall\n");
    expect(await read(target)).toEqual(original);
    expect(await readdir(path("artifacts/weekly"))).toEqual([]);
    await writeFile(path("fail"), "");
    expect((await command(["--ai"], true)).stdout).toContain("No request sent");
    await command(["--ai", "--regenerate"], true);
    await command(["--approve", "--replace"]);
    expect(await calls()).toBe("call\ncall\ncall\n");
    expect(await readdir(path("weekly/editions"))).toEqual(["2026-12-13.json"]);
  }, 15000);

  it("reuses an AI preview without charging a second time unless explicitly regenerated", async () => {
    await command(["--ai"], true);
    const original = await read(draft);
    for (const args of [["--ai"], ["--ai", "--save"]]) {
      expect((await command(args, true)).stdout).toContain("No request sent");
    }
    expect(await read(draft)).toEqual(original);
    await expect(read(target)).rejects.toMatchObject({ code: "ENOENT" });
    expect(await readFile(path("calls.txt"), "utf8")).toBe("call\n");
    await command(["--ai", "--regenerate"], true);
    await command(["--approve"]);
    expect(await readFile(path("calls.txt"), "utf8")).toBe("call\ncall\n");
    await expect(command(["--ai", "--save", "--regenerate"], true)).rejects.toThrow("Only an --ai preview");
  }, 15000);

  it("rejects missing credentials and invalid flags without writing an issue or leaving a stale lock", async () => {
    await expect(command(["--ai"])).rejects.toThrow("OPENAI_API_KEY");
    await expect(command(["--replace"])).rejects.toThrow("Only --save");
    await expect(command(["--ai", "--packet"])).rejects.toThrow("Choose");
    await expect(command(["--approve"])).rejects.toThrow("Missing artifacts");
    expect(await readdir(path("artifacts/weekly"))).toEqual([]);
    await expect(read(target)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("keeps the pilot series separate and protects issues already cited by the following week", async () => {
    await command();
    const sample = await read(draft);
    await write("input.json", sample);
    await command(["--pilot=input.json", "--save"]);
    expect((await read("weekly/pilots/2026-12-13.json")).mode).toBe("pilot");
    await expect(read(target)).rejects.toMatchObject({ code: "ENOENT" });
    await command(["--save"]);
    await write("weekly/editions/2026-12-20.json", { end: "2026-12-20" });
    await expect(command(["--save", "--replace"])).rejects.toThrow("following issue");
    expect((await read(target)).mode).toBe("extract");
  });

  it("does not backfill a missing issue behind an existing successor, even via approval", async () => {
    await mkdir(path("weekly/editions"), { recursive: true });
    await write("weekly/editions/2026-12-20.json", { end: "2026-12-20" });
    await expect(command(["--ai", "--save"], true)).rejects.toThrow("following issue");
    await expect(readFile(path("calls.txt"))).rejects.toMatchObject({ code: "ENOENT" });
    await command();
    await expect(command(["--approve"])).rejects.toThrow("following issue");
    await expect(command(["--approve", "--replace"])).rejects.toThrow("following issue");
    await expect(read(target)).rejects.toMatchObject({ code: "ENOENT" });
    expect(await read("weekly/editions/2026-12-20.json")).toEqual({ end: "2026-12-20" });
  });
});
