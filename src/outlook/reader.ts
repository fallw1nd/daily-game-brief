import { readWeekly, weeklyDates, type WeeklyIssue } from "../weekly/catalog";
import { shiftDay } from "../lib/calendar-dates";
import { selectStory } from "./story";
import { buildReview } from "./review";

type Catalog = { weeklyDates: readonly string[]; readWeekly: (end: string) => Promise<WeeklyIssue> };

export function createOutlookReader(catalog: Catalog, clock: () => number = Date.now) {
  const dates = Object.freeze([...new Set(catalog.weeklyDates)].sort().reverse());
  const allowed = new Set(dates);
  // Coalesce concurrent readers. The import itself is cached by the browser;
  // don't accumulate a second permanent history or pin a failed promise.
  const inflight = new Map<string, Promise<WeeklyIssue>>();
  function read(end: string) {
    if (!allowed.has(end)) throw new Error("Unknown outlook date");
    const active = inflight.get(end);
    if (active) return active;
    const task = catalog.readWeekly(end).then(issue => {
      if (issue.end !== end || issue.mode === "pilot") throw new Error("Not a published outlook");
      return issue;
    }).finally(() => inflight.delete(end));
    inflight.set(end, task);
    return task;
  }
  const date = (end: string) => end === "latest" ? dates[0] : end;

  async function loadOutlook(end = "latest") {
    return selectStory(await read(date(end)));
  }

  async function loadReview(end = "latest") {
    const selected = date(end);
    const issue = await read(selected);
    const previousEnd = shiftDay(issue.start, -1);
    const [previous, next] = await Promise.all([
      allowed.has(previousEnd) ? read(previousEnd) : undefined,
      allowed.has(issue.until) ? read(issue.until) : undefined,
    ]);
    return buildReview(issue, previous, next, clock());
  }
  return { dates, loadOutlook, loadReview, clock };
}

export type OutlookReader = ReturnType<typeof createOutlookReader>;
export const reader = createOutlookReader({ weeklyDates, readWeekly });
export const { dates: outlookDates, loadOutlook, loadReview } = reader;
