import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { assetKey } from "../src/lib/locale-projection.js";
import { readerThumbnails } from "./lib/reader-thumbnails.mjs";

const directories = [];
afterEach(async () => {
  for (const dir of directories.splice(0)) await rm(dir, { recursive: true, force: true });
});

const path = "media/briefs/2026/12/2026-12-10-daily/";
const entry = (id, url = path + id + ".png") => ({ id, images: [{ kind: "editorial", url }] });
const image = (width) =>
  sharp({ create: { width, height: width / 2, channels: 3, background: "#ad4716" } })
    .png()
    .toBuffer();

async function setup() {
  const dir = await mkdtemp(join(tmpdir(), "brief-thumb-"));
  directories.push(dir);
  await mkdir(join(dir, path), { recursive: true });
  await mkdir(join(dir, "data/archive/2026/12"), { recursive: true });
  const plugin = readerThumbnails();
  plugin.configResolved({ command: "build", publicDir: dir });
  const emitFile = vi.fn(() => "REF");
  const warn = vi.fn();
  const load = () => plugin.load.call({ emitFile, warn }, plugin.resolveId("virtual:reader-thumbnails"));
  return { dir, plugin, emitFile, warn, load };
}

describe("reader thumbnails", () => {
  it("only emits smaller local previews, preserving originals and the latest available English issue", async () => {
    const { dir, emitFile, warn, load } = await setup();
    const id = "2026-12-10-daily";
    const entries = [
      entry("lead"),
      entry("original"),
      entry("small"),
      entry("broken"),
      entry("remote", "https://invalid/image.jpg"),
      entry("bad", path + "../bad.png"),
      { images: [{ placeholder: true, url: path + "missing.jpg" }] },
    ];
    await mkdir(join(dir, "data/locales/en"), { recursive: true });
    await writeFile(join(dir, "data/latest.json"), JSON.stringify({ id: "2026-12-14-daily", entries, leadEntryId: "lead" }));
    await writeFile(join(dir, "data/locales/en/index.json"), JSON.stringify({ latestAvailableEditionId: id }));
    await writeFile(
      join(dir, "data/archive/2026/12/" + id + ".json"),
      JSON.stringify({ id, entries: [entry("original"), entry("en")] })
    );
    await writeFile(join(dir, path, "original.png"), await image(1024));
    await writeFile(join(dir, path, "en.png"), await image(800));
    await writeFile(join(dir, path, "small.png"), await image(320));
    await writeFile(join(dir, path, "broken.png"), "broken");
    const body = await load();
    expect(body).toContain("original.png");
    expect(body).toContain("en.png");
    expect(body).not.toContain("small.png");
    expect(body).not.toContain("lead.png");
    expect(emitFile).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain("broken.png");
    for (const [asset] of emitFile.mock.calls) {
      expect(await sharp(asset.source).metadata()).toMatchObject({ width: 480, height: 240, format: "webp" });
    }
  });

  it("ignores a cached preview if the attribution of a local file changes in a correction", async () => {
    const { dir, load } = await setup();
    const item = entry("story");
    const asset = item.images[0];
    asset.sourceUrl = "https://example.org/original";
    await writeFile(join(dir, "data/latest.json"), JSON.stringify({ entries: [item] }));
    await writeFile(join(dir, asset.url), await image(1024));
    const previews = await load();
    expect(previews).toContain(assetKey(item.id, { ...asset, alt: "English caption" }));
    expect(previews).not.toContain(assetKey(item.id, { ...asset, sourceUrl: "https://example.org/corrected" }));
    expect(previews).not.toContain(assetKey("other-story", asset));
  });

  it("keeps six predecessors by news date and the older English issue, without growing with the archive", async () => {
    const { dir, emitFile, load, warn } = await setup();
    const issue = (day) => {
      const id = `2026-12-${day}-daily`;
      return { id, entries: [entry(id)] };
    };
    const png = await image(800);
    for (const day of [10, 11, 12, 13, 14, 15, 16, 17, 18, 19]) {
      const item = issue(day);
      await writeFile(join(dir, "data/archive/2026/12", item.id + ".json"), JSON.stringify(item));
      await writeFile(join(dir, path, item.id + ".png"), png);
    }
    await writeFile(join(dir, "data/latest.json"), JSON.stringify(issue(18)));
    await mkdir(join(dir, "data/locales/en"), { recursive: true });
    await writeFile(join(dir, "data/locales/en/index.json"), JSON.stringify({ latestAvailableEditionId: issue(10).id }));
    const editions = [13, 18, 19, 17, 15, 12, 14, 16, 16, 11, 10].map((day) => ({
      id: issue(day).id, path: "../outside.json",
    }));
    editions.push({ id: "2026-12-16-../../", path: "invalid" });
    await writeFile(join(dir, "data/manifest.json"), JSON.stringify({ editions }));
    const body = await load();
    for (const day of [10, 12, 13, 14, 15, 16, 17, 18]) expect(body).toContain(issue(day).id + ".png");
    for (const day of [11, 19]) expect(body).not.toContain(issue(day).id + ".png");
    expect(emitFile).toHaveBeenCalledTimes(8);
    expect(warn).not.toHaveBeenCalled();
  });

  it("ignores a missing optional issue or archive whose ID does not match", async () => {
    const { dir, load } = await setup();
    const editions = [{ id: "2026-12-13-daily" }, { id: "2026-12-12-daily" }];
    await writeFile(join(dir, "data/latest.json"), JSON.stringify({ id: "2026-12-14-daily", entries: [] }));
    await writeFile(join(dir, "data/manifest.json"), JSON.stringify({ editions }));
    await writeFile(join(dir, "data/archive/2026/12/2026-12-13-daily.json"), JSON.stringify({
      id: editions[1].id, entries: [entry("mismatch")],
    }));
    await writeFile(join(dir, path, "mismatch.png"), await image(800));
    expect(await load()).toBe("export default {};");
  });

  it("hints only the local lead image and keeps the thumbnail map out of the entry script", async () => {
    const { dir, plugin, emitFile, warn } = await setup();
    const lead = () => plugin.load.call({ emitFile, warn }, plugin.resolveId("virtual:reader-lead"));
    const write = (images) => writeFile(join(dir, "data/latest.json"), JSON.stringify({
      leadEntryId: "lead", entries: [entry("another"), { id: "lead", images }],
    }));
    const local = entry("lead").images[0];
    await write([{ ...local, placeholder: true }, local]);
    await writeFile(join(dir, local.url), await image(768));
    expect(await lead()).toBe(`export default { key: "${assetKey("lead", local)}", url: "${path}lead.png" };`);
    await writeFile(join(dir, local.url), await image(1280));
    const responsive = await lead();
    expect(responsive).toContain("width: 840, sourceWidth: 1280");
    expect(responsive).toContain("import.meta.ROLLUP_FILE_URL_REF");
    expect(responsive).not.toContain("another.png");
    expect(await sharp(emitFile.mock.calls[0][0].source).metadata()).toMatchObject({ width: 840, height: 420, format: "webp" });
    expect(warn).not.toHaveBeenCalled();
    for (const images of [[], [{ ...local, placeholder: true }], [{ ...local, kind: "cover" }],
      [{ ...local, url: "https://invalid/lead.png" }], [{ ...local, url: "../outside.png" }]]) {
      await write(images);
      expect(await lead()).toBe("export default null;");
    }
    expect(emitFile).toHaveBeenCalledTimes(1);
    plugin.configResolved({ command: "serve", publicDir: "/unused" });
    expect(await lead()).toBe("export default null;");
  });

  it("needs no images in development and tolerates a missing or untrusted locale pointer", async () => {
    const { dir, plugin, load } = await setup();
    expect(plugin.resolveId("other")).toBeUndefined();
    await writeFile(join(dir, "data/latest.json"), JSON.stringify({ entries: [] }));
    expect(await load()).toBe("export default {};");
    await mkdir(join(dir, "data/locales/en"), { recursive: true });
    await writeFile(join(dir, "data/locales/en/index.json"), JSON.stringify({ latestAvailableEditionId: "../../../other" }));
    expect(await load()).toBe("export default {};");
    plugin.configResolved({ command: "serve", publicDir: "/not-a-real-directory" });
    expect(await load()).toBe("export default {};");
  });
});
