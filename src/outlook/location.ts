// A fragment selects a week within the daily reader. Leave other fragments,
// edition IDs, language, search and any reader-specific options untouched.
export function outlookHash(end = "latest") {
  return end === "latest" ? "#outlook" : "#outlook-" + end;
}

export function outlookDate(hash: string): string | null {
  if (hash === "#outlook") return "latest";
  return hash.startsWith("#outlook-") ? hash.slice("#outlook-".length) : null;
}

/** Adapter for the host when replacing the legacy weekly route. No redirects on import. */
export function legacyOutlookHref(url: URL): string | null {
  const params = new URLSearchParams(url.search);
  if (!params.has("weekly") || params.get("view") === "classic") return null;
  const end = params.get("weekly") || "latest";
  if (end !== "latest" && !/^\d{4}-\d{2}-\d{2}$/.test(end)) return null;
  if (params.get("backLang") === "en") params.set("lang", "en");
  params.delete("backLang");
  params.delete("weekly");
  params.delete("catchup");
  params.set("view", "reading");
  return url.pathname + "?" + params + outlookHash(end);
}
