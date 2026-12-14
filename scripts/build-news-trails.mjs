import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { openNewsArchive } from "./lib/archive-news.mjs";
import { buildNewsTrails, encodeSnapshot, trailPolicy } from "./lib/news-trails.mjs";
import { readTrailStories } from "./lib/news-trail-reader.mjs";

const text = { type: "string" };
const { values } = parseArgs({
  options: {
    "as-of": text, from: text, topic: text, query: text, entry: text, edition: text,
    active: { type: "boolean" }, week: { type: "boolean" }, evidence: { type: "boolean" },
  },
});

for (const [key, value] of Object.entries(values)) {
  if (typeof value === "string" && !value.trim()) throw new Error(`Empty --${key}`);
}
if (values.week && (values.from || values.topic || values.query || values.entry || values.edition)) {
  throw new Error("--week retrieves the full week. Use --as-of to set the end date.");
}
if (values.active && Object.keys(values).some(key => !["active", "evidence"].includes(key))) {
  throw new Error("--active reads the saved snapshot. Only --evidence can be combined with it.");
}

const archive = await openNewsArchive();
const dir = resolve("artifacts");
const target = resolve(dir, "news-trails.json");
async function readSnapshot() {
  const raw = await readFile(target);
  if (raw.length > trailPolicy.maxBytes) throw new Error("Oversize news cache. Run npm run news:trails again.");
  return JSON.parse(raw);
}
const snapshot = values.active ? await readSnapshot() : await buildNewsTrails(archive, values["as-of"] ?? archive.latest);

if (Object.keys(values).length === 0) {
  // One replaceable local artifact. No output under public/ or date-stamped logs.
  const bytes = encodeSnapshot(snapshot);
  const temp = `${target}.${randomUUID()}.tmp`;
  await mkdir(dir, { recursive: true });
  try {
    await writeFile(temp, bytes, { flag: "wx" });
    await rename(temp, target);
  } finally {
    await unlink(temp).catch(error => { if (error.code !== "ENOENT") throw error; });
  }
  console.log(`artifacts/news-trails.json  ${snapshot.asOf}  ${snapshot.scanned} stories, ${snapshot.items.length}/${snapshot.eligible} active candidates kept, ${Buffer.byteLength(bytes)} bytes`);
} else if (Object.keys(values).every(key => key === "as-of")) {
  process.stdout.write(encodeSnapshot(snapshot));
} else {
  const result = await readTrailStories(archive, snapshot, values);
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
}
