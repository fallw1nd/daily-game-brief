import { readingHref } from "../lib/reading";
import type { WeeklyIssue, WeeklySource } from "../weekly/catalog";

export type Highlight = WeeklyIssue["highlights"][number];
export type Forecast = WeeklyIssue["forecasts"][number];
export type Check = WeeklyIssue["reviews"][number];
export type OutlookSource = WeeklySource & { ref: string; href: string };
export type Sources = Readonly<Record<string, OutlookSource>>;

export interface Outlook {
  start: string;
  end: string;
  until: string;
  storyCount: number;
  mode: Exclude<WeeklyIssue["mode"], "pilot">;
  lead: Highlight;
  prediction: Forecast | null;
  /** An unresolved question, not a forecast or a verdict. */
  watch: string | null;
  schedule: WeeklyIssue["schedule"];
  sources: Sources;
}

export function citations(issue: WeeklyIssue, refs: string[]): Sources {
  return Object.fromEntries([...new Set(refs)].map(ref => {
    const row = issue.sources[ref];
    return [ref, { ...row, ref, href: readingHref(row.editionId, ref) }];
  }));
}

// No title matching. Identical display names can refer to different entities.
// An unconfirmed mention or a missing topic must never connect two subjects.
export function topics(issue: WeeklyIssue, refs: string[]) {
  const keys = new Set<string>();
  for (const ref of refs) {
    const { topic, rumor } = issue.sources[ref];
    if (!rumor && topic && !topic.startsWith("entry:")) keys.add(topic);
  }
  return keys;
}

// A single well-supported line of reasoning is enough for the main reader.
// Legacy issues can have several separate stories and forecasts. Prefer direct
// overlap in the evidence, then the same topic. Never use a future review to rank.
export function selectStory(issue: WeeklyIssue): Outlook {
  const { mode, start, end, until, storyCount } = issue;
  if (mode === "pilot") throw new Error("Trial data is not a published outlook");
  let lead = issue.highlights[0];
  let prediction: Forecast | null = null;
  let score = 0;
  for (const highlight of issue.highlights) {
    const keys = topics(issue, highlight.refs);
    for (const forecast of issue.forecasts) {
      const sameReport = forecast.refs.some(ref => highlight.refs.includes(ref));
      const sameTopic = [...topics(issue, forecast.refs)].some(topic => keys.has(topic));
      const rank = sameReport ? 2 : sameTopic ? 1 : 0;
      if (rank <= score) continue;
      lead = highlight;
      prediction = forecast;
      score = rank;
    }
  }
  const keys = topics(issue, lead.refs);
  const schedule = issue.schedule.filter(item =>
    lead.refs.includes(item.ref) || keys.has(issue.sources[item.ref].topic ?? ""));
  const refs = [...lead.refs, ...(prediction?.refs ?? []), ...schedule.map(s => s.ref)];
  return {
    start, end, until, storyCount, mode,
    lead: lead === issue.highlights[0] && issue.image ? { ...lead, image: issue.image } : lead,
    prediction, watch: prediction ? null : lead.unknown.trim() || null,
    schedule, sources: citations(issue, refs),
  };
}
