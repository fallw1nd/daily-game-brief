import type { BriefSearchEntry, EditionPeriod } from "../types";

export interface CatchupRange { start: string; end: string; }
export interface CatchupFilter extends CatchupRange { topic?: string; }
export interface CatchupTopic { key: string; label: string; count: number; }

const dayMilliseconds = 24 * 60 * 60 * 1000;
const periodOrder: Record<EditionPeriod, number> = { am: 0, daily: 1, pm: 2 };

// Display-only, individually reviewed identities. See docs/READING_SAMPLE.md.
// Never derive these mappings from similar names or the translation registry.
const reviewedTopicAliases = new Map([
  ["gta-6", "grand-theft-auto-vi"],
  ["gta 6 all the major new details", "grand-theft-auto-vi"],
  ["twitch ceo says gta 6 multiplayer will", "grand-theft-auto-vi"],
  ["phantom blade zero", "phantom-blade-zero"],
  ["steam-4115450", "phantom-blade-zero"],
  ["from the anime to the game free", "cyberpunk-2077"],
]);

export function resolveCatchupTopic(key: string): string {
  return reviewedTopicAliases.get(key) ?? key;
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Only real, four-digit Gregorian calendar dates are accepted. */
export function validCatchupDate(value: string): boolean {
  if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** A seven-day range includes the end date and the six preceding UTC dates. */
export function catchupRange(end: string, days: number): CatchupRange {
  if (!validCatchupDate(end) || !Number.isSafeInteger(days) || days < 1) return { start: "", end: "" };
  const startDate = new Date(new Date(`${end}T00:00:00.000Z`).getTime() - (days - 1) * dayMilliseconds);
  if (!Number.isFinite(startDate.getTime())) return { start: "", end: "" };
  const start = startDate.toISOString().slice(0, 10);
  return validCatchupDate(start) ? { start, end } : { start: "", end: "" };
}

/** Only reviewed key aliases join topics; otherwise retain exact canonical identity. */
export function topicKey(entry: Partial<Pick<BriefSearchEntry, "titleKey" | "titleEn">>): string {
  const canonical = entry.titleKey?.trim();
  if (canonical) return resolveCatchupTopic(canonical);
  const title = entry.titleEn?.trim().normalize("NFC").replace(/\s+/g, " ").toLowerCase();
  return title ? `title:${title}` : "";
}

/** The first AM edition used a missing-data explanation in the platform field. */
export function platformNoteOnly({ platforms }: Pick<BriefSearchEntry, "platforms">): boolean {
  return platforms.length === 1 && platforms[0] === "原始早报未单列";
}

export function topicLabel(entry: BriefSearchEntry, english: boolean): string {
  const preferred = english ? entry.titleEn : entry.titleZhCn;
  const fallback = english ? entry.titleZhCn : entry.titleEn;
  return preferred?.trim() || fallback?.trim() || entry.headline.trim() || (english ? "Untitled topic" : "未命名主题");
}

function oldestFirst(a: BriefSearchEntry, b: BriefSearchEntry): number {
  return compareText(a.date, b.date)
    || periodOrder[a.period] - periodOrder[b.period]
    || compareText(a.editionId, b.editionId)
    || compareText(a.entryId, b.entryId)
    || a.issueNumber - b.issueNumber
    || compareText(topicKey(a), topicKey(b))
    || compareText(a.headline, b.headline);
}

/** All supplied topics are retained, including companies and events as themselves. */
export function catchupTopics(entries: readonly BriefSearchEntry[], english: boolean): CatchupTopic[] {
  const topics = new Map<string, { entry: BriefSearchEntry; count: number }>();
  for (const entry of entries) {
    const key = topicKey(entry);
    if (!key) continue;
    const existing = topics.get(key);
    if (existing) {
      existing.count += 1;
      // Prefer the latest published label, independent of input order.
      if (oldestFirst(existing.entry, entry) < 0) existing.entry = entry;
    } else {
      topics.set(key, { entry, count: 1 });
    }
  }
  const collator = new Intl.Collator(english ? "en" : "zh-CN");
  return [...topics].map(([key, { entry, count }]) => ({ key, label: topicLabel(entry, english), count }))
    .sort((a, b) => b.count - a.count || collator.compare(a.label, b.label) || compareText(a.key, b.key));
}

/** Inclusive archive dates, not generation timestamps or late issue allocation. */
export function filterCatchup(entries: readonly BriefSearchEntry[], { start, end, topic }: CatchupFilter): BriefSearchEntry[] {
  if (!validCatchupDate(start) || !validCatchupDate(end) || start > end) return [];
  const selectedTopic = topic ? resolveCatchupTopic(topic) : "";
  return entries.filter((entry) => validCatchupDate(entry.date)
    && entry.date >= start && entry.date <= end
    && (!selectedTopic || topicKey(entry) === selectedTopic))
    .sort(oldestFirst);
}

/** Flip the edition order without reversing the stories inside the same issue. */
export function newestEditionsFirst(entries: readonly BriefSearchEntry[]) {
  return [...entries].sort((a, b) => compareText(b.date, a.date) || periodOrder[b.period] - periodOrder[a.period]);
}

/** Date coverage comes from usable archive stories, independent of source ordering. */
export function catchupCoverage(entries: readonly BriefSearchEntry[]) {
  let earliest = "";
  let latest = "";
  const stories = entries.filter(({ date }) => {
    if (!validCatchupDate(date)) return false;
    if (date > latest) latest = date;
    if (!earliest || date < earliest) earliest = date;
    return true;
  });
  return { stories, earliest, latest };
}

/** Reuse the already sorted window. Counts need no localized labels or collation. */
export function catchupCounts(entries: readonly BriefSearchEntry[]) {
  const counts = new Map<string, number>();
  for (const story of entries) {
    const key = topicKey(story);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

// For a Roman suffix, require BOTH a reviewed numeric alias and the same
// suffix in the canonical key. Never infer an identity from initials alone.
function reviewedNumberedTopic(term: string, key?: string) {
  let suffix = "";
  if (!key) {
    const roman = /^([a-z]{2,}?)[ -]?([ivx]{1,4})$/.exec(term);
    if (!roman) return;
    const number = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"].indexOf(roman[2]) + 1;
    if (!number) return;
    key = roman[1] + "-" + number;
    suffix = "-" + roman[2];
  }
  const topic = resolveCatchupTopic(key);
  if (topic !== key && topic.endsWith(suffix)) return topic;
}

// A missing space before a model number is common on mobile. Only allow
// this variation for a complete numbered name, never by collapsing unrelated
// words or fields. Return the spelling that actually occurs for highlighting.
export function searchKeyword(term: string) {
  const name = /^([a-z]{2,}(?: [a-z]+)*)([ -]?)(\d{1,4})$/.exec(term);
  const alternate = name && name[2] !== "-" ? name[1] + (name[2] ? "" : " ") + name[3] : "";
  return {
    spelling(text: string) {
      if (text.includes(term)) return term;
      if (!alternate) return;
      // Do not extend "Switch2" to "Switch 20" or "PS 5" to "FPS5".
      for (let i = text.indexOf(alternate); i !== -1; i = text.indexOf(alternate, i + 1)) {
        if (!/[a-z0-9]/.test(text.charAt(i - 1) + text.charAt(i + alternate.length))) return alternate;
      }
    },
    topic: reviewedNumberedTopic(term, name ? name[1] + "-" + name[3] : undefined),
  };
}

function normalizedName(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Match each published pair of names, including old names. Never infer identity from a match. */
export function createTopicFinder(entries: readonly BriefSearchEntry[]) {
  const fields = entries.map(entry => ({
    key: topicKey(entry),
    names: normalizedName([entry.titleZhCn, entry.titleEn, entry.titleKey].filter(Boolean).join("\0")),
  }));
  return (query: string) => {
    const term = normalizedName(query);
    const words = term.split(" ").filter(Boolean);
    const { topic, spelling } = searchKeyword(term);
    const matches = new Set<string>();
    for (const { key, names } of fields) {
      if (key && (key === topic || words.every(word => names.includes(word)) || spelling(names))) matches.add(key);
    }
    return matches;
  };
}

export function matchingCatchupTopicKeys(entries: readonly BriefSearchEntry[], query: string): Set<string> {
  return createTopicFinder(entries)(query);
}
