import { readFile } from "node:fs/promises";
import { join } from "node:path";

const moduleId = "virtual:reader-thumbnails";
const issueId = /^\d{4}-\d{2}-\d{2}-(?:am|pm|daily)$/;
const localPhoto = /^media\/briefs\/\d{4}\/\d{2}\/[\w-]+\/[\w.-]+\.(?:jpe?g|webp|png|avif)$/i;

// Keep the module proportional to a day's reading, even after years of issues.
// The English front page can trail the latest canonical edition.
async function latestPhotos(root) {
  const read = async (path) => JSON.parse(await readFile(join(root, "data", path), "utf8"));
  const latest = await read("latest.json");
  const editions = [latest];
  const locale = await read("locales/en/index.json").catch((error) => {
    if (error.code !== "ENOENT") throw error;
  });
  const id = locale?.latestAvailableEditionId;
  if (id && id !== latest.id && issueId.test(id)) {
    editions.push(await read(`archive/${id.slice(0, 4)}/${id.slice(5, 7)}/${id}.json`));
  }
  const photos = new Set();
  for (const edition of editions) {
    for (const entry of edition.entries) {
      if (entry.id === edition.leadEntryId) continue;
      const asset = entry.images?.find((image) => !image.placeholder);
      if (asset?.kind === "editorial" && localPhoto.test(asset.url)) photos.add(asset.url);
    }
  }
  return photos;
}

export function readerThumbnails() {
  let publicDir;
  return {
    name: "reader-thumbnails",
    configResolved(config) {
      publicDir = config.command === "build" ? config.publicDir : undefined;
    },
    resolveId(id) {
      if (id === moduleId) return "\0" + id;
    },
    async load(id) {
      if (id !== "\0" + moduleId) return;
      if (!publicDir) return "export default {};";
      const { default: sharp } = await import("sharp");
      const fields = [];
      for (const url of await latestPhotos(publicDir)) {
        let thumbnail;
        try {
          const original = await readFile(join(publicDir, url));
          const image = sharp(original, { limitInputPixels: 40_000_000 });
          const { width } = await image.metadata();
          if (width <= 480) continue;
          thumbnail = await image.rotate().resize({ width: 480, withoutEnlargement: true }).webp({ quality: 84 }).toBuffer();
          if (thumbnail.length >= original.length) continue;
        } catch (error) {
          this.warn(`Using original for ${url}: ${error.message}`);
          continue;
        }
        const ref = this.emitFile({ type: "asset", name: "story.webp", source: thumbnail });
        fields.push(`${JSON.stringify(url)}: import.meta.ROLLUP_FILE_URL_${ref}`);
      }
      return `export default {${fields.join(",")}};`;
    },
  };
}
