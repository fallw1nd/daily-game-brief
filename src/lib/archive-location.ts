export const initialEditions = 6;
export const pageSize = 12;

export interface ArchiveFilters {
  query: string;
  month: string;
  editionLimit: number;
  resultLimit: number;
}

function readLimit(value: string | null, initial: number) {
  if (!value || !/^\d+$/.test(value)) return initial;
  const count = Number(value);
  return Number.isSafeInteger(count) && count >= initial ? count : initial;
}

export function readArchiveFilters(search: string): ArchiveFilters {
  const params = new URLSearchParams(search);
  const month = params.get("month") ?? "";
  return {
    query: params.get("q") ?? "",
    month: /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : "",
    editionLimit: readLimit(params.get("editions"), initialEditions),
    resultLimit: readLimit(params.get("results"), pageSize),
  };
}

// Keep the selected edition, language and catch-up filters on the same history entry.
export function writeArchiveFilters(current: URL, filters: ArchiveFilters): URL {
  const url = new URL(current);
  const params = url.searchParams;
  if (filters.query.trim()) {
    params.set("q", filters.query);
    params.set("results", String(filters.resultLimit));
  } else {
    params.delete("q");
    params.delete("results");
  }
  if (filters.month) params.set("month", filters.month);
  else params.delete("month");
  if (filters.editionLimit > initialEditions) params.set("editions", String(filters.editionLimit));
  else params.delete("editions");
  url.hash = "archive";
  return url;
}
