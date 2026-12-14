import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { windowForEditionId } from "./lib/edition-window.mjs";
import { verifiedWindowTimeError } from "./lib/time-window.mjs";
import { validateShowcaseData } from "./lib/showcase-data-validation.mjs";
import { hasValidArchiveTitle } from "./lib/archive-title.mjs";
import { mapFileBatches } from "./lib/file-batches.mjs";

const dataRoot = resolve("public/data");
const errors = [];
const warnings = [];
const mediaFiles = new Map();
const editionPeriods = new Set(["am", "pm", "daily"]);
const factStatuses = new Set([
  "official",
  "media_relay_official",
  "media_report",
  "multi_source_verified",
  "unconfirmed",
]);
const timeStatuses = new Set(["verified", "date_only", "time_unverified", "uncertain"]);
const sections = new Set([
  "releases",
  "reviews",
  "news",
  "industry",
  "features",
  "rumors",
  "observations",
]);
const titleZhStatuses = new Set([
  "official_simplified",
  "official_traditional",
  "common_translation",
  "provisional_translation",
  "unavailable",
]);
const entryFlags = new Set([
  "supplement",
  "rumor",
  "time_uncertain",
  "platform_difference",
  "region_difference",
]);
const sourceKinds = new Set(["primary", "secondary", "discovery"]);
const imageAspects = new Set(["square", "portrait", "landscape"]);
const localMediaPath = /^media\/briefs\/\d{4}\/\d{2}\/[^/]+\/.+\.(avif|jpe?g|png|webp)$/i;

function hasValidImage(asset, kind) {
  if (!asset || typeof asset !== "object" || asset.placeholder === true) return false;
  const remote = /^https:\/\//.test(asset.url ?? "");
  const local = localMediaPath.test(asset.url ?? "");
  const validAspect = asset.aspect === undefined || imageAspects.has(asset.aspect);
  return (
    (remote || local) &&
    asset.kind === kind &&
    typeof asset.alt === "string" &&
    asset.alt.trim().length > 0 &&
    typeof asset.credit === "string" &&
    asset.credit.trim().length > 0 &&
    /^https:\/\//.test(asset.sourceUrl ?? "") &&
    validAspect
  );
}

function trackLocalMedia(asset, context) {
  if (localMediaPath.test(asset?.url ?? "")) {
    mediaFiles.set(asset.url, context);
  }
}

async function readJson(path) {
  try {
    const text = await readFile(resolve(dataRoot, path), "utf8");
    return { text, value: JSON.parse(text) };
  } catch (error) {
    errors.push(`${path}: ${error.message}`);
    return null;
  }
}

function sourceHost(source) {
  try {
    return new URL(source.url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

function validateSource(source, context) {
  if (!source || typeof source !== "object") {
    errors.push(`${context}: source must be an object`);
    return;
  }
  if (typeof source.label !== "string" || source.label.trim().length === 0) {
    errors.push(`${context}: source needs a label`);
  }
  if (!/^https:\/\//.test(source.url ?? "")) {
    errors.push(`${context}: source URL must use HTTPS`);
  }
  if (!sourceKinds.has(source.kind)) {
    errors.push(`${context}: invalid source kind ${source.kind}`);
  }
}

function validateTitle(title, context) {
  if (!title || typeof title !== "object") {
    errors.push(`${context}: title is required`);
    return;
  }
  if (typeof title.title_key !== "string" || title.title_key.trim().length === 0) {
    errors.push(`${context}: title_key is required`);
  }
  if (!title.title_en && !title.title_zh_cn && !title.title_ja) {
    errors.push(`${context}: title needs at least one displayed language name`);
  }
  if (!titleZhStatuses.has(title.title_zh_status)) {
    errors.push(`${context}: invalid title_zh_status ${title.title_zh_status}`);
  }
  if (title.title_zh_status === "provisional_translation" && !title.title_en && !title.title_ja) {
    errors.push(`${context}: provisional translation requires the original searchable title`);
  }
  if (title.title_zh_status === "unavailable" && title.title_zh_cn) {
    errors.push(`${context}: unavailable Chinese title must not include title_zh_cn`);
  }
  if (title.title_zh_status !== "unavailable" &&
      (typeof title.title_zh_cn !== "string" || title.title_zh_cn.trim().length === 0)) {
    errors.push(`${context}: ${title.title_zh_status} requires title_zh_cn`);
  }
}

function upcomingTimestamp(editionDate, value) {
  if (typeof editionDate !== "string" || !/^\d{2}\.\d{2}$/.test(value ?? "")) return NaN;
  const [month, day] = value.split(".").map(Number);
  const baseYear = Number(editionDate.slice(0, 4));
  const baseMonth = Number(editionDate.slice(5, 7));
  const year = month < baseMonth ? baseYear + 1 : baseYear;
  // Date.UTC rolls invalid dates such as 08.33 into the following month.
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date.getTime() : NaN;
}

function validateEdition(edition, path) {
  if (!edition || typeof edition !== "object" || Array.isArray(edition)) {
    errors.push(`${path}: edition must be an object`);
    return;
  }

  if (edition.schemaVersion !== 1 && edition.schemaVersion !== 2) {
    errors.push(`${path}: schemaVersion must be 1 or 2`);
  }
  if (edition.period === "daily" && edition.schemaVersion !== 2) {
    errors.push(`${path}: Daily canonical editions must use schemaVersion 2`);
  }
  if (edition.id !== `${edition.date}-${edition.period}`) {
    errors.push(`${path}: id must match date and period`);
  }
  if (!Number.isInteger(edition.issueNumber) || edition.issueNumber < 1) {
    errors.push(`${path}: issueNumber must be a positive integer`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(edition.date ?? "")) {
    errors.push(`${path}: date must use YYYY-MM-DD`);
  }
  if (!editionPeriods.has(edition.period)) {
    errors.push(`${path}: period must be am, pm, or daily`);
  }
  if (edition.timezone !== "Asia/Shanghai") {
    errors.push(`${path}: timezone must be Asia/Shanghai`);
  }
  const expectedWindow = windowForEditionId(edition.id);
  if (!expectedWindow) {
    errors.push(`${path}: edition id does not resolve to a supported fixed window`);
  } else {
    for (const key of ["plannedAt", "windowStart", "windowEnd"]) {
      if (edition[key] !== expectedWindow[key]) {
        errors.push(`${path}: ${key} does not match the fixed ${edition.period} window`);
      }
    }
  }
  if (!Array.isArray(edition.entries)) {
    errors.push(`${path}: entries must be an array`);
    return;
  }

  const requiresImages = edition.schemaVersion === 2;
  errors.push(...validateShowcaseData(edition).map(error => `${path}: ${error}`));
  const ids = new Set();
  for (const entry of edition.entries) {
    if (!entry?.id) {
      errors.push(`${path}: every entry needs an id`);
      continue;
    }
    if (ids.has(entry.id)) errors.push(`${path}: duplicate entry id ${entry.id}`);
    ids.add(entry.id);
    const context = `${path}: entry ${entry.id}`;
    if (!sections.has(entry.section)) errors.push(`${context}: invalid section ${entry.section}`);
    if (!factStatuses.has(entry.fact_status)) {
      errors.push(`${context}: invalid fact_status ${entry.fact_status}`);
    }
    if (!timeStatuses.has(entry.time_status)) {
      errors.push(`${context}: invalid time_status ${entry.time_status}`);
    }
    const flags = Array.isArray(entry.entry_flags) ? entry.entry_flags : null;
    if (!flags || flags.some(flag => !entryFlags.has(flag))) {
      errors.push(`${context}: invalid entry_flags`);
    }
    validateTitle(entry.title, context);
    const sources = Array.isArray(entry.sources) ? entry.sources : [];
    if (!sources.length) {
      errors.push(`${context}: at least one source is required`);
    } else {
      sources.forEach((source, index) => validateSource(source, `${context}: source ${index}`));
    }
    const images = Array.isArray(entry.images) ? entry.images : [];
    if (entry.images && !Array.isArray(entry.images)) errors.push(`${context}: images must be an array`);
    for (const asset of images) trackLocalMedia(asset, context);
    if (entry.fact_status === "official" && !sources.some(source => source?.kind === "primary")) {
      errors.push(`${path}: official entry ${entry.id} needs a primary source`);
    }
    if (entry.fact_status === "multi_source_verified") {
      const independentHosts = new Set(sources.map(sourceHost).filter(Boolean));
      if (independentHosts.size < 2) {
        errors.push(`${context}: multi_source_verified needs two independent source hosts`);
      }
    }
    if (entry.fact_status === "unconfirmed" && entry.tracking !== true) {
      errors.push(`${context}: unconfirmed entries must remain tracking:true`);
    }
    if (entry.time_status === "verified" && !flags?.includes("supplement")) {
      const timeError = verifiedWindowTimeError({
        beijingTime: entry.beijingTime,
        timeEvidenceAt: entry.timeEvidenceAt,
        windowStart: edition.windowStart,
        windowEnd: edition.windowEnd,
      });
      if (timeError) errors.push(`${context}: ${timeError}`);
    }
    if (requiresImages) {
      const hasImage = images.some(asset => hasValidImage(asset, "editorial"));
      const explainsAbsence =
        entry.image_status === "unavailable" &&
        typeof entry.imageNote === "string" &&
        entry.imageNote.trim().length > 0;

      if (!hasImage && !explainsAbsence) {
        errors.push(
          `${path}: entry ${entry.id} needs an editorial image or an unavailable reason`,
        );
      }
    }
  }

  if (edition.schemaVersion === 2) {
    if (!hasValidArchiveTitle(edition.archiveTitle, edition.period)) {
      errors.push(
        `${path}: archiveTitle must match the edition period and contain 8–40 characters`,
      );
    }
    if (
      typeof edition.leadEntryId !== "string" ||
      !ids.has(edition.leadEntryId)
    ) {
      errors.push(`${path}: leadEntryId must reference an entry in this edition`);
    }
  }

  if (requiresImages && !Array.isArray(edition.upcoming)) {
    errors.push(`${path}: upcoming must be an array`);
  } else if (requiresImages) {
    const editionDay = Date.parse(`${edition.date}T00:00:00Z`);
    const upcomingStart = editionDay + 24 * 60 * 60 * 1000;
    const upcomingEnd = editionDay + 15 * 24 * 60 * 60 * 1000;
    for (const item of edition.upcoming) {
      if (!item) {
        errors.push(`${path}: upcoming item must be an object`);
        continue;
      }
      const context = `${path}: upcoming ${item.id}`;
      validateTitle(item.title, context);
      validateSource(item.source, `${context}: source`);
      const releaseDays = String(item.date || "").split(/[／/、,]/).map((value) =>
        upcomingTimestamp(edition.date, value.trim()),
      );
      if (!releaseDays.length || releaseDays.some((releaseDay) =>
        !Number.isFinite(releaseDay) || releaseDay < upcomingStart || releaseDay > upcomingEnd
      )) {
        errors.push(`${context}: date must fall in the next-15-day window`);
      }
      trackLocalMedia(item.cover, context);
      const explainsAbsence =
        item.cover_status === "unavailable" &&
        typeof item.coverNote === "string" &&
        item.coverNote.trim().length > 0;

      if (!hasValidImage(item.cover, "cover") && !explainsAbsence) {
        errors.push(
          `${path}: upcoming ${item.id} needs a cover or an unavailable reason`,
        );
      }
    }
  }

  if (
    !edition.sourceReport ||
    !Array.isArray(edition.sourceReport.checked) ||
    !Array.isArray(edition.sourceReport.limited) ||
    typeof edition.sourceReport.note !== "string"
  ) {
    errors.push(`${path}: sourceReport is required`);
  }
  const strictAudit = edition.plannedAt >= "2026-08-26 00:00";
  if (strictAudit) {
    for (const key of [
      "checkedGroups",
      "trackingResults",
      "excludedMajorCandidates",
      "limitedSources",
    ]) {
      if (!Array.isArray(edition.sourceReport?.[key])) {
        errors.push(`${path}: sourceReport.${key} must be an array`);
      }
    }
    if (!edition.sourceReport?.auditStats || typeof edition.sourceReport.auditStats !== "object") {
      errors.push(`${path}: sourceReport.auditStats is required`);
    }
    if (edition.plannedAt >= "2026-08-27 00:00" &&
        edition.sourceReport?.auditStats?.discoveryQueries > 14) {
      errors.push(`${path}: discoveryQueries exceeds the hard limit of 14`);
    } else if (edition.sourceReport?.auditStats?.discoveryQueries > 14) {
      warnings.push(`${path}: historical discoveryQueries exceeded 14`);
    }
    if (!Array.isArray(edition.tracking) || edition.tracking.length !== 0) {
      errors.push(`${path}: top-level tracking must remain an empty compatibility array`);
    }
  }
  return ids;
}

const manifest = (await readJson("manifest.json"))?.value;
const latest = await readJson("latest.json");
if (latest) validateEdition(latest.value, "latest.json");

if (!manifest) {
  if (manifest !== undefined) errors.push("manifest.json: manifest must be an object");
} else {
  if (manifest.schemaVersion !== 1) errors.push("manifest.json: schemaVersion must be 1");
  if (!Array.isArray(manifest.editions) || manifest.editions.length === 0) {
    errors.push("manifest.json: editions must be a non-empty array");
  } else {
    const seen = new Set();
    let previousIssue = null;
    let latestId, latestArchive;

    for (const item of manifest.editions) {
      if (typeof item?.id !== "string") {
        errors.push("manifest.json: each edition needs an id");
        continue;
      }
      if (seen.has(item.id)) errors.push(`manifest.json: duplicate id ${item.id}`);
      seen.add(item.id);
      if (!hasValidArchiveTitle(item.archiveTitle, item.period)) {
        errors.push(`manifest.json: invalid archiveTitle for ${item.id}`);
      }
      if (typeof item.leadEntryId !== "string" || item.leadEntryId.length === 0) {
        errors.push(`manifest.json: missing leadEntryId for ${item.id}`);
      }
      if (!/^archive\/\d{4}\/\d{2}\/\d{4}-\d{2}-\d{2}-(am|pm|daily)\.json$/.test(item.path ?? "")) {
        errors.push(`manifest.json: invalid archive path for ${item.id}`);
        continue;
      }
      if (previousIssue !== null && item.issueNumber !== previousIssue + 1) {
        errors.push(`manifest.json: issue ${item.issueNumber} is not continuous`);
      }
      previousIssue = item.issueNumber;

      const snapshot = await readJson(item.path);
      // Authorized backfills keep increasing issue numbers but can have older dates.
      if (!latestId || item.id.localeCompare(latestId) > 0) {
        latestId = item.id;
        latestArchive = snapshot;
      }
      if (snapshot) {
        const archived = snapshot.value;
        const ids = validateEdition(archived, item.path);
        if (!ids) continue;
        if (archived.id !== item.id || archived.issueNumber !== item.issueNumber) {
          errors.push(`manifest.json: metadata mismatch for ${item.id}`);
        }
        if (!ids.has(item.leadEntryId)) {
          errors.push(`manifest.json: leadEntryId is not in archive ${item.id}`);
        }
        if (
          archived.schemaVersion === 2 &&
          (archived.archiveTitle !== item.archiveTitle ||
            archived.leadEntryId !== item.leadEntryId)
        ) {
          errors.push(`manifest.json: archive title metadata mismatch for ${item.id}`);
        }
      }
    }

    if (manifest.latest !== latestId) {
      errors.push("manifest.json: latest must reference the chronologically latest edition");
    }
    if (latest && latestArchive && latest.text !== latestArchive.text) {
      if (JSON.stringify(latest.value) !== JSON.stringify(latestArchive.value)) {
        errors.push("latest.json must match the latest archived edition");
      }
      errors.push("latest.json must be byte-identical to the latest archived edition");
    }
  }
}

async function validateMediaFile([url, context]) {
  const issues = [];
  try {
    const info = await stat(resolve("public", url));
    if (!info.isFile()) issues.push(`${context}: media path is not a file: ${url}`);
    if (info.size > 500 * 1024) {
      issues.push(`${context}: media exceeds 500 KB: ${url}`);
    }
  } catch (error) {
    issues.push(`${context}: missing local media ${url}: ${error.message}`);
  }
  return issues;
}

for (const issues of await mapFileBatches([...mediaFiles], validateMediaFile)) {
  errors.push(...issues);
}

if (errors.length > 0) {
  console.error(errors.map((error) => `- ${error}`).join("\n"));
  process.exit(1);
}

if (warnings.length > 0) {
  console.warn(warnings.map((warning) => `- warning: ${warning}`).join("\n"));
}

console.log(`Validated ${manifest.editions.length} archived edition(s).`);
