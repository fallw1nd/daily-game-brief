import { useEffect, type RefObject } from "react";

// The classic reader reveals each rule once. A missed observer only skips a
// decoration, never a heading or article. Other entrance motion lives in CSS.
export function useEditorialMotion(scope: RefObject<HTMLElement | null>, editionId?: string) {
  useEffect(() => {
    const root = scope.current;
    if (!editionId || !root || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const headers = root.querySelectorAll<HTMLElement>(".section-header");
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.setAttribute("data-seen", "");
        observer.unobserve(entry.target);
      }
    });
    headers.forEach((header) => observer.observe(header));
    return () => {
      observer.disconnect();
      headers.forEach((header) => header.removeAttribute("data-seen"));
    };
  }, [scope, editionId]);
}
