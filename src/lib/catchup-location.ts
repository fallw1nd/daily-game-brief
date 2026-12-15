import { catchupRange, resolveCatchupTopic, validCatchupDate, type CatchupRange } from "./catchup";
import { readingHref } from "./reading";

export const catchupPageSize = 12;
export type CatchupDays = 7 | 30 | "all" | "custom";
export interface CatchupLocation {
  days: CatchupDays;
  start: string;
  end: string;
  topic: string;
  limit: number;
  order?: "latest";
}

const keys = ["cuDays", "cuFrom", "cuTo", "cuTopic", "cuLimit", "cuOrder"] as const;

export function readCatchupLocation(search: string, indexedCount = 0): CatchupLocation {
  const params = new URLSearchParams(search);
  const days = params.get("cuDays");
  const raw = params.get("cuLimit") ?? "";
  const limit = /^\d+$/.test(raw) ? Number(raw) : 0;
  // The live feed has outgrown the original 100-page ceiling. Preserve deep
  // return links while bounding untrusted input even before the index loads.
  const ceiling = Math.max(1200, Math.ceil(indexedCount / catchupPageSize) * catchupPageSize);
  return {
    days: days === "all" || days === "custom" ? days : days === "30" ? 30 : 7,
    start: params.get("cuFrom") ?? "",
    end: params.get("cuTo") ?? "",
    topic: resolveCatchupTopic(params.get("cuTopic") ?? ""),
    limit: Number.isSafeInteger(limit) && limit >= catchupPageSize ? Math.min(limit, ceiling) : catchupPageSize,
    ...(params.get("cuOrder") === "latest" ? { order: "latest" } : {}),
  };
}

export function catchupLocationRange(location: CatchupLocation, earliest: string, latest: string): CatchupRange {
  if (location.days === "custom") return { start: location.start, end: location.end };
  const end = validCatchupDate(location.end) ? location.end : latest;
  if (location.days === "all") return { start: validCatchupDate(location.start) ? location.start : earliest, end };
  return catchupRange(end, location.days);
}

/** Only this feature's keys are changed; edition, language and archive search survive. */
export function writeCatchupLocation(url: URL, location: CatchupLocation): URL {
  const next = new URL(url);
  keys.forEach(key => next.searchParams.delete(key));
  next.searchParams.set("catchup", "1");
  next.searchParams.set("cuDays", String(location.days));
  if (location.start) next.searchParams.set("cuFrom", location.start);
  if (location.end) next.searchParams.set("cuTo", location.end);
  if (location.topic) next.searchParams.set("cuTopic", resolveCatchupTopic(location.topic));
  if (location.order) next.searchParams.set("cuOrder", location.order);
  if (location.limit > catchupPageSize) next.searchParams.set("cuLimit", String(location.limit));
  next.hash = "catchup";
  return next;
}

/** The browser keeps archive filters. A copy for somebody else needs only the reading context. */
export function catchupShareUrl(current: URL, location: CatchupLocation): URL {
  const shared = new URL(current);
  shared.search = "";
  for (const key of ["view", "edition", "lang"]) {
    const value = current.searchParams.get(key);
    if (value) shared.searchParams.set(key, value);
  }
  return writeCatchupLocation(shared, location);
}

export function catchupTopicHref(topic: string, editionId: string, english: boolean): string {
  const params = new URLSearchParams(readingHref(editionId, undefined, english).split("?")[1]);
  params.set("catchup", "1");
  params.set("cuDays", "all");
  params.set("cuTopic", resolveCatchupTopic(topic));
  params.set("cuOrder", "latest");
  return `${import.meta.env.BASE_URL}?${params}#catchup`;
}

export function catchupLanguageHref(search: string, english: boolean): string {
  const params = new URLSearchParams(search);
  params.set("view", "reading");
  if (params.has("cuTopic")) params.set("cuTopic", resolveCatchupTopic(params.get("cuTopic")!));
  if (english) params.set("lang", "en"); else params.delete("lang");
  return `${import.meta.env.BASE_URL}?${params}#catchup`;
}

/** Topic controls belong to the topic view. Back restores the original
 * history entry, while a copied daily link carries only reader filters. */
export function catchupExitHref(search: string, anchor: string): string {
  const params = new URLSearchParams(search);
  params.delete("catchup");
  keys.forEach((key) => params.delete(key));
  const query = params.toString();
  return `${import.meta.env.BASE_URL}${query ? `?${query}` : ""}#${encodeURIComponent(anchor)}`;
}

export function catchupEntryHref(search: string, related?: URL): string {
  const params = new URLSearchParams(search);
  // Opt fresh visits into recent coverage explicitly. Old links and shares
  // without an order keep their original chronological reading sequence.
  const fresh = !params.has("catchup") && !keys.some((key) => params.has(key));
  params.set("catchup", "1");
  if (related) {
    // Outlook cites the original Chinese report even in the English reader.
    // Its related coverage must come from that same language's index.
    if (related.searchParams.get("lang") === "en") params.set("lang", "en");
    else params.delete("lang");
    keys.forEach((key) => params.delete(key));
    for (const key of keys) {
      const value = related.searchParams.get(key);
      if (value) params.set(key, value);
    }
  } else if (fresh) params.set("cuOrder", "latest");
  return `${import.meta.env.BASE_URL}?${params}#catchup`;
}
