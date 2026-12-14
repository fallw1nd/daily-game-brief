import { hasVerifiedDate, type WeeklyIssue, type WeeklySource } from "../weekly/catalog";
import { citations, selectStory, topics, type Check, type Forecast, type Highlight, type OutlookSource, type Sources } from "./story";

export const reviewDeadline = (until: string) => Date.parse(until + "T10:10:00+08:00");

export interface OutlookResult {
  key: string;
  end: string;
  until: string;
  forecast: Forecast;
  status: "pending" | "awaiting" | "reviewed";
  check: Check | null;
}

export interface Followup {
  previousEnd: string;
  end: string;
  original: Highlight;
  update: Highlight;
}

export interface OutlookReview {
  end: string;
  results: OutlookResult[];
  followups: Followup[];
  sources: Sources;
}

function links(row: WeeklySource) {
  return row.links.map(({ url }) => {
    const u = new URL(url);
    u.hash = "";
    for (const k of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid$|gclid$)/i.test(k)) u.searchParams.delete(k);
    }
    u.searchParams.sort();
    return u.href;
  });
}

function newEvidence(before: WeeklyIssue, priorRefs: string[], after: WeeklyIssue, refs: string[]) {
  const keys = topics(before, priorRefs);
  const oldLinks = new Set(priorRefs.flatMap(ref => links(before.sources[ref])));
  const title = (s: WeeklySource) => s.headline.normalize("NFKC").replace(/\s/g, "");
  const oldTitles = new Set(priorRefs.map(ref => title(before.sources[ref])));
  return refs.filter(ref => {
    const row = after.sources[ref];
    return row.day >= after.start && !row.rumor && keys.has(row.topic ?? "")
      && hasVerifiedDate(row) && !oldTitles.has(title(row))
      && !priorRefs.includes(ref) && links(row).every(url => !oldLinks.has(url));
  });
}

// A follow-up can be useful even if no prediction was made. It is never
// assigned a verdict just because a topic appeared again.
function followup(before: WeeklyIssue, after: WeeklyIssue): Followup[] {
  const { lead, prediction } = selectStory(before);
  if (prediction) return [];
  const candidates = after.followup ? [after.followup, ...after.highlights] : after.highlights;
  const update = candidates.find(h => newEvidence(before, lead.refs, after, h.refs).length > 0);
  return update ? [{ previousEnd: before.end, end: after.end, original: lead, update }] : [];
}

function results(before: WeeklyIssue, after: WeeklyIssue | undefined, now: number): OutlookResult[] {
  if (after && (after.end !== before.until || after.reviews.length !== before.forecasts.length)) {
    throw new Error("Incomplete forecast review");
  }
  return before.forecasts.map(forecast => {
    const check = after?.reviews.find(r => r.previousEnd === before.end && r.id === forecast.id) ?? null;
    if (after) {
      if (!check || check.claim !== forecast.claim || check.subject !== forecast.subject) {
        throw new Error("Review does not match the original prediction");
      }
      const keys = topics(before, forecast.refs);
      if (check.refs.some(ref => !keys.has(after.sources[ref].topic ?? ""))) {
        throw new Error("Unrelated review citation");
      }
      if (check.verdict !== "尚无法判断" && (!check.quote?.trim() || check.refs.some(ref => after.sources[ref].rumor)
        || !newEvidence(before, forecast.refs, after, check.refs).length)) {
        throw new Error("Missing evidence for review");
      }
    }
    const due = reviewDeadline(before.until);
    return {
      key: before.end + "/" + forecast.id, end: before.end, until: before.until,
      forecast, check, status: check ? "reviewed" : now < due ? "pending" : "awaiting",
    };
  });
}

// The same report can have different excerpts in adjacent issues. Prefer the
// selected week's excerpt, but never let an ID point at two different reports.
function reviewSources(...groups: Sources[]): Sources {
  const entries = new Map<string, OutlookSource>();
  for (const group of groups) {
    for (const row of Object.values(group)) {
      const known = entries.get(row.ref);
      if (known && (known.editionId !== row.editionId || known.headline !== row.headline || known.grade !== row.grade)) {
        throw new Error("Conflicting review citations");
      }
      if (!known) entries.set(row.ref, row);
    }
  }
  return Object.fromEntries(entries);
}

/** Called only on explicit review. Never merge later material into the story. */
export function buildReview(
  issue: WeeklyIssue, previous: WeeklyIssue | undefined, following: WeeklyIssue | undefined, now: number,
): OutlookReview {
  if (!previous && issue.reviews.length) throw new Error("Missing original predictions");
  const prior = previous ? results(previous, issue, now) : [];
  const current = results(issue, following, now);
  const updates = previous ? followup(previous, issue) : [];
  const later = following ? followup(issue, following) : [];
  const originalRefs = prior.flatMap(r => r.forecast.refs).concat(updates.flatMap(r => r.original.refs));
  const hereRefs = current.flatMap(r => r.forecast.refs).concat(
    prior.flatMap(r => r.check?.refs ?? []), updates.flatMap(r => r.update.refs), later.flatMap(r => r.original.refs));
  const laterRefs = current.flatMap(r => r.check?.refs ?? []).concat(later.flatMap(r => r.update.refs));
  return {
    end: issue.end,
    results: [...current, ...prior],
    followups: [...later, ...updates],
    sources: reviewSources(
      citations(issue, hereRefs),
      previous ? citations(previous, originalRefs) : {},
      following ? citations(following, laterRefs) : {},
    ),
  };
}
