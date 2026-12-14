import type { BriefEdition, BriefEntry, SectionKey } from "../types";
import { readingLead } from "../lib/reading";

function departmentId(key: SectionKey) {
  if (key === "focus") return "focus-news";
  if (key === "upcoming") return "release-news";
  return key;
}

// Each story owns one article. All other appearances (including a second
// showcase or the lead referenced by an event) are links to that article.
export function readingPlan(edition?: BriefEdition) {
  const lead = edition && readingLead(edition);
  const entries = edition?.entries ?? [];
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const featured = new Set<BriefEntry>();
  const showcases = (edition?.showcases ?? []).map((group) => {
    const rows = [];
    for (const id of new Set(group.entryIds)) {
      const entry = byId.get(id);
      if (!entry) continue;
      const full = Boolean(entry.showcaseBrief && entry !== lead && !featured.has(entry));
      if (full) featured.add(entry);
      rows.push({ entry, full });
    }
    return { group, rows };
  });

  const departments = new Map<SectionKey, BriefEntry[]>();
  for (const entry of entries) {
    if (entry === lead) continue;
    // Preserve the editorial order even if a section opens with a showcase.
    if (!departments.has(entry.section)) departments.set(entry.section, []);
    if (!featured.has(entry)) departments.get(entry.section)!.push(entry);
  }
  const sections = Array.from(departments, ([key, entries]) => ({ key, entries, id: departmentId(key) })).filter(
    ({ entries }) => entries.length
  );
  // Keyboard order and contents follow the actual page, not the input file.
  const stories = [...(lead ? [lead] : []), ...sections.flatMap(({ entries }) => entries), ...featured];
  const positions = new Map(stories.map((entry, index) => [entry.id, index]));
  return { lead, sections, showcases, stories, positions };
}
