import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { outlookDate, outlookHash } from "./location";
import { reader as published, type OutlookReader } from "./reader";
import { reviewDeadline, type OutlookReview } from "./review";

type Load<T> =
  | { status: "loading" | "idle" | "error"; data: null }
  | { status: "ready"; data: T };

function useWeek<T>(end: string | null, load: (end: string) => Promise<T>) {
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<{ end: string; attempt: number; load: typeof load; value: Load<T> }>();
  useEffect(() => {
    if (end === null) { setResult(undefined); return; }
    let current = true;
    const finish = (value: Load<T>) => {
      if (current) setResult({ end, attempt, load, value });
    };
    load(end).then(data => finish({ status: "ready", data }), () => finish({ status: "error", data: null }));
    return () => { current = false; };
  }, [end, attempt, load]);
  // Never display the previous result for a frame while the next request starts.
  const value: Load<T> = end === null ? { status: "idle", data: null }
    : result?.end === end && result.attempt === attempt && result.load === load
      ? result.value : { status: "loading", data: null };
  return { ...value, retry: () => retry(n => n + 1) };
}

const subscribe = (notify: () => void) => {
  window.addEventListener("hashchange", notify);
  window.addEventListener("popstate", notify);
  return () => {
    window.removeEventListener("hashchange", notify);
    window.removeEventListener("popstate", notify);
  };
};
const route = () => outlookDate(window.location.hash);
const serverRoute = () => null;

// Only the latest still-open observation can expire while this panel is on
// screen. The check itself remains absent until a published review exists.
function useObservation(data: OutlookReview | null, clock: () => number) {
  const pending = data?.results.find(row => row.status === "pending");
  const due = pending && reviewDeadline(pending.until);
  const subscribeDeadline = useCallback((emit: () => void) => {
    if (!due) return () => {};
    let timer: number;
    const update = () => {
      window.clearTimeout(timer);
      const delay = due - clock();
      if (delay > 0) timer = window.setTimeout(update, Math.min(delay, 2_147_483_647));
      else emit();
    };
    update();
    window.addEventListener("pageshow", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [due, clock]);
  const elapsed = useSyncExternalStore(subscribeDeadline, () => !!due && clock() >= due, () => false);
  if (!data || !elapsed) return data;
  return {
    ...data,
    results: data.results.map(row => row.status === "pending" ? { ...row, status: "awaiting" as const } : row),
  };
}

export type OutlookPanel = "sources" | "review";
export interface OutlookOptions {
  /** Pass false while the section is offscreen. Explicit permalinks still load. */
  enabled?: boolean;
  reader?: OutlookReader;
  /** Restore an in-page source when the active fragment belongs to another section. */
  initialWeek?: string;
}

/** State only. The host owns layout, focus, scroll and presentation. */
export function useOutlook({ enabled = true, reader = published, initialWeek }: OutlookOptions = {}) {
  const requested = useSyncExternalStore(subscribe, route, serverRoute);
  const { dates, loadOutlook, loadReview } = reader;
  // A jump to another section is not a week switch. Keep the dated issue,
  // disclosures and layout intact for native Back. #outlook still means latest.
  const [lastWeek, rememberWeek] = useState(initialWeek ?? null);
  useEffect(() => {
    if (requested !== null) rememberWeek(dates.includes(requested) ? requested : null);
  }, [requested, dates]);
  const week = requested ?? (lastWeek && dates.includes(lastWeek) ? lastWeek : null);
  const end = week === null || week === "latest" ? dates[0] : week;
  const active = enabled || requested !== null;
  const exists = dates.includes(end);
  const story = useWeek(active && exists ? end : null, loadOutlook);
  const status = !active ? "idle" : !dates.length ? "empty" : !exists ? "missing" : story.status;
  const [panel, setPanel] = useState<OutlookPanel | null>(null);
  const [ref, setRef] = useState<{id:string; review:boolean} | null>(null);
  useEffect(() => { setPanel(null); setRef(null); }, [end, active, reader]);
  const current = story.data ? panel : null;
  const reviewLoad = useWeek(current === "review" ? end : null, loadReview);
  const review = { ...reviewLoad, data: useObservation(reviewLoad.data, reader.clock) };
  function lookup(id: string, inReview: boolean) {
    const sources = inReview ? review.data?.sources : story.data?.sources;
    return sources && Object.hasOwn(sources, id) ? sources[id] : null;
  }
  const source = ref && lookup(ref.id, ref.review);

  function select(day = "latest") {
    if (!dates.length || (day !== "latest" && !dates.includes(day))) return false;
    setPanel(null);
    setRef(null);
    const hash = outlookHash(day);
    if (hash === window.location.hash) return true;
    const oldURL = window.location.href;
    const next = window.history.state?.outlookCitation ? { ...window.history.state } : window.history.state;
    if (next?.outlookCitation) delete next.outlookCitation;
    window.history.pushState(next, "", hash);
    window.dispatchEvent(new HashChangeEvent("hashchange", { oldURL, newURL: window.location.href }));
    return true;
  }

  function toggle(next: OutlookPanel) {
    if (!story.data) return;
    setRef(null);
    setPanel(last => last === next ? null : next);
  }
  function openSource(id: string, inReview = current === "review") {
    if (!lookup(id, inReview)) return false;
    setRef({ id, review: inReview });
    return true;
  }
  function close() {
    if (source) setRef(null);
    else setPanel(null);
  }

  return {
    dates, end: end ?? null, status, story: story.data, retry: story.retry, select,
    pinnedWeek: exists && week && week !== "latest" ? week : undefined,
    panel: current, toggle, review, source, openSource, close,
  };
}
