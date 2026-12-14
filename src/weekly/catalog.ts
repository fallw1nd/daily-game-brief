import type { FactStatus, ImageAsset } from "../types";
import { shiftDay } from "../lib/calendar-dates";
import { validEditionId } from "../lib/edition-order";

export interface WeeklySource {
  editionId: string;
  /** Canonical news-trail key. Older exports may only have a citation ID. */
  topic?: string;
  day: string;
  headline: string;
  excerpt?: string;
  grade: FactStatus;
  time: string;
  rumor: boolean;
  links: { label: string; url: string }[];
}

export interface WeeklyIssue {
  version: 1;
  mode: "ai" | "editorial" | "pilot" | "extract";
  start: string;
  end: string;
  until: string;
  storyCount: number;
  image?: ImageAsset;
  highlights: { title: string; body: string; unknown: string; refs: string[]; image?: ImageAsset }[];
  /** A verified archive excerpt used only for follow-up, not an additional lead. */
  followup?: WeeklyIssue["highlights"][number];
  schedule: { date: string; title: string; ref: string }[];
  forecasts: {
    id: string; subject: string; claim: string; why: string; change: string; check: string;
    confidence: "低" | "中"; refs: string[];
  }[];
  reviews: {
    previousEnd: string; id: string; subject: string; claim: string; verdict: "验证" | "证伪" | "尚无法判断";
    reason: string; quote?: string; refs: string[];
  }[];
  sources: Record<string, WeeklySource>;
}

type Loader = () => Promise<WeeklyIssue>;
const validURL = (value: string) => {
  try {
    if (typeof value !== "string" || !/^https:\/\/[^\s\\]+$/i.test(value)) return false;
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch { return false; }
};

const validDay = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day))
  && new Date(day).toISOString().slice(0, 10) === day;
export const hasVerifiedDate = (source: WeeklySource) => source.time === "verified" || source.time === "date_only";
const copy = (value: unknown) => typeof value === "string" && value.trim().length > 0;
const validId = (value: string) => typeof value === "string" && /^[\w-]+$/.test(value);
const validImage = (image?: ImageAsset) => image === undefined || (
  image.kind === "editorial" && /^media\/briefs\/[\w/-]+\.(jpg|jpeg|webp|png)$/i.test(image.url)
  && validURL(image.sourceUrl) && copy(image.alt) && copy(image.credit)
);

// Validate before handing data to React. A malformed issue goes through the
// reader's retry state instead of taking down the application.
function assertIssue(issue: WeeklyIssue, end: string, trial: boolean) {
  if (issue.version !== 1 || issue.end !== end || issue.start !== shiftDay(end, -6) || issue.until !== shiftDay(end, 7)
      || !Number.isInteger(issue.storyCount) || issue.storyCount < 1 ||
      !(trial ? issue.mode === "pilot" : ["ai", "editorial", "extract"].includes(issue.mode)) ||
      !Array.isArray(issue.highlights) || !issue.highlights.length || issue.highlights.length > 6 ||
      !Array.isArray(issue.schedule) || issue.schedule.length > 6 ||
      !Array.isArray(issue.forecasts) || issue.forecasts.length > (issue.mode === "extract" ? 0 : 3) ||
      !Array.isArray(issue.reviews) || issue.reviews.length > 3) throw new Error("Invalid issue");
  const highlights = issue.followup === undefined ? issue.highlights : [...issue.highlights, issue.followup];
  if (!validImage(issue.image) || !highlights.every(h => validImage(h.image))) throw new Error("Invalid image");
  function sources(refs: string[], optional = false) {
    if (!Array.isArray(refs) || (!optional && !refs.length) || refs.length > 6 || new Set(refs).size !== refs.length) {
      throw new Error("Invalid citation");
    }
    return refs.map(ref => {
      const s = issue.sources[ref];
      if (!validId(ref) || !Object.hasOwn(issue.sources, ref) || !validEditionId(s.editionId) ||
          s.day !== s.editionId.slice(0, 10) || s.day > end || !copy(s.time) ||
          (s.topic !== undefined && !copy(s.topic)) ||
          !copy(s.headline) || (s.excerpt !== undefined && !copy(s.excerpt)) || typeof s.rumor !== "boolean" ||
          s.rumor !== (s.grade === "unconfirmed") || !Array.isArray(s.links) || !s.links.length ||
          s.links.some(link => !copy(link.label) || !validURL(link.url)) ||
          !["unconfirmed", "official", "media_report", "media_relay_official", "multi_source_verified"].includes(s.grade)) {
        throw new Error("Invalid citation");
      }
      return s;
    });
  }
  for (const h of highlights) {
    if (!copy(h.title) || !copy(h.body) || typeof h.unknown !== "string"
        || !sources(h.refs).some(s => !s.rumor && s.day >= issue.start)) throw new Error("Invalid highlight");
  }
  const events = new Set<string>();
  for (const event of issue.schedule) {
    const [source] = sources([event.ref]);
    const key = JSON.stringify([source.topic ?? event.ref, event.date]);
    if (!copy(event.title) || !validDay(event.date) || event.date <= end || event.date > issue.until
        || source.rumor || !hasVerifiedDate(source) || events.has(key)) throw new Error("Invalid schedule");
    events.add(key);
  }
  issue.forecasts.forEach((p, i) => {
    const rows = sources(p.refs);
    if (p.id !== "p" + (i + 1) || ![p.subject, p.claim, p.why, p.change, p.check].every(copy)
        || !["低", "中"].includes(p.confidence) || rows.some(s => s.rumor)
        || !rows.some(hasVerifiedDate) || (!trial && "measure" in p)) throw new Error("Invalid forecast");
  });
  issue.reviews.forEach((r, i) => {
    const rows = sources(r.refs, true);
    // Only the isolated pilot catalogue supports a computed coverage verdict.
    const resolved = !trial && r.verdict !== "尚无法判断";
    if (r.id !== "p" + (i + 1) || r.previousEnd !== shiftDay(end, -7) || ![r.subject, r.claim, r.reason].every(copy)
        || (r.quote !== undefined && !copy(r.quote)) || !["验证", "证伪", "尚无法判断"].includes(r.verdict)
        || rows.some(s => s.day < issue.start)
        || (resolved && (!rows.length || rows.some(s => s.rumor || !hasVerifiedDate(s))
          || !r.quote || [...r.quote.trim()].length < 6))) throw new Error("Invalid review");
  });
}

// Only the test harness opts in to a separate set of trial fixtures. A query
// can select an existing Sunday, never a file path or a different catalog.
export function weeklyCatalog(files: Record<string, Loader>, trial = false) {
  const byDate = new Map(Object.entries(files).flatMap(([path, load]) => {
    const date = path.match(/\/(\d{4}-\d{2}-\d{2})\.json$/)?.[1];
    return path.includes(trial ? "/pilots/" : "/editions/") && date && validDay(date) && new Date(date).getUTCDay() === 0
      ? [[date, load] as const] : [];
  }));
  async function readWeekly(end: string): Promise<WeeklyIssue> {
    const load = byDate.get(end);
    if (!load) throw new Error("Unknown issue");
    const issue = await load();
    assertIssue(issue, end, trial);
    return issue;
  }
  return { weeklyDates: [...byDate.keys()].sort().reverse(), readWeekly };
}

export const { weeklyDates, readWeekly } = weeklyCatalog(
  import.meta.glob<WeeklyIssue>("../generated/weekly/editions/*.json", { import: "default" })
);
