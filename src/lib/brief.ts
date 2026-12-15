import type {
  BriefEdition,
  BriefEntry,
  BriefSearchEntry,
  EditionPeriod,
  FactStatus,
  SectionKey,
} from "../types";
import { matchesEditionDate } from "./edition-order";
import { searchKeyword, topicKey } from "./catchup";

export function entriesForSection(
  entries: BriefEntry[],
  section: SectionKey,
): BriefEntry[] {
  return entries.filter((entry) => entry.section === section);
}

function beijingMinuteTimestamp(value: string): number {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(value)) return NaN;
  const minute = value.replace(" ", "T");
  const date = new Date(minute + ":00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 16) !== minute) return NaN;
  return date.getTime() - 8 * 60 * 60 * 1000;
}

function preciseTimestamp(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/.test(value)) return NaN;
  if (!Number.isFinite(beijingMinuteTimestamp(value.slice(0, 16).replace("T", " ")))) return NaN;
  return Date.parse(value);
}

export function isEntryInsideEditionWindow(
  entry: BriefEntry,
  edition: BriefEdition,
): boolean {
  if (entry.entry_flags.includes("supplement")) return false;
  // Archives contain both local Beijing minutes and offset-qualified ISO instants.
  const displayTime = entry.beijingTime.includes("T")
    ? preciseTimestamp(entry.beijingTime)
    : beijingMinuteTimestamp(entry.beijingTime);
  let eventTime = displayTime;
  if (entry.timeEvidenceAt) {
    eventTime = preciseTimestamp(entry.timeEvidenceAt);
    if (Math.floor(eventTime / 60_000) !== Math.floor(displayTime / 60_000)) return false;
  }
  const windowStart = beijingMinuteTimestamp(edition.windowStart);
  const windowEnd = beijingMinuteTimestamp(edition.windowEnd);
  return (
    [eventTime, windowStart, windowEnd].every(Number.isFinite) &&
    eventTime > windowStart &&
    eventTime <= windowEnd
  );
}

type ValidationOptions = {
  requireEnvelope?: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function optionalText(value: unknown) {
  return value == null || typeof value === "string";
}

export function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === "string");
}

const factStatuses = new Set<string>([
  "official", "media_report", "media_relay_official", "multi_source_verified", "unconfirmed",
] satisfies FactStatus[]);
const sections = new Set<string>([
  "focus", "releases", "reviews", "news", "industry", "features", "rumors", "observations",
  "upcoming", "tracking", "search-report",
] satisfies SectionKey[]);

export function isFactStatus(value: unknown): value is FactStatus {
  return typeof value === "string" && factStatuses.has(value);
}

function readableTitle(value: unknown) {
  // Some early stories have an original Japanese title and no English title.
  return isRecord(value) && typeof value.title_key === "string" &&
    optionalText(value.title_en) && optionalText(value.title_zh_cn) &&
    [value.title_en, value.title_zh_cn, value.title_ja].some(name => typeof name === "string" && name.trim());
}

function validSource(value: unknown) {
  return isRecord(value) && typeof value.label === "string" && value.label.trim().length > 0 &&
    typeof value.url === "string" && /^https:\/\/[^/\s]+/.test(value.url) &&
    (value.kind === "primary" || value.kind === "secondary" || value.kind === "discovery");
}

export function readableSourceReport(value: unknown) {
  if (!isRecord(value) || !isStringList(value.checked) || !isStringList(value.limited) || typeof value.note !== "string") return false;
  const review = value.calendarReview;
  if (review == null) return true;
  return isRecord(review) && [review.pages, review.platforms].every(rows =>
    Array.isArray(rows) && rows.every(row => row?.status === "reviewed" || row?.status === "deferred"));
}

function hasUsableImage(value: unknown, kind: "editorial" | "cover"): boolean {
  if (!isRecord(value) || value.placeholder === true) return false;
  return (
    typeof value.url === "string" &&
    /^(?:https:\/\/[^/\s]+|media\/\S+)/.test(value.url) &&
    typeof value.alt === "string" &&
    value.alt.trim().length > 0 &&
    typeof value.credit === "string" &&
    value.credit.trim().length > 0 &&
    typeof value.sourceUrl === "string" &&
    /^https:\/\/[^/\s]+/.test(value.sourceUrl) &&
    value.kind === kind
  );
}

function archivePrefix(period: EditionPeriod): string {
  if (period === "am") return "早报｜";
  if (period === "pm") return "晚报｜";
  return "日报｜";
}

export function validateEdition(
  value: unknown,
  options: ValidationOptions = {},
): string[] {
  const errors: string[] = [];
  if (!isRecord(value)) return ["edition must be an object"];

  const edition = value as Partial<BriefEdition>;
  if (options.requireEnvelope && edition.schemaVersion !== 1 && edition.schemaVersion !== 2) {
    errors.push("edition schemaVersion must be 1 or 2");
  }
  if (typeof edition.id !== "string" || typeof edition.date !== "string" || typeof edition.period !== "string") {
    errors.push("edition id, date, and period are required");
  } else if (!matchesEditionDate(edition.id, edition.date, edition.period)) {
    errors.push("edition id must match date and period");
  }
  if (![edition.plannedAt, edition.generatedAt, edition.nextEditionAt, edition.archiveTitle].every(optionalText)) {
    errors.push("edition metadata must be text");
  }
  if (options.requireEnvelope && !(beijingMinuteTimestamp(edition.windowEnd ?? "") > beijingMinuteTimestamp(edition.windowStart ?? ""))) {
    errors.push("edition window must have ordered Beijing minutes");
  }
  if (edition.period === "daily" && edition.schemaVersion !== 2) {
    errors.push("Daily canonical editions must use schemaVersion 2");
  }
  if (!Number.isInteger(edition.issueNumber) || Number(edition.issueNumber) < 1) {
    errors.push("edition issueNumber must be a positive integer");
  }
  if (!Array.isArray(edition.entries)) {
    errors.push("edition entries must be an array");
    return errors;
  }

  const ids = new Set<string>();

  for (const entry of edition.entries) {
    if (!isRecord(entry) || typeof entry.id !== "string" || !entry.id.trim()) {
      errors.push("every entry must have a string id");
      continue;
    }
    if (ids.has(entry.id)) errors.push(`duplicate entry id: ${entry.id}`);
    ids.add(entry.id);

    const copy = [entry.headline, entry.summary, entry.beijingTime, entry.timeNote, entry.verification, entry.region];
    if (!readableTitle(entry.title) || !sections.has(entry.section) || !isFactStatus(entry.fact_status) ||
        !isStringList(copy) || !optionalText(entry.releaseType) || !optionalText(entry.imageNote) ||
        !isStringList(entry.platforms) || !isStringList(entry.entry_flags)) {
      errors.push(`entry is not readable: ${entry.id}`);
    }
    if (!Array.isArray(entry.sources) || !entry.sources.length || !entry.sources.every(validSource)) {
      errors.push(`entry needs valid HTTPS sources: ${entry.id}`);
    } else if (entry.fact_status === "official" && !entry.sources.some(source => source.kind === "primary")) {
      errors.push(`official entry without primary source: ${entry.id}`);
    }
    if (entry.images != null && (!Array.isArray(entry.images) ||
        entry.images.some(asset => !asset?.placeholder && !hasUsableImage(asset, "editorial")))) {
      errors.push(`entry has invalid editorial media: ${entry.id}`);
    }
    if (edition.schemaVersion === 2) {
      const hasImage = Array.isArray(entry.images) && entry.images.some(asset => asset && !asset.placeholder);
      const explainsAbsence =
        entry.image_status === "unavailable" &&
        typeof entry.imageNote === "string" &&
        entry.imageNote.trim().length > 0;

      if (!hasImage && !explainsAbsence) {
        errors.push(`entry needs an editorial image or an unavailable reason: ${entry.id}`);
      }
    }
  }

  if (edition.schemaVersion === 2 && edition.period) {
    const expectedPrefix = archivePrefix(edition.period);
    const archiveTitle =
      typeof edition.archiveTitle === "string" ? edition.archiveTitle.trim() : "";

    const length = [...archiveTitle].length;
    if (!archiveTitle.startsWith(expectedPrefix) || length < 8 || length > 40) {
      errors.push(
        `edition archiveTitle must use ${expectedPrefix} and contain 8–40 characters`,
      );
    }
    if (
      typeof edition.leadEntryId !== "string" ||
      !ids.has(edition.leadEntryId)
    ) {
      errors.push("edition leadEntryId must reference an entry in this edition");
    }
  }

  if (!Array.isArray(edition.upcoming)) {
    errors.push("edition upcoming must be an array");
  } else {
    for (const item of edition.upcoming) {
      if (!isRecord(item) || !readableTitle(item.title) || typeof item.date !== "string" ||
          !optionalText(item.id) || !optionalText(item.coverNote) || !optionalText(item.note) ||
          !isStringList(item.platforms) || typeof item.region !== "string" || typeof item.releaseType !== "string" ||
          !validSource(item.source)) {
        errors.push("invalid upcoming item or source");
        continue;
      }
      if (edition.schemaVersion !== 2) continue;
      const explainsAbsence =
        item.cover_status === "unavailable" &&
        typeof item.coverNote === "string" &&
        item.coverNote.trim().length > 0;

      if (!hasUsableImage(item.cover, "cover") && (!explainsAbsence || (item.cover && !item.cover.placeholder))) {
        errors.push(`upcoming needs a cover or an unavailable reason: ${item.id}`);
      }
    }
  }

  if (edition.timezone !== "Asia/Shanghai") {
    errors.push("edition timezone must be Asia/Shanghai");
  }

  if (options.requireEnvelope && !readableSourceReport(edition.sourceReport)) {
    errors.push("edition sourceReport is required");
  }

  return errors;
}

// Keep normalization identical to the archive's highlighting and field hints.
// Use the original copy for rendering, links and topic identity.
export function normalizeArchiveText(text: string): string {
  // Skip ordinary single spaces, by far the most common case in English copy.
  return text.normalize("NFKC").toLowerCase().replace(/\s{2,}|[^\S ]/gu, " ");
}

const searchFields = ["headline", "summary", "titleZhCn", "titleEn", "region"] as const;
const archiveText = new WeakMap<BriefSearchEntry, { raw: (string | undefined)[]; folded: string }>();
const fieldBoundary = "\0";

function searchableFields(entry: BriefSearchEntry): string {
  const saved = archiveText.get(entry);
  if (
    saved &&
    saved.raw.length === searchFields.length + entry.platforms.length &&
    searchFields.every((key, index) => entry[key] === saved.raw[index]) &&
    entry.platforms.every((name, index) => name === saved.raw[searchFields.length + index])
  ) return saved.folded;

  // Normalize once per row. A phrase may not bridge fields or platform labels.
  const raw = searchFields.map(key => entry[key]).concat(entry.platforms);
  const folded = normalizeArchiveText(raw.join(fieldBoundary));
  archiveText.set(entry, { raw, folded });
  return folded;
}

export function searchArchiveEntries(
  entries: BriefSearchEntry[],
  query: string,
): BriefSearchEntry[] {
  const term = normalizeArchiveText(query).trim();
  if (!term || term.includes(fieldBoundary)) return [];

  const { spelling, topic } = searchKeyword(term);
  return entries.filter(entry => spelling(searchableFields(entry)) || (topic && topicKey(entry) === topic));
}
