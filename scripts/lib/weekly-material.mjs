import { validDay } from "./archive-news.mjs";
import { buildNewsTrails, sourceKey } from "./news-trails.mjs";
import { readTrailStories } from "./news-trail-reader.mjs";

export function offsetDay(day, offset) {
  if (!validDay(day)) throw new Error("Invalid weekly date");
  return new Date(Date.parse(day) + offset * 86400000).toISOString().slice(0, 10);
}

export function weeklyWindow(latest, end) {
  if (!validDay(latest)) throw new Error("Missing archive date");
  end ??= offsetDay(latest, -new Date(latest).getUTCDay());
  if (!validDay(end) || end > latest || new Date(end).getUTCDay() !== 0) {
    throw new Error("Choose a Sunday covered by the archive");
  }
  return { start: offsetDay(end, -6), end, until: offsetDay(end, 7) };
}

function usableSource(source) {
  try {
    if (typeof source.url !== "string" || !/^https:\/\/[^\s\\]+$/i.test(source.url)) return false;
    const url = new URL(source.url);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch { return false; }
}

export function trusted(row) {
  return row.links.length > 0 && !row.discoveryOnly && ["official", "media_report", "media_relay_official", "multi_source_verified"].includes(row.grade)
    && !row.rumor;
}

// Full-week counts are independent of cache admission, model budget and editorial choices.
export async function weeklyMaterial(archive, end, previous) {
  const window = weeklyWindow(archive.latest, end);
  if (previous && previous.end !== offsetDay(window.start, -1)) throw new Error("Previous issue is not adjacent");
  const snapshot = await buildNewsTrails(archive, window.end);
  const { records } = await readTrailStories(archive, snapshot, { week: true, evidence: true, media: true });
  const rows = new Map();
  const current = [];
  const counts = new Map();
  for (const { trail, original, via, image } of records) {
    const id = trail.entryId;
    if (rows.has(id) || !/^[\w-]+$/.test(id)) throw new Error("Ambiguous weekly citation: " + id);
    const links = (original.sources ?? []).filter(usableSource);
    const reported = original.beijingTime?.slice(0, 10);
    const row = {
      id, editionId: trail.editionId, day: trail.date, topic: trail.topic,
      kind: trail.kind, coverageDays: trail.coverageDays,
      reported: validDay(reported) && reported <= trail.date ? reported : undefined,
      headline: original.headline, summary: original.summary,
      grade: trail.factStatus, time: trail.timeStatus,
      rumor: original.section === "rumors" || trail.factStatus === "unconfirmed",
      discoveryOnly: links.every(source => source.kind === "discovery"),
      links: links.map(({ label, url }) => ({ label: label || new URL(url).hostname, url })),
      level: trail.level ?? (via === "week" ? "brief" : "archive"), lead: trail.reasons?.includes("lead") ?? false,
      dates: (trail.checkDates ?? []).filter(d => d.length === 10 && d > window.end && d <= window.until),
      review: trail.reviewDates ?? [], via, image,
    };
    rows.set(id, row);
    if (via === "week") {
      current.push(row);
      counts.set(row.topic, (counts.get(row.topic) ?? 0) + 1);
    }
  }
  const days = new Set(current.map(r => r.day));
  const missing = Array.from({ length: 7 }, (_, i) => offsetDay(window.start, i)).filter(day => !days.has(day));
  if (missing.length) throw new Error("Incomplete week. No news for " + missing.join(", "));
  return { ...window, rows, current, counts, previous };
}

export const maxInputBytes = 96 * 1024;
const size = data => Buffer.byteLength(JSON.stringify(data));
const short = (s, n) => [...String(s ?? "").replace(/(?:https?:\/\/|www\.)[^\s，。；）]+/gi, "〔链接〕")].slice(0, n).join("");

// Web links and editorial metadata are resolved locally. Identical links get
// identical opaque numbers to discourage counting a relay as corroboration.
export function modelPacket(material, budget = maxInputBytes) {
  const { start, end, until, current, previous } = material;
  const sources = new Map();
  const packet = {
    start, end, until, storyCount: current.length,
    pending: (previous?.forecasts ?? []).filter(p => !p.measure)
      .map(({ id, subject, claim, check, refs }) => ({ id, subject, claim, check,
        topics: [...new Set(refs.map(ref => previous.sources[ref].topic))] })),
    reports: [],
  };
  const priority = r => r.via === "week" ? 0 : r.dates.length ? 1 : r.level === "focus" ? 2 : 3;
  const rows = [...material.rows.values()].filter(row => row.links.length && row.headline)
    .sort((a, b) => priority(a) - priority(b));
  let used = size(packet);
  for (const row of rows) {
    const evidence = row.links.slice(0, 3).map(link => {
      const key = sourceKey(link.url);
      if (!sources.has(key)) sources.set(key, sources.size + 1);
      return sources.get(key);
    });
    const data = {
      ref: row.id, day: row.day, topic: row.topic, grade: trusted(row) ? row.grade : "unconfirmed",
      time: row.time, evidence, level: row.level, dates: row.dates, review: row.review,
      kind: row.kind, ...(row.lead ? { lead: true } : {}),
      ...(row.coverageDays ? { coverageDays: row.coverageDays } : {}),
      ...(row.reported && ["verified", "date_only"].includes(row.time) ? { reported: row.reported } : {}),
      headline: short(row.headline, 128), summary: short(row.summary, 260),
    };
    const cost = size(data) + Number(packet.reports.length > 0);
    if (used + cost > budget) {
      if (row.via === "week") throw new Error("Weekly input exceeds the budget. No request sent.");
      continue;
    }
    packet.reports.push(data);
    used += cost;
  }
  if (!packet.reports.some(r => r.day >= start && r.grade !== "unconfirmed")) throw new Error("No citeable news this week");
  return packet;
}
