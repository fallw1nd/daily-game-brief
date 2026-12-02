import { describe, expect, it } from "vitest";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { discoverFromSource, processEdition } from "./enrich-media.mjs";

const url = "https://news.xbox.com/en-us/2026/12/01/example-dlc/";
const hero = "https://xboxwire.thesourcemediaassets.com/sites/2/2026/11/DLC_Artwork_Logo-1600x900.jpg";
const alt = "Example DLC hero key art";
const attrs = `class="attachment-xwr-hero size-xwr-hero wp-post-image" src="${hero}" alt="${alt}"`;
const logos = '<meta property="og:image" content="https://news.xbox.com/wp-content/logo.jpg">';
const testDiscover = (html, page = url, kind = "editorial", sourceKind = "primary") =>
  discoverFromSource({ url: page, kind: sourceKind }, {}, {
    kind,
    fetchPage: async () => ({ url: page, bytes: Buffer.from(html), contentType: "text/html" }),
  });

describe("Xbox Wire article hero fallback", () => {
  it("keeps article key art even when its filename includes Logo", async () => {
    await expect(testDiscover(`${logos}<img ${attrs}>`)).resolves.toMatchObject({ imageUrl: hero, alt, pageUrl: url });
  });

  it.each([
    ["a header logo", `${logos}<img src="${hero}" alt="${alt}">`, url, "editorial", "primary"],
    ["a duplicate hero", `${logos}<img ${attrs}><img ${attrs}>`, url, "editorial", "primary"],
    ["an off-CDN hero", `${logos}<img ${attrs.replace("xboxwire.thesourcemediaassets.com", "example.com")}>`, url, "editorial", "primary"],
    ["an unrelated host", `${logos}<img ${attrs}>`, url.replace("news.xbox.com", "example.com"), "editorial", "primary"],
    ["a non-article page", `${logos}<img ${attrs}>`, "https://news.xbox.com/en-us/", "editorial", "primary"],
    ["a calendar cover", `${logos}<img ${attrs}>`, url, "cover", "primary"],
    ["a non-primary source", `${logos}<img ${attrs}>`, url, "editorial", "secondary"],
  ])("rejects %s", async (_case, html, source, kind, sourceKind) => {
    await expect(testDiscover(html, source, kind, sourceKind)).rejects.toThrow("no usable social image metadata");
  });

  it("preserves normal editorial metadata precedence", async () => {
    const og = "https://example.com/ordinary-article.jpg";
    const html = `<meta property="og:image" content="${og}"><img ${attrs}>`;
    await expect(testDiscover(html)).resolves.toMatchObject({ imageUrl: og });
  });
});

const steam = "https://store.steampowered.com/app/1672970/Minecraft_Dungeons_II/";
const article = { url, kind: "primary", label: "Xbox Wire" };
const ordinaryImage = "https://example.com/steam-art.jpg";
const item = {
  id: "sample-daily-releases-0",
  headline: "Minecraft Dungeons II DLC",
  title: { title_en: "Minecraft Dungeons II" },
  sources: [article],
  images: [{
    kind: "editorial",
    sourceUrl: steam,
    url: "media/briefs/2026/12/2026-12-02-daily/sample-daily-releases-0-editorial.jpg",
  }],
  image_status: "verified",
};
const steamHtml = (title) => `<title>${title} on Steam</title><div class="apphub_AppName">${title}</div><meta property="og:image" content="${ordinaryImage}">`;

it("does not trust a searched sequel slug when Steam shows the prior game's title", async () => {
  await expect(discoverFromSource({
    url: steam, kind: "secondary", webSearch: true, matchTerm: "Minecraft Dungeons II",
  }, item, {
    fetchPage: async () => ({ url: steam, bytes: Buffer.from(steamHtml("Minecraft Dungeons")), contentType: "text/html" }),
  })).rejects.toThrow("searched Steam product did not confirm the exact game title");
});

it.each([
  ["a proved mismatch with available original art", "Minecraft Dungeons", true, true],
  ["an exact Steam title", "Minecraft Dungeons II", true, false],
  ["an unavailable original image", "Minecraft Dungeons", false, false],
])("handles %s conservatively", async (_case, steamTitle, canDownload, expectedChanged) => {
  const root = await mkdtemp(join(tmpdir(), "xbox-wire-hero-"));
  try {
    const id = "2026-12-02-daily";
    const path = "edition.json";
    await writeFile(join(root, path), JSON.stringify({ id, date: "2026-12-02", entries: [item], upcoming: [] }));
    const jpg = await sharp({ create: { width: 640, height: 360, channels: 3, background: "#ac560e" } }).jpeg().toBuffer();
    const result = await processEdition({ id, path }, {
      dataRoot: root, publicRoot: root, apply: true,
      fetchPage: async (requested) => ({
        url: requested, contentType: "text/html",
        bytes: Buffer.from(requested === steam ? steamHtml(steamTitle) : `${logos}<img ${attrs}>`),
      }),
      fetchImage: async (requested) => {
        if (!canDownload || requested !== hero) throw Error("missing original image");
        return { bytes: jpg, url: requested, contentType: "image/jpeg" };
      },
    });
    expect(result.changed).toBe(expectedChanged);
    const updated = JSON.parse(await readFile(join(root, path), "utf8")).entries[0];
    expect(updated.images[0].sourceUrl).toBe(expectedChanged ? url : steam);
    expect(updated.image_status).toBe("verified");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
