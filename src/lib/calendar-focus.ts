import { useCallback, useEffect, useMemo, useState } from "react";
import generated from "../generated/calendar-focus.json";
import type { UpcomingEntry } from "../types";
import { calendarCards } from "./calendar-cards";

export function calendarSnapshot(items: UpcomingEntry[]): string {
  return JSON.stringify(
    items.map((item) => [
      item.id,
      item.date,
      item.title.title_key,
      item.title.title_en,
      item.platforms,
      item.source?.url,
      item.source?.kind,
    ])
  );
}

export function resolveCalendarFocus(items: UpcomingEntry[], editionId?: string, latestId?: string, metadata: unknown = generated) {
  const all = calendarCards(items);
  const unfiltered = { selected: items, all, focusCards: all, key: undefined };
  if (!editionId || editionId !== latestId) return { ...unfiltered, status: "archive" as const };
  const unavailable = { ...unfiltered, status: "unavailable" as const };
  const value = metadata as Partial<Record<keyof typeof generated, unknown>> | null;
  if (
    !value ||
    value.version !== 1 ||
    value.status !== "available" ||
    value.editionId !== editionId ||
    !Array.isArray(value.selectedIds) ||
    value.snapshot !== calendarSnapshot(items)
  )
    return unavailable;

  const ids = new Set(value.selectedIds);
  if (ids.size !== value.selectedIds.length || new Set(items.map((item) => item.id)).size !== items.length) return unavailable;
  const selected = items.filter((item) => ids.has(item.id));
  if (selected.length !== ids.size) return unavailable;
  const focusCards = all.filter((card) => ids.has(card.item.id));
  // Selection is by title. An incomplete group would hide a platform and,
  // when all cards match, also hide the control for reaching that platform.
  if (all.some(({ item, variants }) => variants.some((row) => ids.has(row.id) !== ids.has(item.id)))) return unavailable;
  return { status: "available" as const, selected, all, focusCards, key: editionId + ":" + value.snapshot };
}

export function useCalendarFocus(items: UpcomingEntry[], editionId?: string, latestId?: string) {
  const { status, selected, all, focusCards, key } = useMemo(
    () => resolveCalendarFocus(items, editionId, latestId),
    [items, editionId, latestId]
  );
  const [expandedKey, setExpandedKey] = useState<string>();
  useEffect(() => setExpandedKey((current) => (current === key ? current : undefined)), [key]);
  // Keep the editorial selection intact even when it is empty. Both readers
  // show all recorded releases unless there are two useful views to switch.
  const canToggle = status === "available" && focusCards.length > 0 && focusCards.length < all.length;
  const expanded = canToggle && expandedKey === key;
  const showSelection = canToggle && !expanded;
  const showAll = useCallback(() => setExpandedKey(key), [key]);
  return {
    status,
    selected,
    canToggle,
    expanded,
    items: showSelection ? selected : items,
    cards: showSelection ? focusCards : all,
    allCards: all,
    total: items.length,
    totalCards: all.length,
    selectedCards: focusCards.length,
    showAll,
    toggle: () => setExpandedKey((current) => (current === key ? undefined : key)),
  };
}
