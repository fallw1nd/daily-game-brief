import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

// Both projections use the same unit. Calendar rows, locale overlays and tracking
// notes are not additional stories. Neither eventKey nor title_key is a story ID.
export function* splitNews(edition) {
  for (const entry of edition.entries ?? []) {
    yield {
      editionId: edition.id,
      entryId: entry.id,
      date: edition.date,
      lead: entry.id === edition.leadEntryId,
      entry,
    };
  }
}

export function validDay(day) {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && !day.startsWith("0000")
    && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day;
}

export async function openNewsArchive(dataRoot = resolve("public/data")) {
  const manifest = await readFile(resolve(dataRoot, "manifest.json"));
  const revision = createHash("sha256").update(manifest).digest("hex");
  const { editions } = JSON.parse(manifest);
  if (!Array.isArray(editions) || !editions.length) throw new Error("Missing news editions");
  const ids = new Set();
  for (const item of editions) {
    if (!validDay(item.date) || !/^[\w-]+$/.test(item.id) || ids.has(item.id)
        || item.path !== `archive/${item.date.slice(0, 4)}/${item.date.slice(5, 7)}/${item.id}.json`) {
      throw new Error(`Invalid news edition: ${item.id}`);
    }
    ids.add(item.id);
  }
  editions.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

  // Read one edition at a time. A caller doing a historical run can supply
  // a checkout of the exact manifest and archives that were visible that day.
  async function* stories({ asOf = editions[0].date, from = "", editionIds } = {}) {
    if (!validDay(asOf) || (from && (!validDay(from) || from > asOf))) throw new Error("Invalid news date range");
    for (const item of editions) {
      if (item.date > asOf || item.date < from || (editionIds && !editionIds.has(item.id))) continue;
      const edition = JSON.parse(await readFile(resolve(dataRoot, item.path), "utf8"));
      if (edition.id !== item.id || edition.date !== item.date || !Array.isArray(edition.entries)) {
        throw new Error(`Mismatched news edition: ${item.id}`);
      }
      const seen = new Set();
      for (const story of splitNews(edition)) {
        if (!story.entryId || seen.has(story.entryId)) throw new Error(`Missing or duplicate story in ${item.id}`);
        seen.add(story.entryId);
        yield story;
      }
    }
  }

  return { latest: editions[0].date, days: [...new Set(editions.map(item => item.date))], revision, stories };
}
