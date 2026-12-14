// Manual historical replay. Changes to an old daily archive can invalidate a
// specific pilot snapshot without breaking the next daily issue's deployment.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { openNewsArchive } from "./lib/archive-news.mjs";
import { maxInputBytes, modelPacket, offsetDay, weeklyMaterial } from "./lib/weekly-material.mjs";
import { extractWeekly } from "./lib/weekly-edition.mjs";
import { publishedWeeks } from "./lib/weekly-publication.mjs";
import { verifyWeekly } from "./lib/weekly-review.mjs";

const archive = await openNewsArchive();
const issues = await publishedWeeks(archive, "weekly/editions", warning => assert.fail(warning));
const approved = (await readdir("weekly/editions")).filter(name => name.endsWith(".json"));
for (const name of approved) assert.ok(issues.has(name.slice(0, 10)), "Not published " + name);
assert.ok(approved.length, "No regular editions");
for (const issue of issues.values()) {
  assert.notEqual(issue.mode, "pilot");
  const photos = [issue.image, ...issue.highlights.map(h => h.image)].filter(Boolean);
  for (const image of photos) assert.ok((await readFile("public/" + image.url)).length > 0);
  console.log(issue.end, issue.mode, issue.storyCount, "stories,", Object.keys(issue.sources).length, "references,", photos.length, "photos");
}

let previous;
for (const end of ["2026-11-29", "2026-12-06", "2026-12-13"]) {
  const trial = JSON.parse(await readFile("weekly/pilots/" + end + ".json", "utf8"));
  const material = await weeklyMaterial(archive, end, previous);
  const packet = modelPacket(material);
  assert.equal(packet.reports.filter(r => r.day >= material.start).length, material.current.length);
  assert.ok(packet.reports.every(r => r.day <= end));
  assert.ok(Buffer.byteLength(JSON.stringify(packet)) <= maxInputBytes);
  const output = verifyWeekly(material, trial);
  assert.ok((await readFile("public/" + output.image.url)).length);
  const lead = material.rows.get(extractWeekly(material).highlights[0].refs[0]);
  if (end === "2026-11-29") assert.equal(lead.topic, "grand-theft-auto-vi");
  if (end === "2026-12-06") assert.deepEqual(output.reviews.map(r => r.verdict), ["尚无法判断", "验证"]);
  if (end === "2026-12-13") {
    assert.ok(lead.lead);
    assert.deepEqual(output.reviews.map(r => r.verdict), ["尚无法判断", "证伪"]);
    assert.match(output.reviews[1].reason, /0\/78/);
    assert.ok(output.forecasts[0].refs.some(ref => output.sources[ref].day < output.start));
  }
  if (previous) assert.equal(offsetDay(previous.end, 7), output.end);
  console.log(end, "pilot replay OK");
  previous = trial;
}
