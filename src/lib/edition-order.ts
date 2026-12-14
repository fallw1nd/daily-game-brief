export function validEditionId(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}-(?:am|pm|daily)$/.test(value)) return false;
  // Date.parse accepts impossible dates such as February 30 by rolling over.
  const day = value.slice(0, 10);
  const date = new Date(day + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day;
}

// Compare the raw JSON fields: interpolation would also accept arrays of one string.
export function matchesEditionDate(id: unknown, date: unknown, period: unknown): boolean {
  return validEditionId(id) && id.slice(0, 10) === date && id.slice(11) === period;
}

export function editionsNewestFirst<T extends { id: string }>(items: readonly T[]): T[] {
  // Fixed-width ISO dates and am < daily < pm, independent of browser collation.
  // A late backfill can have a higher issue number than a newer news date.
  return [...items].sort((a, b) => a.id === b.id ? 0 : a.id > b.id ? -1 : 1);
}
