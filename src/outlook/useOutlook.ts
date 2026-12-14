import { useEffect, useState, useSyncExternalStore } from "react";
import { outlookDate, outlookHash } from "./location";
import { reader as published, type OutlookReader } from "./reader";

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

export type OutlookPanel = "sources" | "review";
export interface OutlookOptions {
  /** Pass false while the section is offscreen. Explicit permalinks still load. */
  enabled?: boolean;
  reader?: OutlookReader;
}

/** State only. The host owns layout, focus, scroll and presentation. */
export function useOutlook({ enabled = true, reader = published }: OutlookOptions = {}) {
  const requested = useSyncExternalStore(subscribe, route, serverRoute);
  const { dates, loadOutlook, loadReview } = reader;
  const end = requested === null || requested === "latest" ? dates[0] : requested;
  const active = enabled || requested !== null;
  const exists = dates.includes(end);
  const story = useWeek(active && exists ? end : null, loadOutlook);
  const status = !active ? "idle" : !dates.length ? "empty" : !exists ? "missing" : story.status;
  const [panel, setPanel] = useState<OutlookPanel | null>(null);
  const [ref, setRef] = useState<string | null>(null);
  useEffect(() => { setPanel(null); setRef(null); }, [end, active, reader]);
  const current = story.data ? panel : null;
  const review = useWeek(current === "review" ? end : null, loadReview);
  const sources = current === "review" ? review.data?.sources : story.data?.sources;
  const known = (id: string) => !!sources && Object.hasOwn(sources, id);
  const source = ref !== null && known(ref) ? sources![ref] : null;

  function select(day = "latest") {
    if (!dates.length || (day !== "latest" && !dates.includes(day))) return false;
    setPanel(null);
    setRef(null);
    const hash = outlookHash(day);
    if (hash === window.location.hash) return true;
    const oldURL = window.location.href;
    window.history.pushState(window.history.state, "", hash);
    window.dispatchEvent(new HashChangeEvent("hashchange", { oldURL, newURL: window.location.href }));
    return true;
  }

  function toggle(next: OutlookPanel) {
    if (!story.data) return;
    setRef(null);
    setPanel(last => last === next ? null : next);
  }
  function openSource(id: string) {
    if (!known(id)) return false;
    setRef(id);
    return true;
  }
  function close() {
    if (source) setRef(null);
    else setPanel(null);
  }

  return {
    dates, end: end ?? null, status, story: story.data, retry: story.retry, select,
    panel: current, toggle, review, source, openSource, close,
  };
}
