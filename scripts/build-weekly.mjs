import { createHash, randomUUID } from "node:crypto";
import { link, mkdir, readFile, rename, rmdir, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { openNewsArchive } from "./lib/archive-news.mjs";
import { modelPacket, offsetDay, weeklyMaterial, weeklyWindow } from "./lib/weekly-material.mjs";
import { compileWeekly, extractWeekly } from "./lib/weekly-edition.mjs";
import { compileWithExcerpts, generateWeeklyAI } from "./lib/weekly-ai.mjs";
import { verifyWeekly } from "./lib/weekly-review.mjs";

const { values } = parseArgs({ options: {
  end: { type: "string" }, ai: { type: "boolean" }, pilot: { type: "string" }, packet: { type: "boolean" },
  save: { type: "boolean" }, replace: { type: "boolean" }, approve: { type: "boolean" }, editorial: { type: "string" },
  regenerate: { type: "boolean" },
} });
const save = values.save || values.approve;
if (values.regenerate && (!values.ai || save)) throw new Error("Only an --ai preview allows --regenerate.");
if ([values.ai, values.pilot, values.editorial, values.packet, values.approve].filter(Boolean).length > 1
    || (values.replace && !save) || (values.packet && save) || values.pilot === "" || values.editorial === "") {
  throw new Error("Choose --ai, --editorial=<draft.json>, --pilot=<draft.json>, --packet or --approve. Only --save or --approve allows --replace.");
}

async function readOptional(path) {
  try { return JSON.parse(await readFile(path, "utf8")); }
  catch (error) { if (error.code === "ENOENT") return undefined; throw error; }
}

async function writeAtomic(target, payload) {
  const temp = target + "." + randomUUID() + ".tmp";
  try {
    await writeFile(temp, JSON.stringify(payload, null, 2) + "\n", { flag: "wx" });
    // A new issue cannot overwrite another writer's work between check and save.
    if (save && !values.replace) await link(temp, target);
    else await rename(temp, target);
  } finally {
    await unlink(temp).catch(error => { if (error.code !== "ENOENT") throw error; });
  }
}

// Compare the exact reviewed issue, its evidence and its predecessor. Unrelated
// new days in the manifest do not invalidate a completed week's review.
const receipt = (material, issue) => createHash("sha256")
  .update(JSON.stringify([[...material.rows], material.previous, issue])).digest("hex");

const local = resolve("artifacts/weekly");
const draftPath = resolve(local, "draft.json");
const lock = resolve(local, "building");

async function build() {
  const archive = await openNewsArchive();
  const draft = values.approve && await readOptional(draftPath);
  if (values.approve && !draft) throw new Error("Missing artifacts/weekly/draft.json.");
  const { end } = weeklyWindow(archive.latest, values.end ?? draft?.end);
  const pilots = Boolean(values.pilot) || draft?.mode === "pilot";
  const editions = resolve("weekly", pilots ? "pilots" : "editions");
  const file = date => resolve(editions, date + ".json");
  const target = save ? file(end) : draftPath;
  if (draft && draft.end !== end) throw new Error("Draft date mismatch");
  const existing = (save || values.ai) && await readOptional(file(end));
  if (existing && !values.replace && !values.regenerate) {
    console.log("Already saved " + end + ". No request sent.");
    return;
  }
  if (values.ai && !values.regenerate && !values.replace) {
    const preview = await readOptional(draftPath);
    if (preview?.mode === "ai" && preview.end === end) {
      console.log("AI preview already exists for " + end + ". Use --approve or --ai --regenerate. No request sent.");
      return;
    }
  }
  if (!save && !values.packet) {
    // A failed attempt must not leave the previous preview ready for approval.
    try { await rename(draftPath, resolve(local, "previous-draft.json")); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
  }
  // Inserting a previously missing issue may introduce new forecasts that the
  // already-published successor never reviewed, invalidating that successor.
  if (save && await readOptional(file(offsetDay(end, 7)))) {
    throw new Error("A following issue may already cite this edition. Rebuild in a separate checkout.");
  }
  const previous = await readOptional(file(offsetDay(end, -7)));
  if (previous && (previous.mode === "pilot") !== pilots) throw new Error("Cannot mix trial and regular issues.");
  const material = await weeklyMaterial(archive, end, previous);
  if (values.packet) {
    process.stdout.write(JSON.stringify(modelPacket(material)) + "\n");
    return;
  }
  let issue;
  if (values.approve) {
    const { reviewHash, ...reviewed } = draft;
    if (!["pilot", "ai", "extract", "editorial"].includes(reviewed.mode) || receipt(material, reviewed) !== reviewHash) {
      throw new Error("Draft or source material changed. Regenerate before approving.");
    }
    issue = verifyWeekly(material, reviewed);
  } else if (values.editorial) {
    const input = JSON.parse(await readFile(values.editorial, "utf8"));
    if (input.end !== end) throw new Error("Editorial date mismatch");
    issue = compileWithExcerpts(material, input, "editorial");
  } else if (values.ai) {
    const output = await generateWeeklyAI(material, {
      apiKey: process.env.OPENAI_API_KEY, model: process.env.WEEKLY_OPENAI_MODEL,
    });
    issue = output.issue;
    console.log("Token usage", { input: output.inputTokens, output: output.outputTokens });
  } else if (values.pilot) {
    const input = JSON.parse(await readFile(values.pilot, "utf8"));
    if (input.end !== end) throw new Error("Pilot date mismatch");
    issue = compileWeekly(material, input, { mode: "pilot" });
  } else {
    issue = compileWeekly(material, extractWeekly(material), { mode: "extract" });
  }
  if (archive.revision !== (await openNewsArchive()).revision) throw new Error("Archive changed during generation. No issue written.");
  if (save) await mkdir(editions, { recursive: true });
  await writeAtomic(target, save ? issue : { ...issue, reviewHash: receipt(material, issue) });
  console.log(issue.end, issue.mode, issue.storyCount + " stories", target);
}

await mkdir(local, { recursive: true });
try { await mkdir(lock); } catch (error) {
  if (error.code === "EEXIST") throw new Error("Weekly generation already locked at artifacts/weekly/building. No request sent.");
  throw error;
}
try { await build(); } finally { await rmdir(lock); }
