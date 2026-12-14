import { mkdir, readdir, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { openNewsArchive } from "./lib/archive-news.mjs";
import { publishedWeeks } from "./lib/weekly-publication.mjs";

const destination = resolve("src/generated/weekly/editions");
const issues = await publishedWeeks(await openNewsArchive(), resolve("weekly/editions"));
await mkdir(destination, { recursive: true });
for (const name of await readdir(destination)) {
  if (/^\d{4}-\d{2}-\d{2}\.json$/.test(name) && !issues.has(name.slice(0, 10))) {
    await unlink(resolve(destination, name));
  }
}
for (const [end, issue] of issues) {
  await writeFile(resolve(destination, end + ".json"), JSON.stringify(issue) + "\n");
}
console.log("Weekly catalog · " + issues.size + " issues");
