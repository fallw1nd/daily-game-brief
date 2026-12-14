import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { offsetDay, trusted, weeklyMaterial } from "./weekly-material.mjs";
import { verifyWeekly } from "./weekly-review.mjs";
import { compileWeekly, extractWeekly, weeklyPhoto } from "./weekly-edition.mjs";
import { sourceKey, trailPolicy } from "./news-trails.mjs";
import { scheduleHints } from "./news-trail-dates.mjs";

function repeatsPlan(row, prior) {
  const text = row.headline + "\n" + row.summary;
  if (/改期|延期|推迟|撤销|撤回|取消|不再|调整至/.test(text)) return false;
  if (/转述.{0,40}(?:此前|早前|先前).{0,10}(?:公告|声明|预告)/.test(text)) return true;
  if (row.grade !== "media_relay_official") return false;
  const dates = scheduleHints(text, row.day).dates;
  const known = new Set(prior.filter(s => s.topic === row.topic && !s.rumor)
    .flatMap(s => scheduleHints(s.headline + "\n" + (s.excerpt ?? ""), s.day).dates));
  return dates.length > 0 && dates.every(day => known.has(day));
}

// When a new lead displaces last week's open subject, retain one real follow-up
// for the separate review panel. This extra excerpt is derived at build time,
// never written into the already-approved issue or counted as a prediction.
export function attachFollowup(material, published) {
  const previous = material.previous;
  if (!previous || previous.forecasts.length) return;
  const prior = previous.highlights[0].refs.map(ref => previous.sources[ref]);
  const topics = new Set(prior.filter(s => !s.rumor && s.topic && !s.topic.startsWith("entry:")).map(s => s.topic));
  if (!topics.size) return;
  const seen = new Set(prior.flatMap(s => s.links.map(link => sourceKey(link.url))));
  const known = new Set(prior.map(s => s.headline));
  const candidates = material.current.filter(r => topics.has(r.topic) && trusted(r)
    && r.reported >= material.start && r.reported <= material.end && ["verified", "date_only"].includes(r.time)
    && r.headline && r.summary && !known.has(r.headline) && !repeatsPlan(r, prior)
    && r.links.every(link => !seen.has(sourceKey(link.url))));
  if (!candidates.length || published.highlights.some(h => candidates.some(r => h.refs.includes(r.id)))) return;
  const row = candidates.sort((a, b) => b.day.localeCompare(a.day) || a.id.localeCompare(b.id))[0];
  const extra = compileWeekly(material, {
    highlights: [{ title: row.headline, body: row.summary, unknown: "", refs: [row.id] }],
    schedule: [], forecasts: [], reviews: [],
  }, { mode: "extract" });
  published.followup = extra.highlights[0];
  published.sources[row.id] ??= extra.sources[row.id];
}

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
      try {
        attachFollowup(material, published);
      } catch (error) {
        warn("Optional follow-up omitted " + end + " · " + error.message);
      }
      issues.set(end, published);
    } catch (error) {
      warn("Weekly issue omitted " + end + " · " + error.message);
    }
  }
  return issues;
}
