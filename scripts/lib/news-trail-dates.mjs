import { validDay } from "./archive-news.mjs";

export const dayGap = (later, earlier) => (Date.parse(later) - Date.parse(earlier)) / 86400000;

const schedule = /定于|计划|预计|将于|将[在从]|排期|最早|延期至|改[至为期]|发售|开庭|审判|听证|上线|开放|推出|登陆|截止|结束|停运|关闭|播出|发布|参战|入库|开播|举行|开始|开幕|揭晓|公布|报名/;
const changed = /延期|推迟|延至|取消|改期|调整至|改至|不再|撤销|撤回/;
const pad = n => String(n).padStart(2, "0");

// Dates here are recall hints in the report's original time zone. Never turn
// a hearing into a judgment, a month into a day, or a report time into a launch.
export function scheduleHints(text, issueDate) {
  const hinted = new Set();
  const withdrawn = new Set();
  const [issueYear, issueMonth] = issueDate.split("-").map(Number);
  for (const clause of text.normalize("NFKC").split(/[。；;！？\n]/u)) {
    for (const match of clause.matchAll(/(?<!\d)(?:(\d{4})年|(明年|今年))?(\d{1,2})月(?:(\d{1,2})[日号]|(?!\d))/gu)) {
      const [, explicitYear, relative, mm, dd] = match;
      const month = Number(mm);
      // A bare month and ambiguous year crossings stay in the source text.
      if (!dd && !explicitYear && !relative) continue;
      const newYear = !relative && issueMonth >= 11 && month <= 2;
      const year = explicitYear || (issueYear + Number(relative === "明年" || newYear));
      const date = `${year}-${pad(month)}${dd ? "-" + pad(Number(dd)) : ""}`;
      if (!validDay(dd ? date : date + "-01") || date < issueDate.slice(0, date.length)) continue;

      const before = clause.slice(Math.max(0, match.index - 18), match.index);
      const after = clause.slice(match.index + match[0].length, match.index + match[0].length + 24);
      const replacement = /(?:延[期后]?|推迟|改|调整|顺延)(?:至|到|为)[^,，]{0,6}$/.test(before);
      const old = !replacement && (/(?:原定|原计划|原本|此前定于|原为|不再|取消|撤销)[^,，]{0,10}$/.test(before)
        || /^(?:的)?(?:发售|上线|开庭|发布|排期|计划|活动|日程)?(?:已|被)?(?:延期|推迟|取消|撤回|改至|调整至|延至|改期)/.test(after));
      if (old) {
        if (changed.test(clause)) withdrawn.add(date);
        continue;
      }
      if (schedule.test(before + " " + after)) hinted.add(date);
    }
  }
  // A more precise mention in the same report subsumes its month-only hint.
  const days = [...hinted].filter(d => d.length === 10 && !withdrawn.has(d));
  const dates = [...hinted].filter(d => !withdrawn.has(d) && (d.length === 10 || !days.some(day => day.startsWith(d))));
  return { dates: dates.sort(), withdrawn: [...withdrawn].sort() };
}

export function reviewThisWeek(date, asOf, recentDays) {
  const ago = dayGap(asOf, date);
  return date.length === 10 && ago > 0 && ago < recentDays;
}

export function dueSoon(date, asOf, horizon) {
  // Only a wake-up window. Keep the original month precision in every output.
  if (date.length === 7 && asOf.startsWith(date)) return true;
  const delta = dayGap(date.length === 7 ? date + "-01" : date, asOf);
  return delta >= 0 && delta <= horizon;
}
