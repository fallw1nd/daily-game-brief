// Explicit, current-issue-only name correction. Reuse Secondary's trusted writer.
import { readFile, lstat } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import { generatedEditorialAlt } from "./lib/media-alt.mjs";
import { factsDigest } from "./lib/locale-digest.mjs";
import { validateEnglishOverlay } from "./lib/locale-overlay.mjs";
import { writeCorrectionTransaction } from "./apply-archive-correction.mjs";

const fail = message => { throw new Error(`current title correction: ${message}`); };
const keys = (value, expected) => value && typeof value === "object" && !Array.isArray(value)
  && isDeepStrictEqual(Object.keys(value).sort(), [...expected].sort());
const text = value => typeof value === "string" && value.trim() === value && value.length > 0;
const sha = value => /^[0-9a-f]{40}$/.test(value || "");

export function planCurrentTitleCorrection({ request, canonical, latest, manifest, registry, overlay, archiveBlobSha, registryBlobSha }) {
  if (!keys(request, ["schemaVersion", "kind", "editionId", "issueNumber", "entryId", "registryKey", "expectedArchiveBlobSha", "expectedRegistryBlobSha", "expectedTitleZhCn", "titleZhCn", "sourceUrl", "sourceExcerpt", "approvalNote", "updatedAt"])
    || request.schemaVersion !== 1 || request.kind !== "title_correction") fail("invalid request envelope");
  const { editionId, issueNumber, entryId, registryKey, expectedTitleZhCn: oldName, titleZhCn: newName } = request;
  if (!/^\d{4}-\d{2}-\d{2}-daily$/.test(editionId || "") || !Number.isInteger(issueNumber) || issueNumber < 1
    || ![entryId, registryKey, oldName, newName, request.sourceExcerpt, request.approvalNote].every(text)
    || oldName === newName || !/\p{Script=Han}/u.test(newName) || !Number.isFinite(Date.parse(request.updatedAt))
    || !/^https:\/\//.test(request.sourceUrl || "")) fail("invalid identity, evidence or explicit approval");
  if (!sha(request.expectedArchiveBlobSha) || request.expectedArchiveBlobSha !== archiveBlobSha ||
      !sha(request.expectedRegistryBlobSha) || request.expectedRegistryBlobSha !== registryBlobSha) fail("stale archive or registry binding");
  const archivePath = `archive/${editionId.slice(0,4)}/${editionId.slice(5,7)}/${editionId}.json`;
  const rows = manifest?.editions?.filter(row => row.id === editionId);
  if (manifest?.latest !== editionId || rows?.length !== 1 || canonical?.id !== editionId ||
      canonical.issueNumber !== issueNumber || canonical.date !== editionId.slice(0,10) || canonical.period !== "daily" ||
      rows[0].path !== archivePath || rows[0].issueNumber !== issueNumber ||
      rows[0].archiveTitle !== canonical.archiveTitle || rows[0].leadEntryId !== canonical.leadEntryId ||
      !isDeepStrictEqual(latest, canonical)) fail("only the bound current edition is eligible");
  const entries = canonical.entries.filter(entry => entry.id === entryId);
  const prior = registry?.translations?.[registryKey];
  if (entries.length !== 1 || !prior || prior.titleZhCn !== oldName || prior.evidence?.kind !== "user_provided" ||
      entries[0].title?.title_zh_cn !== oldName || entries[0].title?.title_zh_status !== prior.titleZhStatus ||
      !prior.titleEnAliases?.includes(entries[0].title?.title_en)) fail("previous user decision or exact subject does not match");
  if (!validateEnglishOverlay(canonical, overlay).valid) fail("English overlay is invalid");
  const result = structuredClone(canonical), nextRegistry = structuredClone(registry), nextManifest = structuredClone(manifest);
  const entry = result.entries.find(row => row.id === entryId);
  const oldGenerated = generatedEditorialAlt(entry);
  const rename = value => {
    if (typeof value !== "string") return value;
    const subject = `《${newName}》`;
    const next = value.replaceAll(`《${oldName}》`, subject);
    const prefix = next.startsWith("日报｜") ? "日报｜" : "";
    return next.startsWith(`${prefix}${subject}：${subject}`) ? prefix + next.slice(prefix.length + subject.length + 1) : next;
  };
  entry.title.title_zh_cn = newName;
  entry.title.title_zh_status = "official_simplified";
  entry.headline = rename(entry.headline);
  entry.summary = rename(entry.summary);
  for (const image of entry.images || []) if (image.kind === "editorial" && image.alt === oldGenerated) image.alt = generatedEditorialAlt(entry);
  if (entry.id === result.leadEntryId) {
    result.archiveTitle = rename(result.archiveTitle);
    nextManifest.editions.find(row => row.id === editionId).archiveTitle = result.archiveTitle;
  }
  // Do not guess how to rewrite other subjects or hand-written prose.
  if (JSON.stringify(result).includes(oldName)) fail("old spelling remains outside the bound name fields");
  if (factsDigest(result) !== factsDigest(canonical) || !validateEnglishOverlay(result, overlay).valid) fail("protected facts or English overlay changed");
  nextRegistry.updatedAt = request.updatedAt;
  nextRegistry.translations[registryKey] = { ...prior, titleZhCn: newName, titleZhStatus: "official_simplified",
    evidence: { kind: "user_provided", checkedAt: request.updatedAt.slice(0,10),
      note: request.approvalNote, url: request.sourceUrl, sources: [{ url: request.sourceUrl, note: request.sourceExcerpt }] } };
  return { canonical: result, manifest: nextManifest, registry: nextRegistry };
}

export async function applyCurrentTitleCorrection(requestPath, { root = process.cwd(), apply = false } = {}) {
  const git = args => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  const request = JSON.parse(await readFile(requestPath, "utf8"));
  if (!/^\d{4}-\d{2}-\d{2}-daily$/.test(request.editionId || "")) fail("invalid edition");
  const base = git(["rev-parse", "HEAD"]);
  if (base !== git(["rev-parse", "origin/main"])) fail("requires trusted origin/main checkout");
  const id = request.editionId, rel = `archive/${id.slice(0,4)}/${id.slice(5,7)}/${id}.json`;
  const paths = [`public/data/${rel}`, "public/data/latest.json", "public/data/manifest.json", "config/title-translations.json", `public/data/locales/en/${rel}`];
  if (git(["status", "--porcelain", "--", ...paths])) fail("inputs must be clean");
  for (const path of paths) {
    let part = resolve(root, path);
    while (part !== resolve(root)) {
      if ((await lstat(part)).isSymbolicLink()) fail("symlink in input path");
      part = dirname(part);
    }
  }
  const bytes = await Promise.all(paths.map(path => readFile(resolve(root, path), "utf8")));
  const [canonical, latest, manifest, registry, overlay] = bytes.map(JSON.parse);
  const plan = planCurrentTitleCorrection({ request, canonical, latest, manifest, registry, overlay,
    archiveBlobSha: git(["rev-parse", `${base}:${paths[0]}`]), registryBlobSha: git(["rev-parse", `${base}:${paths[3]}`]) });
  for (const [i, path] of paths.entries()) if (await readFile(resolve(root, path), "utf8") !== bytes[i]) fail("input changed during planning");
  if (git(["rev-parse", "HEAD"]) !== base || git(["rev-parse", "origin/main"]) !== base) fail("base changed during planning");
  const files = [plan.canonical, plan.canonical, plan.manifest, plan.registry].map((value, i) =>
    ({ path: resolve(root, paths[i]), previous: bytes[i], next: JSON.stringify(value, null, 2) + "\n" }));
  if (apply) await writeCorrectionTransaction(files);
  return { editionId: id, issueNumber: request.issueNumber, applied: apply, paths: files.map(file => file.path) };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) fail("request file required");
  console.log(JSON.stringify(await applyCurrentTitleCorrection(process.argv[2], { apply: process.argv.includes("--apply") })));
}
