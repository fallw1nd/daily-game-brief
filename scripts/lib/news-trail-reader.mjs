import { dayGap } from "./news-trail-dates.mjs";
import { explainTrail, storyRef, trailDates, trailIdentity, trailPolicy, trailTopic } from "./news-trails.mjs";

const normalize = text => String(text ?? "").normalize("NFKC").toLowerCase().replace(/\s+/g, "");
const queryKeys = new Map([
  ["gtavi", "grand-theft-auto-vi"], ["gta6", "grand-theft-auto-vi"], ["侠盗猎车手6", "grand-theft-auto-vi"],
]);

function matches(story, topic, options, needle) {
  const { entry, editionId, entryId } = story;
  if (options.edition && options.edition !== editionId) return false;
  if (options.entry && options.entry !== entryId) return false;
  if (options.topic && trailTopic(options.topic) !== topic) return false;
  if (!options.query) return true;
  if (!needle) return false;
  return queryKeys.get(needle) === topic || [topic, entry.title?.title_key, entry.title?.title_zh_cn,
    entry.title?.title_en, entry.headline, entry.summary].some(text => normalize(text).includes(needle));
}

function evidence(entry) {
  const { title, headline, summary, sources, section, eventKey, time_status, beijingTime, fact_status, tracking } = entry;
  return { title, headline, summary, sources, section, eventKey, time_status, beijingTime, fact_status, tracking };
}

// Read the complete week independently of cache eviction. Enrich selected
// topics from the original archive, even after their previous hints expired.
export async function readTrailStories(archive, snapshot, options = {}) {
  const { asOf, items } = snapshot;
  const active = new Map(items.map(item => [storyRef(item), item]));
  if (options.active && (snapshot.version !== 1 || asOf !== archive.latest || snapshot.revision !== archive.revision
      || items.length !== active.size || items.length > trailPolicy.maxItems)) {
    throw new Error("Stale or invalid news cache. Run npm run news:trails again.");
  }
  const editionIds = options.active ? new Set(items.map(item => item.editionId))
    : options.edition ? new Set([options.edition]) : undefined;
  const needle = normalize(options.query);
  const follow = new Set(items.filter(item => item.level === "focus" || item.checkDates || item.kind === "legal")
    .map(item => item.topic));
  const background = new Map();
  const records = [];
  let extra = 0;
  for await (const story of archive.stories({ asOf, from: options.from, editionIds })) {
    const topic = trailTopic(story.entry.title?.title_key?.trim());
    if (!matches(story, topic, options, needle)) continue;
    const ref = storyRef(story);
    const cached = active.get(ref);
    if (options.active && !cached) continue;
    if (cached) active.delete(ref);
    let via = cached ? "active" : "archive";
    if (options.week) {
      if (dayGap(asOf, story.date) < trailPolicy.recentDays) via = "week";
      else if (!cached) {
        const count = background.get(topic) ?? 0;
        if (!follow.has(topic) || count >= trailPolicy.maxHistoryPerTopic || extra >= trailPolicy.maxHistory) continue;
        background.set(topic, count + 1);
        extra++;
        via = "related";
      }
    }
    const base = trailIdentity(story);
    if (cached && Object.entries(base).some(([key, value]) => cached[key] !== value)) {
      throw new Error(`Changed news entry: ${story.entryId}. Rebuild trails.`);
    }
    // A historical date in the original text is not necessarily still active.
    const hints = !options.week && !options.active && trailDates(story);
    records.push({
      via, trail: cached ? explainTrail(cached) : base,
      ...(hints && (hints.dates.length || hints.withdrawn.length) ? { asReported: hints } : {}),
      ...(options.evidence ? { original: evidence(story.entry) } : {}),
      ...(options.media && story.entry.image_status === "verified" ? {
        image: story.entry.images?.find(asset => asset.kind === "editorial" && !asset.placeholder),
      } : {}),
    });
  }
  if ((options.week || options.active) && active.size) throw new Error("Missing active stories. Rebuild trails.");
  return { asOf, records };
}
