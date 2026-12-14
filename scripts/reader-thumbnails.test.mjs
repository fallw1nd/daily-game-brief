import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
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
  it("only emits smaller local previews for the two current issues, without changing originals", async () => {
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
