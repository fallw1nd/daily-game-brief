import { useEffect, useSyncExternalStore } from "react";
import { readingLanguageHref } from "../lib/reading";
import { fragment } from "../lib/reader-location";
import type { BriefEdition } from "../types";

function onLocationChange(notify: () => void) {
  window.addEventListener("hashchange", notify);
  window.addEventListener("popstate", notify);
  return () => {
    window.removeEventListener("hashchange", notify);
    window.removeEventListener("popstate", notify);
  };
}

const currentHref = () => window.location.href;

export function classicLanguageHref(href: string, english: boolean, editionId?: string) {
  const url = new URL(readingLanguageHref(new URL(href), editionId, english), href);
  url.searchParams.set("view", "classic");
  return url.pathname + url.search + url.hash;
}

export function classicEditionHref(english: boolean, editionId?: string, entryId = "top") {
  const params = new URLSearchParams({ view: "classic" });
  if (editionId) params.set("edition", editionId);
  if (english) params.set("lang", "en");
  return import.meta.env.BASE_URL + "?" + params + "#" + encodeURIComponent(entryId);
}

export function LocaleSwitch({ english = false, editionId }: { english?: boolean; editionId?: string }) {
  const href = useSyncExternalStore(onLocationChange, currentHref, currentHref);
  return (
    <a
      className="locale-toggle theme-toggle interaction-state"
      href={classicLanguageHref(href, !english, editionId)}
      lang={english ? "zh-CN" : "en"}
      aria-label={english ? "中文 · 切换到简体中文" : "EN · Switch to English"}
      title={english ? "简体中文" : "English"}
    >
      <span>{english ? "中文" : "EN"}</span>
    </a>
  );
}

export function useClassicPosition(edition: BriefEdition | null) {
  useEffect(() => {
    const id = fragment(window.location);
    if (!edition || !id) return;
    const target = document.getElementById(id) ?? document.getElementById("lead-" + id);
    if (!target) return;
    const frame = requestAnimationFrame(() => {
      if (fragment(window.location) === id && target.isConnected) target.scrollIntoView?.({ block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, [edition]);
}
