import { trusted } from "./weekly-material.mjs";
import { sourceKey } from "./news-trails.mjs";

function list(value, limit, name) {
  if (!Array.isArray(value) || value.length > limit) throw new Error("Invalid " + name + " list");
  return value;
}

function prose(value, limit, optional = false) {
  if (typeof value !== "string" || (!optional && !value.trim()) || [...value].length > limit
    || /[\u0000-\u001f<>\u202a-\u202e\u2066-\u2069]|https?:\/\/|www\.|!\[|\]\(|\*\*|作为(?:一个)?AI|让我们一起|总而言之|综上所述/i.test(value)) {
    throw new Error("Invalid weekly copy");
  }
  return value.trim();
}

function datesIn(s) {
  return Array.from(s.normalize("NFKC").matchAll(/(?:(\d{4})\s*年\s*)?(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]/g),
    ([, y, m, d]) => (y ?? "") + "-" + m.padStart(2, "0") + "-" + d.padStart(2, "0"));
}

function factNumbers(text, rows) {
  const material = rows.map(row => [row.headline, row.summary].join(" ")).join(" ");
  const sourceDates = [...datesIn(material), ...rows.flatMap(row => row.reported ? [row.reported] : [])];
  for (const date of datesIn(text)) {
    if (!sourceDates.some(s => s.endsWith(date))) throw new Error("Unsupported calendar date in weekly copy: " + date);
  }
  const numbers = s => s.normalize("NFKC").replace(/(?<=\d),(?=\d{3})/g, "").match(/\d+(?:\.\d+)?/g) ?? [];
  const allowed = new Set(numbers(material));
  // Matching digits alone loses orders of magnitude or turns a count into a percentage.
  const quantities = s => s.normalize("NFKC").replace(/(?<=\d),(?=\d{3})/g, "")
    .replace(/\s+/g, "").match(/\d+(?:\.\d+)?(?:万亿|亿|千万|百万|万|千|%|美元|日元|欧元|元|小时|分钟)/g) ?? [];
  const supported = new Set(quantities(material));
  for (const figure of quantities(text)) {
    if (!supported.has(figure)) throw new Error("Unsupported quantity in weekly copy: " + figure);
  }
  const dates = new Set(rows.flatMap(row => [row.day, row.reported].filter(Boolean))
    .flatMap(date => date.split("-").map(n => String(Number(n)))));
  // An edition on the 12th is not evidence for 12 million sales.
  const withoutKnownDates = text.replace(/\d+(?=\s*[年月日])/g, n => dates.has(String(Number(n))) ? "" : n);
  for (const n of numbers(withoutKnownDates)) {
    if (!allowed.has(n)) throw new Error("Unsupported figure in weekly copy: " + n);
  }
}

function citeable(row) {
  return trusted(row) && ["verified", "date_only"].includes(row.time);
}

function laterWithdrawal(row, material) {
  return [...material.rows.values()].some(r => r.topic === row.topic && r.day >= row.day && r.id !== row.id &&
    trusted(r) && /取消|延期|推迟|改期|不再|撤销|撤回/.test(r.headline + r.summary));
}

const normalized = text => text.normalize("NFKC").toLowerCase().replace(/[\p{P}\s]/gu, "");

// A date for a hearing cannot serve as a date for a verdict.
function checkLegalDate(text, rows) {
  if (!rows.some(r => r.kind === "legal") || !/宣判|判决|裁决|结案|胜诉|败诉/.test(text)) return;
  const supported = rows.some(r => r.kind === "legal" && r.dates.length &&
    [r.headline, r.summary].some(sentence => sentence?.split(/[，。；！？]/u).some(clause =>
      /宣判|作出.{0,6}(?:判决|裁决)|公布.{0,6}(?:判决|裁决)/.test(clause) &&
      !/尚未|未定|没有|暂无/.test(clause) &&
      r.dates.some(d => clause.includes(Number(d.slice(5, 7)) + "月" + Number(d.slice(8)) + "日")))));
  if (!supported) throw new Error("No evidence of a verdict date");
}

function resultQuote(row, quote, start, end) {
  if (!citeable(row) || !row.reported || row.reported < start || row.reported > end) return false;
  return [row.headline, row.summary].some(text => {
    const index = text?.indexOf(quote) ?? -1;
    if (index < 0) return false;
    // Reject a fragment clipped from a plan, even if it omits the word "计划".
    const before = text.slice(0, index).split(/[。；！？]/u).at(-1);
    const after = text.slice(index + quote.length).split(/[。；！？]/u)[0];
    const sentence = before + quote + after;
    if (/预计|有望|计划|原定|定于|将于|将会|将(?=在|从|公开|正式|公布|推出|上线|登陆|开|发|加入|迎来|进行|提供|带来)|拟于|打算|可能|传闻|尚未|预告|最早|待定|未获确认|未经证实|仍未|有待|待证实/.test(sentence)) return false;
    // A headline like “12月11日上线” can describe a future appointment
    // without using a future-tense verb. Compare with the report, not just
    // the end of the week. Only dates within the quoted sentence matter.
    const explicit = [...datesIn(sentence), ...(sentence.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [])];
    return explicit.every(date => [start.slice(0, 4), row.reported.slice(0, 4)].some(year => {
      const day = date.startsWith("-") ? year + date : date;
      return day >= start && day <= row.reported;
    }));
  });
}

// Never let an editor or a model supply URLs, evidence labels or result IDs.
export function compileWeekly(material, draft, { mode, allowedRefs = material.rows.keys() }) {
  const { start, end, until, previous, current } = material;
  if (!["pilot", "ai", "editorial", "extract"].includes(mode)) throw new Error("Unknown weekly mode");
  const allowed = new Set(allowedRefs);
  const sources = Object.create(null);
  const cite = (refs, optional = false, computed = false) => {
    list(refs, 6, "citation");
    if ((!optional && !refs.length) || refs.length !== new Set(refs).size) throw new Error("Missing or duplicate citations");
    return refs.map(ref => {
      const row = material.rows.get(ref);
      if (!row || (!computed && !allowed.has(ref)) || !row.links.length) throw new Error("Invalid weekly citation");
      const { editionId, day, headline, grade, time, links, topic } = row;
      sources[ref] = { editionId, day, headline, grade: trusted(row) ? grade : "unconfirmed", time, links, topic, rumor: !trusted(row) };
      return row;
    });
  };
  const highlights = list(draft.highlights, 6, "highlight").map(item => {
    const rows = cite(item.refs);
    if (!rows.some(r => r.via === "week" && trusted(r))) throw new Error("Highlight needs current evidence");
    const title = prose(item.title, mode === "extract" ? 240 : 54);
    const body = prose(item.body, mode === "extract" ? 1000 : 230);
    const unknown = prose(item.unknown, 110, true);
    if (rows.some(r => !trusted(r)) && !/传闻|未证实|未获确认|尚未确认/.test(title + body)) {
      throw new Error("Unmarked uncertain source");
    }
    factNumbers([title, body, unknown].join(" "), rows);
    return { title, body, unknown, refs: item.refs };
  });
  if (!highlights.length) throw new Error("No supported highlights");
  if (new Set(highlights.map(item => normalized(item.title))).size !== highlights.length) throw new Error("Duplicate highlight");
  const events = new Set();
  const schedule = list(draft.schedule, 6, "schedule").map(item => {
    const [row] = cite([item.ref]);
    const key = row.topic + "/" + item.date;
    if (!citeable(row) || !row.dates.includes(item.date) || events.has(key) || laterWithdrawal(row, material)) {
      throw new Error("Unverified or duplicate schedule date");
    }
    events.add(key);
    const title = prose(item.title, mode === "extract" ? 240 : 56);
    factNumbers(title, [row]);
    checkLegalDate(title, [{ ...row, dates: [item.date] }]);
    return { date: item.date, title, ref: item.ref };
  }).sort((a, b) => a.date.localeCompare(b.date));

  const known = new Set(schedule.map(item => normalized(item.title)));
  const forecasts = list(draft.forecasts, 3, "forecast").map((item, index) => {
    const rows = cite(item.refs);
    if (!rows.every(trusted) || !rows.some(r => citeable(r) && (r.via === "week" || r.dates.length))) {
      throw new Error("Forecast needs reliable and timely evidence");
    }
    if (!["低", "中"].includes(item.confidence)) throw new Error("Invalid confidence");
    let claim = item.claim;
    let check = item.check;
    let measure;
    // A publication-share test is calculated from all primary topics, never
    // from a model-supplied count or from truncated search results.
    if (item.direction) {
      const topic = rows[0].topic;
      if (mode !== "pilot" || !["up", "down"].includes(item.direction) || !rows.every(r => r.topic === topic)) {
        throw new Error("Invalid coverage measurement");
      }
      const hits = material.counts.get(topic) ?? 0;
      if (!hits) throw new Error("Missing coverage baseline");
      measure = { topic, hits, total: current.length, direction: item.direction };
      const comparison = item.direction === "up" ? "高于" : "低于";
      claim = "下周该作在本站的报道占比会" + comparison + "本周的 " + hits + "/" + current.length + "。";
      check = "按简报主标题归类，比较两周占比。仅在正文提到的报道不计入。";
    }
    claim = prose(claim, 108);
    checkLegalDate(claim, rows);
    const key = normalized(claim);
    if (!key || known.has(key) || rows.some(r => key === normalized(r.headline) || key === normalized(r.summary ?? ""))) {
      throw new Error("Forecast repeats an existing statement");
    }
    known.add(key);
    const why = prose(item.why, 160);
    factNumbers(why, rows);
    return {
      id: "p" + (index + 1), subject: prose(item.subject, 46), claim,
      why, change: prose(item.change, 110), check: prose(check, 140),
      confidence: item.confidence, refs: item.refs, ...(measure ? { measure } : {}),
    };
  });

  const prior = previous?.forecasts ?? [];
  const answers = new Map();
  for (const answer of list(draft.reviews, 3, "review")) {
    if (!prior.some(p => p.id === answer.id && !p.measure) || answers.has(answer.id)) throw new Error("Invalid review target");
    answers.set(answer.id, answer);
  }
  const reviews = prior.map(p => {
    const base = { id: p.id, previousEnd: previous.end, subject: p.subject, claim: p.claim };
    if (p.measure) {
      const { topic, hits, total, direction } = p.measure;
      const now = material.counts.get(topic) ?? 0;
      const passes = direction === "down" ? now * total < hits * current.length : now * total > hits * current.length;
      const refs = current.filter(r => r.topic === topic && r.links.length).slice(0, 6).map(r => r.id);
      cite(refs, true, true);
      return { ...base, verdict: passes ? "验证" : "证伪", refs,
        reason: "本周 " + now + "/" + current.length + "，上周 " + hits + "/" + total + "。按同一主标题口径统计。" };
    }
    const answer = answers.get(p.id);
    if (!answer) return { ...base, verdict: "尚无法判断", refs: [],
      reason: mode === "extract" ? "本期为日报摘编，尚未核查这项预测。" : "本期未形成可核实的结论。" };
    const topics = new Set(p.refs.map(ref => previous.sources[ref].topic));
    const rows = cite(answer.refs, true);
    if (!["验证", "证伪", "尚无法判断"].includes(answer.verdict) || rows.some(r => r.via !== "week" || !topics.has(r.topic))) {
      throw new Error("Review must use this week's same-topic evidence");
    }
    const reason = prose(answer.reason, 160);
    if (answer.verdict !== "尚无法判断") {
      const quote = prose(answer.quote, 130);
      const oldLinks = new Set(p.refs.flatMap(ref => previous.sources[ref].links.map(link => sourceKey(link.url))));
      if ([...quote].length < 6 || !rows.every(citeable) || !rows.some(row => resultQuote(row, quote, start, end) &&
          row.links.every(link => !oldLinks.has(sourceKey(link.url))))) {
        throw new Error("Resolved review requires a supporting quote from a new report");
      }
      factNumbers(reason, [...rows, { headline: p.claim, summary: p.check }]);
    }
    return { ...base, verdict: answer.verdict, reason, refs: answer.refs,
      ...(answer.verdict === "尚无法判断" ? {} : { quote: answer.quote }) };
  });
  const lead = weeklyPhoto(material, highlights[0]);
  return {
    version: 1, mode, start, end, until, storyCount: current.length, highlights, schedule, forecasts, reviews, sources,
    ...(lead ? { image: lead.image, imageRef: lead.id } : { imageNote: "本周首条报道没有可复用的已核验本地配图。" }),
  };
}

export function weeklyPhoto(material, highlight) {
  return highlight.refs.map(ref => material.rows.get(ref))
    .find(r => r.via === "week" && trusted(r) && /^media\/briefs\/[\w/-]+\.(jpg|jpeg|webp|png)$/i.test(r.image?.url)
      && r.image.kind === "editorial" && validCredit(r.image));
}

function validCredit(image) {
  try {
    const source = new URL(image.sourceUrl);
    return source.protocol === "https:" && !source.username && !source.password
      && typeof image.alt === "string" && typeof image.credit === "string" && !!image.credit.trim();
  } catch { return false; }
}

// Deterministic no-key path: use actual editorial leads, never invent predictions.
export function extractWeekly(material) {
  const seen = new Set();
  const titles = new Set();
  const highlights = [];
  // coverageDays spans two weeks. A spike last week alone does not make today's
  // minor follow-up more important than this week's editorial leads.
  const rank = r => {
    if (r.level === "focus" && r.coverageDays >= 3 && material.counts.get(r.topic) >= 3) return r.lead ? 0 : 1;
    return r.lead ? 2 : r.level === "focus" ? 3 : 4;
  };
  const ranked = [...material.current].sort((a, b) => rank(a) - rank(b) || Number(!!b.image) - Number(!!a.image));
  for (const row of ranked) {
    if (highlights.length === 5) break;
    if (!trusted(row) || seen.has(row.topic) || !row.headline || !row.summary || titles.has(normalized(row.headline))) continue;
    seen.add(row.topic);
    titles.add(normalized(row.headline));
    highlights.push({ title: row.headline, body: row.summary, unknown: "", refs: [row.id] });
  }
  const schedule = [];
  for (const row of material.rows.values()) {
    if (schedule.length === 5) break;
    if (!citeable(row) || row.dates.length !== 1 || !row.headline) continue;
    // A later cancellation need not restate the old date. Avoid repeating
    // either an uncertain date or a superseded one in an unattended digest.
    if (/预计|最早|争取|暂定|取消|延期|推迟|改期|原定|未确认|传闻/.test(row.headline) || laterWithdrawal(row, material)) continue;
    const [date] = row.dates;
    const [, month, day] = date.split("-").map(Number);
    if (!row.headline.includes(month + "月" + day + "日") || seen.has(row.topic)) continue;
    seen.add(row.topic);
    schedule.push({ date, title: row.headline, ref: row.id });
  }
  return { highlights, schedule, forecasts: [], reviews: [] };
}
