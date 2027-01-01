import { describe, expect, it } from "vitest";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { discoverFromSource, processEdition } from "./enrich-media.mjs";

const url = "https://www.4gamer.net/games/019/G101928/20270101002/";
const path = new URL(url).pathname;
const thumb = url + "TN/001.gif";
const original = url + "SS/002.jpg";
const og = `<meta property="og:image" content="${thumb}"><meta property="og:image:alt" content="Small animated lead">`;
const gallery = (file, width = 1920, height = 1080, directory = path, preview = directory + "TN/" + file) =>
  `<img src="${preview}" onClick="return OVERLAY_SS_open(event,'${directory}SS/${file}','${width}','${height}');" alt="画像ギャラリー No.002のサムネイル画像 / Example story">`;
const source = { url, kind: "secondary", label: "4Gamer" };
const record = { id: "sample-news-0", headline: "示例新闻", title: { title_en: "Example game" }, sources: [source], image_status: "unavailable" };
const fetchPage = (html, actual = url) => async () => ({ url: actual, bytes: Buffer.from(html), contentType: "text/html" });
const discover = (html, input = source, kind = "editorial", actual = url) =>
  discoverFromSource(input, record, { kind, fetchPage: fetchPage(html, actual) });

describe("4Gamer selected-report gallery fallback", () => {
  it("retains the social lead and only adds verified-path static gallery candidates", async () => {
    const html = og + gallery("001.gif", 720, 405) + gallery("002.jpg") + gallery("003.jpg", 1000, 1300) +
      gallery("004.jpg", 1200, 675, "/games/040/G004083/20261230001/") +
      gallery("005.jpg", 1920, 1080, path, "https://elsewhere.example/TN/005.jpg") +
      gallery("006.jpg", 1920, 1080, path, path + "TN/999.jpg");
    await expect(discover(html)).resolves.toMatchObject({ imageUrl: thumb, fallbackImageUrls: [original], pageUrl: url });
  });

  it("deduplicates, excludes the social image, and caps fallback attempts at three", async () => {
    const html = `<meta property="og:image" content="${original}">` +
      ["002.jpg", "003.jpg", "003.jpg", "004.jpg", "005.jpg", "006.jpg"].map(file => gallery(file)).join("");
    await expect(discover(html)).resolves.toMatchObject({
      imageUrl: original, fallbackImageUrls: ["003.jpg", "004.jpg", "005.jpg"].map(file => url + "SS/" + file),
    });
  });

  it("uses a same-report gallery if there is no usable social image", async () => {
    await expect(discover(gallery("002.jpg"))).resolves.toMatchObject({ imageUrl: original, alt: "", pageUrl: url });
  });

  it.each([
    ["a searched candidate", { ...source, webSearch: true }, "editorial", url],
    ["a cover", source, "cover", url],
    ["an unrelated source", { ...source, url: url.replace("www.4gamer.net", "example.com") }, "editorial", url.replace("www.4gamer.net", "example.com")],
    ["a redirect to another report", source, "editorial", url.replace("20270101002", "20270101003")],
  ])("does not apply this gallery rule to %s", async (_name, input, kind, actual) => {
    await expect(discover(gallery("002.jpg"), input, kind, actual)).rejects.toThrow("no usable social image metadata");
  });

  it("rejects malformed or unrelated gallery markup", async () => {
    const other = "/games/040/G004083/20261230001/";
    const html = gallery("002.jpg", 1920, 1080, other) + gallery("003.jpg", 1920, 1080, path, path + "TN/004.jpg") +
      gallery("004.jpg", 1920, 1080, path, "https://elsewhere.example/TN/004.jpg") +
      gallery("005.gif") + gallery("006.jpg", 512, 288) + gallery("007.jpg").replace("画像ギャラリー No.", "advertisement");
    await expect(discover(html)).rejects.toThrow("no usable social image metadata");
  });

  it.each([
    ["usable social lead", 720, 405, 1920, 1080, [thumb], true, "Small animated lead"],
    ["undersized lead and valid original", 512, 288, 1920, 1080, [thumb, original], true, "Example game：示例新闻相关配图"],
    ["portrait lead and valid original", 1080, 1350, 1920, 1080, [thumb, original], true, "Example game：示例新闻相关配图"],
    ["both fail actual size checks", 512, 288, 100, 100, [thumb, original], false, undefined],
  ])("processes %s using the ordinary image checks", async (_name, w, h, fw, fh, expectedRequests, verified, expectedAlt) => {
    const root = await mkdtemp(join(tmpdir(), "4gamer-gallery-"));
    try {
      const id = "2027-01-01-daily";
      const editionPath = "edition.json";
      await writeFile(join(root, editionPath), JSON.stringify({ id, date: "2027-01-01", entries: [record], upcoming: [] }));
      const bytes = await sharp({ create: { width: w, height: h, channels: 3, background: "#ac560e" } }).jpeg().toBuffer();
      const fallback = await sharp({ create: { width: fw, height: fh, channels: 3, background: "#458fe2" } }).jpeg().toBuffer();
      const requests = [];
      const result = await processEdition({ id, path: editionPath }, {
        dataRoot: root, publicRoot: root, apply: true,
        fetchPage: fetchPage(og + gallery("002.jpg")),
        fetchImage: async (requested) => {
          requests.push(requested);
          return { bytes: requested === thumb ? bytes : fallback, url: requested, contentType: "image/jpeg" };
        },
      });
      expect(requests).toEqual(expectedRequests);
      const updated = JSON.parse(await readFile(join(root, editionPath), "utf8")).entries[0];
      expect(updated.image_status).toBe(verified ? "verified" : "unavailable");
      if (verified) {
        expect(result.results[0].imageUrl).toBe(expectedRequests.at(-1));
        expect(updated.images[0]).toMatchObject({ sourceUrl: url, credit: "4Gamer", alt: expectedAlt });
      } else expect(updated.images).toBeUndefined();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
