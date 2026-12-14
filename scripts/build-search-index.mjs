import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { splitNews } from "./lib/archive-news.mjs";
import { readEnglishEdition } from "./lib/locale-index.mjs";

const dataRoot = resolve("public/data");
const manifest = JSON.parse(await readFile(resolve(dataRoot, "manifest.json"), "utf8"));
if (!Array.isArray(manifest.editions)) throw new Error("manifest editions must be an array");

const items = [];

for (const manifestItem of [...manifest.editions].sort((a, b) => b.id.localeCompare(a.id))) {
  const { canonical: edition, overlay } = await readEnglishEdition(manifestItem, manifest.updatedAt);
  const overlayByEntry = new Map(overlay?.entries.map(entry => [entry.entryId, entry]));
  for (const { entry, editionId, entryId, date } of splitNews(edition)) {
    const english = overlayByEntry.get(entryId);
    items.push({
      editionId,
      entryId,
      issue: edition.issueNumber,
      date,
      period: edition.period,
      section: entry.section,
      tracking: entry.tracking === true,
      availableLocales: english ? ["zh-CN", "en"] : ["zh-CN"],
      titleKey: entry.title?.title_key ?? "",
      titleZhCn: entry.title?.title_zh_cn,
      titleEn: entry.title?.title_en ?? "",
      copy: {
        "zh-CN": {
          subject: entry.title?.title_zh_cn ?? entry.title?.title_en ?? "",
          headline: entry.headline ?? "",
          summary: entry.summary ?? "",
        },
        ...(english ? {
          en: {
            subject: entry.title?.title_en ?? "",
            headline: english.headline,
            summary: english.summary,
          },
        } : {}),
      },
      platforms: entry.platforms ?? [],
      region: entry.region ?? "",
      factStatus: entry.fact_status,
      titleStatus: entry.title?.title_zh_status,
    });
  }
}

const index = { schemaVersion: 2, updatedAt: manifest.updatedAt, items };
await writeFile(resolve(dataRoot, "search-index.json"), JSON.stringify(index, null, 2) + "\n", "utf8");
console.log(`Generated search index v2 with ${items.length} entries from ${manifest.editions.length} editions.`);
