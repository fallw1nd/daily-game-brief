// Limit round-trip state to the archive fields the daily reader owns.
export function withArchiveFilters(href: string, filters?: URLSearchParams) {
  if (!filters) return href;
  const carried = new URLSearchParams();
  for (const key of ["q", "month", "editions", "results"]) {
    const value = filters.get(key);
    if (value) carried.set(key, value);
  }
  return carried.size ? href + (href.includes("?") ? "&" : "?") + carried : href;
}

export function weeklyHref(week = "latest", edition?: string, backToEnglish = false, base = import.meta.env.BASE_URL, filters?: URLSearchParams): string {
  const query = new URLSearchParams({ weekly: week });
  if (edition) query.set("edition", edition);
  if (backToEnglish) query.set("backLang", "en");
  return withArchiveFilters(base + "?" + query, filters);
}
