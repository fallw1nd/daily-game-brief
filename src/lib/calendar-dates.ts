// A calendar date identifies an edition day, independent of the device's
// time zone (including readers west of UTC and daylight saving changes).
export function shiftDay(day: string, offset: number) {
  return new Date(Date.parse(day) + offset * 86_400_000).toISOString().slice(0, 10);
}

export function weekday(day: string, english = false) {
  const index = new Date(day).getUTCDay();
  return english ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][index] : "周" + "日一二三四五六"[index];
}

export function sameYear(a: string, b: string) {
  return a.slice(0, 4) === b.slice(0, 4);
}
