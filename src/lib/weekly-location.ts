export function weeklyHref(week = "latest", edition?: string, backToEnglish = false, base = import.meta.env.BASE_URL): string {
  const query = new URLSearchParams({ weekly: week });
  if (edition) query.set("edition", edition);
  if (backToEnglish) query.set("backLang", "en");
  return base + "?" + query;
}
