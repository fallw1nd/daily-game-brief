import { createHash } from "node:crypto";
import { dayGap, dueSoon, reviewThisWeek, scheduleHints } from "./news-trail-dates.mjs";

export const trailPolicy = Object.freeze({
  recentDays: 7, historyDays: 14, lookAheadDays: 7,
  maxItems: 128, maxPerTopic: 3, maxBytes: 32 * 1024, maxItemBytes: 768,
  maxHistory: 24, maxHistoryPerTopic: 3,
});

// Reviewed archive keys for navigation only. These links never change a source,
// a fact grade or the public title. No fuzzy merging of titles or sequels.
const topicAliases = new Map([
  ["grand-theft-auto-vi", ["gta-6", "gta6", "グランド セフト オートvi gta6",
    "gta 6 all the major new details", "twitch ceo says gta 6 multiplayer will"]],
  ["phantom-blade-zero", ["phantom blade zero", "steam-4115450"]],
  ["cyberpunk-2077", ["from the anime to the game free"]],
  ["mega-man-dual-override", ["mega man dual override boss design contest"]],
].flatMap(([topic, aliases]) => aliases.map(key => [key, topic])));

export const trailTopic = key => topicAliases.get(key) ?? key;
export const storyRef = item => JSON.stringify([item.editionId, item.entryId]);
export const encodeSnapshot = snapshot => JSON.stringify(snapshot) + "\n";
const digest = value => createHash("sha256").update(value).digest("hex").slice(0, 16);
const clean = text => String(text ?? "").normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");

const nextChecks = {
  legal: "查法院或监管文件、排期变化与实际进展",
  change: "查新安排、适用平台和旧日期是否撤回",
  release: "查实际发售、销量口径与首周更新",
  update: "查更新日志、上线范围与后续修复",
  business: "查当事方披露、统计口径与后续变化",
  event: "查活动是否举行及实际公布内容",
  review: "查评分变化、样本规模与玩家反馈",
  news: "查当事方回应与可核实的新进展",
};

export function explainTrail(item) {
  if (item.level === "brief") return item;
  const lookFor = item.reasons.includes("verify") ? "先查原始证据和当事方确认或否认" : nextChecks[item.kind];
  return { ...item, lookFor };
}

function newsKind(entry) {
  const text = `${entry.headline} ${entry.releaseType ?? ""}`;
  if (/诉讼|审判|法院|庭审|开庭|听证|起诉|反垄断|判决|裁定|控告/.test(text)) return "legal";
  if (/取消|关停|停运|延期|推迟|下架|改期|关闭/.test(text)) return "change";
  if (/播出|直播|节目|发布会|颁奖|展示会/.test(text)) return "event";
  if (/销量|销售额|零售额|营业额|收入|利润|财报|收购|裁员|预售量|首发纪录/.test(text)) return "business";
  if (entry.section === "reviews" || /评分|评测/.test(text)) return "review";
  if (/更新|修复|补丁|版本|DLC|扩展包/i.test(text)) return "update";
  if (entry.section === "releases" || /发售|发行|登陆|launch|release/i.test(text)) return "release";
  return "news";
}

export function sourceKey(url) {
  try {
    const value = new URL(url);
    if (!["https:", "http:"].includes(value.protocol)) return null;
    value.hash = "";
    for (const key of [...value.searchParams.keys()]) {
      if (/^(utm_|fbclid$|gclid$)/i.test(key)) value.searchParams.delete(key);
    }
    value.searchParams.sort();
    return digest(value.href);
  } catch {
    return null;
  }
}

// Reconstructible per-story projection. Only the small 'base' plus selected
// reasons and dates ever reach the cache. Body and URLs stay in the archive.
export function trailIdentity({ editionId, entryId, date, lead, entry }) {
  const title = entry.title ?? {};
  const topic = trailTopic(title.title_key?.trim()) || `entry:${editionId}/${entryId}`;
  const kind = newsKind(entry);
  const factStatus = entry.fact_status ?? "unknown";
  const timeStatus = entry.time_status ?? "unknown";
  const stamp = digest(JSON.stringify([title, entry.headline, entry.summary, entry.sources, entry.beijingTime,
    entry.eventKey, entry.section, factStatus, timeStatus, entry.tracking, lead, entry.releaseType]));
  return { editionId, entryId, date, topic, kind, factStatus, timeStatus, stamp };
}

export function trailDates({ entry, date }) {
  return scheduleHints(`${entry.headline ?? ""}\n${entry.summary ?? ""}`, date);
}

export function projectTrail(story, hints = trailDates(story)) {
  const base = trailIdentity(story);
  const { entry, lead } = story;
  const title = entry.title ?? {};
  return {
    base, lead, ...hints,
    title: [...(title.title_zh_cn || title.title_en || base.topic)].slice(0, 48).join(""),
    tracked: entry.tracking === true,
    uncertain: base.factStatus === "unconfirmed" || base.factStatus === "unknown" || entry.section === "rumors",
    urls: (entry.sources ?? []).map(source => sourceKey(source.url)).filter(Boolean),
    headlineKey: entry.headline ? digest(clean(entry.headline)) : null,
  };
}

function compareRecent(a, b) {
  return b.date.localeCompare(a.date) || b.editionId.localeCompare(a.editionId) || a.entryId.localeCompare(b.entryId);
}

function activity(rows) {
  const days = new Set();
  const headlines = new Set();
  const urls = new Set();
  for (const row of rows) {
    if (row.uncertain || !row.urls.length || !row.headlineKey) continue;
    if (!headlines.has(row.headlineKey) && !row.urls.some(url => urls.has(url))) days.add(row.base.date);
    headlines.add(row.headlineKey);
    for (const url of row.urls) urls.add(url);
  }
  // This measures coverage, never the number of independent sources.
  return days.size;
}

function rankTrail(row, { days, kinds, current, removed, asOf }) {
  const { base, lead, tracked, uncertain } = row;
  const recent = dayGap(asOf, base.date) < trailPolicy.recentDays;
  const dates = row.dates.filter(d => !(removed.get(d) >= base.date));
  // Only keep a past appointment if this week brought a follow-up topic
  // or the original item itself was important enough to check independently.
  const revisit = current || lead || tracked || base.kind === "legal";
  const review = revisit ? dates.filter(d => d > base.date && reviewThisWeek(d, asOf, trailPolicy.recentDays)) : [];
  const pending = dates.filter(d => d >= asOf.slice(0, d.length));
  const near = pending.filter(d => dueSoon(d, asOf, trailPolicy.lookAheadDays));
  const later = pending.filter(d => !near.includes(d)).slice(0, 2);
  const reasons = [];
  if (near.length) reasons.push("due");
  if (review.length) reasons.push("review");
  if (lead) reasons.push("lead");
  if (tracked) reasons.push("tracking");
  if (base.kind === "legal") reasons.push("legal");
  if (days >= 2) reasons.push("recurring");
  if (uncertain || !row.urls.length) reasons.push("verify");
  if (!near.length && !review.length && (!reasons.length || dayGap(asOf, base.date) >= trailPolicy.historyDays)) {
    return recent ? { ...base, level: "brief" } : null;
  }
  const level = recent && (lead || days >= 3) ? "focus" : "watch";
  return {
    ...base, level, reasons,
    ...(days >= 2 ? { coverageDays: days } : {}),
    ...(near.length ? { checkDates: near.slice(0, 3) } : {}),
    ...(review.length ? { reviewDates: review.slice(0, 3) } : {}),
    ...(later.length ? { later } : {}),
    ...(level === "focus" ? { title: row.title, coverageKinds: kinds } : {}),
  };
}

function priority(item) {
  if (item.level === "focus" && item.reasons.includes("lead")) return 6;
  if (item.checkDates) return 5;
  if (item.level === "focus") return 4;
  if (item.kind === "legal" || item.reasons?.includes("tracking")) return 3;
  if (item.reviewDates) return 2;
  return item.level === "watch" ? 1 : 0;
}

const byPriority = (a, b) => priority(b) - priority(a) || compareRecent(a, b);

// A busy topic must not crowd out its own appointments. Keep one current
// focus story and give distinct upcoming dates a turn before more updates.
function topicSlots(items) {
  if (items.length <= trailPolicy.maxPerTopic) return items;
  items.sort(byPriority);
  const focus = items.find(item => item.level === "focus");
  const selected = new Set(focus ? [focus] : []);
  const covered = new Set(focus?.checkDates);
  const scheduled = items.filter(item => item.checkDates)
    .sort((a, b) => a.checkDates[0].localeCompare(b.checkDates[0]) || byPriority(a, b));
  for (const item of scheduled) {
    if (selected.size >= trailPolicy.maxPerTopic) break;
    if (item.checkDates.every(d => covered.has(d))) continue;
    selected.add(item);
    for (const date of item.checkDates) covered.add(date);
  }
  for (const item of items) {
    if (selected.size >= trailPolicy.maxPerTopic) break;
    selected.add(item);
  }
  return [...selected];
}

function boundedSnapshot(asOf, revision, scanned, eligible, ranked) {
  ranked.sort(byPriority);
  const snapshot = { version: 1, asOf, revision, scanned, eligible, omittedByTopic: eligible - ranked.length, items: [] };
  let bytes = Buffer.byteLength(encodeSnapshot(snapshot));
  for (const item of ranked) {
    if (snapshot.items.length === trailPolicy.maxItems) break;
    const length = Buffer.byteLength(JSON.stringify(item));
    const cost = length + Number(snapshot.items.length > 0);
    if (length > trailPolicy.maxItemBytes || bytes + cost > trailPolicy.maxBytes) continue;
    bytes += cost;
    snapshot.items.push(item);
  }
  return snapshot;
}

export async function buildNewsTrails(archive, asOf = archive.latest) {
  const topics = new Map();
  const relevant = day => dueSoon(day, asOf, trailPolicy.lookAheadDays) || reviewThisWeek(day, asOf, trailPolicy.recentDays);
  let scanned = 0;
  for await (const story of archive.stories({ asOf })) {
    scanned++;
    // Old dates can still wake up. Check both appointments and withdrawals
    // before doing the heavier ranking work (source URLs, headlines and hashes).
    const hints = trailDates(story);
    if (dayGap(asOf, story.date) >= trailPolicy.historyDays
        && !hints.dates.some(relevant) && !hints.withdrawn.some(relevant)) continue;
    const row = projectTrail(story, hints);
    if (!topics.has(row.base.topic)) topics.set(row.base.topic, []);
    topics.get(row.base.topic).push(row);
  }
  const ranked = [];
  let eligible = 0;
  for (const rows of topics.values()) {
    rows.sort((a, b) => compareRecent(a.base, b.base));
    const removed = new Map();
    for (const row of rows) {
      if (row.uncertain || !row.urls.length) continue;
      for (const d of row.withdrawn) if (!removed.has(d)) removed.set(d, row.base.date);
    }
    const recent = rows.filter(row => dayGap(asOf, row.base.date) < trailPolicy.historyDays);
    const current = recent.some(row => dayGap(asOf, row.base.date) < trailPolicy.recentDays);
    const days = activity(recent);
    const kinds = [...new Set(recent.map(row => row.base.kind))].sort();
    const candidates = rows.map(row => rankTrail(row, { days, kinds, current, removed, asOf })).filter(Boolean);
    eligible += candidates.length;
    ranked.push(...topicSlots(candidates));
  }
  return boundedSnapshot(asOf, archive.revision, scanned, eligible, ranked);
}
