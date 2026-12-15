import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { normalizeSearchIndex } from "../../src/data/searchIndex.ts";
import { catchupCounts } from "../../src/lib/catchup.ts";

const moduleId = "virtual:reader-related";

// The timeline already decides which translations and aliases belong together.
// Ship only keys that can lead somewhere beyond the story being read.
export function relatedTopics(payload) {
  const repeated = (locale) => {
    const { entries } = normalizeSearchIndex(payload, locale);
    const unique = new Map(entries.map((entry) => [entry.editionId + "/" + entry.entryId, entry]));
    const counts = catchupCounts([...unique.values()]);
    return Array.from(counts)
      .filter(([, count]) => count > 1)
      .map(([key]) => key);
  };
  const english = new Set(repeated("en"));
  const chineseOnly = repeated("zh-CN").filter((key) => !english.has(key));
  return { english: [...english], chineseOnly };
}

export function readerRelated() {
  let index;
  return {
    name: "reader-related",
    configResolved(config) {
      index = config.publicDir && join(config.publicDir, "data/search-index.json");
    },
    resolveId(id) {
      if (id === moduleId) return "\0" + id;
    },
    async load(id) {
      if (id !== "\0" + moduleId) return;
      let topics = { english: [], chineseOnly: [] };
      if (index) {
        this.addWatchFile(index);
        try {
          topics = relatedTopics(JSON.parse(await readFile(index, "utf8")));
        } catch (error) {
          // Isolated reader fixtures can omit the optional search index.
          if (error.code !== "ENOENT") throw error;
        }
      }
      return [
        "export const englishTopics = new Set(" + JSON.stringify(topics.english) + ");",
        "export const chineseTopics = new Set([...englishTopics, ..." + JSON.stringify(topics.chineseOnly) + "]);",
      ].join("\n");
    },
  };
}
