import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { offsetDay, weeklyMaterial } from "./weekly-material.mjs";
import { verifyWeekly } from "./weekly-review.mjs";
import { compileWeekly, extractWeekly, weeklyPhoto } from "./weekly-edition.mjs";
import { trailPolicy } from "./news-trails.mjs";

// Publication only reads the regular series. A failed issue is never replaced
// with a pilot or silently turned into a different issue for the same URL.
export async function publishedWeeks(archive, directory, warn = console.warn) {
  const files = new Set(await readdir(directory).catch(error => {
    if (error.code === "ENOENT") return [];
    throw error;
  }));
  const issues = new Map();
  for (const end of [...archive.days].sort()) {
    if (new Date(end).getUTCDay() !== 0) continue;
    const name = end + ".json";
    const previous = issues.get(offsetDay(end, -7));
    try {
      let material, published;
      if (files.has(name)) {
        const issue = JSON.parse(await readFile(resolve(directory, name), "utf8"));
        if (issue.end !== end || !["editorial", "ai", "extract"].includes(issue.mode)) {
          throw new Error("Not a regular issue for this week");
        }
        material = await weeklyMaterial(archive, end, previous);
        published = verifyWeekly(material, issue);
      } else if (issues.size) {
        // No provider, secrets, or writes to the archive during a Pages build.
        // Only read the activity window for each missing digest, so replaying
        // a year of them does not require a year of full archive scans.
        const from = offsetDay(end, 1 - trailPolicy.historyDays);
        const recent = { ...archive, stories: options => archive.stories({ ...options, from }) };
        material = await weeklyMaterial(recent, end, previous);
        published = compileWeekly(material, extractWeekly(material), { mode: "extract" });
      } else {
        continue;
      }
      // The reader can reuse verified local thumbnails without storing copies
      // in editorial drafts or allowing the model to specify an image.
      const used = new Set([published.image?.url]);
      for (const highlight of published.highlights.slice(1)) {
        const image = weeklyPhoto(material, highlight)?.image;
        if (!image || used.has(image.url)) continue;
        highlight.image = image;
        used.add(image.url);
      }
      issues.set(end, published);
    } catch (error) {
      warn("Weekly issue omitted " + end + " · " + error.message);
    }
  }
  return issues;
}
