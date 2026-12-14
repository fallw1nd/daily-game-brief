import { useCallback, useEffect, useRef } from "react";
import { fragment, releaseAnchor } from "../lib/reader-location";

// A permalink may land before the manifest, artwork, fonts and weekly issue
// have their final sizes. Keep the chosen heading below the masthead until
// the first reader input. A saved row may need its own viewport offset.
export function useSectionPosition() {
  const cancel = useRef<() => void>(() => {});
  useEffect(() => () => cancel.current(), []);
  return useCallback((id: string, restore?: () => void) => {
    cancel.current();
    let observer: ResizeObserver | undefined;
    const controller = new AbortController();
    const stop = () => {
      controller.abort();
      observer?.disconnect();
      cancelAnimationFrame(frame);
    };
    const leftRelease = () => releaseAnchor(id) && fragment(window.location) !== id;
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(id);
      if (leftRelease() || !target || target.closest("[hidden]")) {
        stop();
        return;
      }
      const align = () => {
        if (leftRelease() || !target.isConnected || target.closest("[hidden]")) {
          stop();
          return;
        }
        if (restore) {
          restore();
          return;
        }
        const margin = parseFloat(getComputedStyle(target).scrollMarginTop);
        if (!Number.isFinite(margin) || Math.abs(target.getBoundingClientRect().top - margin) > 1) {
          target.scrollIntoView?.({ block: "start", behavior: "instant" });
        }
      };
      align();
      if (typeof ResizeObserver === "undefined") {
        stop();
        return;
      }
      observer = new ResizeObserver(align);
      for (const item of document.querySelectorAll(".r-header, #top, #upcoming, #outlook")) observer.observe(item);
      if (releaseAnchor(id)) {
        window.addEventListener(
          "hashchange",
          () => {
            if (leftRelease()) stop();
          },
          { signal: controller.signal }
        );
      }
    });
    window.addEventListener("popstate", stop, { signal: controller.signal });
    for (const type of ["pointerdown", "touchmove", "wheel", "keydown", "input"]) {
      window.addEventListener(type, stop, { signal: controller.signal, passive: true, capture: true });
    }
    cancel.current = stop;
    return stop;
  }, []);
}
