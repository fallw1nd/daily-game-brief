import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { assetKey } from "../../src/lib/locale-projection.js";
import { editionsNewestFirst, validEditionId } from "../../src/lib/edition-order.ts";

const moduleId = "virtual:reader-thumbnails";
const leadId = "virtual:reader-lead";
const recentIssues = 7;
const localPhoto = /^media\/briefs\/\d{4}\/\d{2}\/[\w-]+\/[\w.-]+\.(?:jpe?g|webp|png|avif)$/i;

// Previous issues still need small previews after today's publication. Bound
// the asset map to a week of issues, plus the current English issue if older.
async function recentPhotos(root) {
  const read = async (path) => JSON.parse(await readFile(join(root, "data", path), "utf8"));
  const optional = (path) => read(path).catch((error) => {
    if (error.code !== "ENOENT") throw error;
  });
  const [latest, manifest, locale] = await Promise.all([
    read("latest.json"), optional("manifest.json"), optional("locales/en/index.json"),
  ]);
  const ids = new Set();
  const older = (manifest?.editions ?? []).filter((item) => validEditionId(item?.id) && item.id < latest.id);
  for (const { id } of editionsNewestFirst(older)) {
    ids.add(id);
    if (ids.size === recentIssues - 1) break;
  }
  const english = locale?.latestAvailableEditionId;
  if (validEditionId(english) && english !== latest.id) ids.add(english);

  const editions = [latest];
  for (const id of ids) {
    // Ignore manifest paths. Only a validated ID may select a local file.
    const issue = await optional(`archive/${id.slice(0, 4)}/${id.slice(5, 7)}/${id}.json`);
    if (issue?.id === id) editions.push(issue);
  }
  // Corrections can replace an image at the same URL. Use the same media
  // identity as translations so a new source invalidates a built preview.
  const photos = new Map();
  for (const edition of editions) {
    for (const entry of edition.entries) {
      if (entry.id === edition.leadEntryId) continue;
      const asset = entry.images?.find((image) => !image.placeholder);
      if (asset?.kind === "editorial" && localPhoto.test(asset.url)) photos.set(assetKey(entry.id, asset), asset.url);
    }
  }
  return photos;
}

async function preview(context, root, url, width, quality) {
  const { default: sharp } = await import("sharp");
  let data;
  let sourceWidth;
  try {
    const original = await readFile(join(root, url));
    const image = sharp(original, { limitInputPixels: 40_000_000 });
    const meta = await image.metadata();
    sourceWidth = meta.autoOrient?.width ?? meta.width;
    if (!sourceWidth || sourceWidth <= width) return;
    data = await image.rotate().resize({ width, withoutEnlargement: true }).webp({ quality, effort: 6 }).toBuffer();
    if (data.length >= original.length) return;
  } catch (error) {
    context.warn(`Using original for ${url}: ${error.message}`);
    return;
  }
  const ref = context.emitFile({ type: "asset", name: "story.webp", source: data });
  return { sourceWidth, width, src: `import.meta.ROLLUP_FILE_URL_${ref}` };
}

export function readerThumbnails() {
  let publicDir;
  return {
    name: "reader-thumbnails",
    configResolved(config) {
      publicDir = config.command === "build" ? config.publicDir : undefined;
    },
    resolveId(id) {
      if (id === moduleId || id === leadId) return "\0" + id;
    },
    async load(id) {
      // The entry script needs only the current cover, not a week of
      // preview URLs. Never turn a remote or placeholder image into a hint.
      if (id === "\0" + leadId) {
        if (!publicDir) return "export default null;";
        const issue = JSON.parse(await readFile(join(publicDir, "data/latest.json"), "utf8"));
        const lead = issue.entries.find((entry) => entry.id === issue.leadEntryId);
        const image = lead?.images?.find((asset) => !asset.placeholder);
        if (image?.kind !== "editorial" || !localPhoto.test(image.url)) return "export default null;";
        const small = await preview(this, publicDir, image.url, 840, 86);
        const variant = small ? `, preview: { src: ${small.src}, width: ${small.width}, sourceWidth: ${small.sourceWidth} }` : "";
        const key = assetKey(lead.id, image);
        return `export default { key: ${JSON.stringify(key)}, url: ${JSON.stringify(image.url)}${variant} };`;
      }
      if (id !== "\0" + moduleId) return;
      if (!publicDir) return "export default {};";
      const fields = [];
      for (const [key, url] of await recentPhotos(publicDir)) {
        const small = await preview(this, publicDir, url, 480, 84);
        if (small) fields.push(`${JSON.stringify(key)}: ${small.src}`);
      }
      return `export default {${fields.join(",")}};`;
    },
  };
}
