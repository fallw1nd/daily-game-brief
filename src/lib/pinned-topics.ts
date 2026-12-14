import { resolveCatchupTopic } from "./catchup";

export const pinnedTopicsKey = "brief-pinned-topics";
export const pinnedTopicsLimit = 12;

/** Store identities only, never story copy, dates, evidence or language-specific labels. */
export function parsePinnedTopics(value: string | null): string[] {
  if (!value || value.length > 8192) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return [
      ...new Set(
        parsed
          .filter(
            (key): key is string =>
              typeof key === "string" &&
              key.length > 0 &&
              key.length <= 256 &&
              key === key.trim() &&
              !/[\u0000-\u001f\u007f]/.test(key)
          )
          .map(resolveCatchupTopic)
      ),
    ].slice(0, pinnedTopicsLimit);
  } catch {
    return [];
  }
}

interface Pins {
  keys: string[];
  persistent: boolean;
}

// Returning to the daily brief unmounts the topic shelf but not its document.
// Keep only unsaved identities in memory. Never put private pins in history.
const drafts = new WeakMap<Document, { keys: string[]; changes: Map<string, boolean> }>();

function readStorage(): Pins {
  try {
    return { keys: parsePinnedTopics(localStorage.getItem(pinnedTopicsKey)), persistent: true };
  } catch {
    return { keys: [], persistent: false };
  }
}

/** Replay only this tab's unsaved choices on the latest list. Removed keys
 * free room before additions, and another tab's unrelated pins stay intact. */
function mergePinnedTopics(keys: string[], changes: ReadonlyMap<string, boolean>): string[] {
  const merged = new Set(keys.filter((key) => changes.get(key) !== false));
  for (const [key, keep] of changes) {
    if (keep && merged.size < pinnedTopicsLimit) merged.add(key);
  }
  return [...merged];
}

export function readPinnedTopics(): Pins {
  const latest = readStorage();
  const draft = typeof document !== "undefined" ? drafts.get(document) : undefined;
  if (!draft) return latest;
  const keys = latest.persistent ? mergePinnedTopics(latest.keys, draft.changes) : draft.keys;
  return { keys, persistent: false };
}

export function changePin(visible: string[], key: string, remove: boolean): Pins {
  const latest = readStorage();
  const changes = new Map(drafts.get(document)?.changes);
  changes.set(key, !remove);
  const keys = mergePinnedTopics(latest.persistent ? latest.keys : visible, changes);
  // Never replace unseen data when reads are denied but writes still work.
  if (latest.persistent) {
    try {
      localStorage.setItem(pinnedTopicsKey, JSON.stringify(keys));
      drafts.delete(document);
      return { keys, persistent: true };
    } catch {
      /* Retain the draft until another explicit action can save it. */
    }
  }
  drafts.set(document, { keys, changes });
  return { keys, persistent: false };
}
