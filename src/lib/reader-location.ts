// Some historical links are percent-encoded. Ignore incomplete escapes without
// losing the edition or double-decoding the fragment when changing languages.
export function fragment(url: Pick<Location, "hash">) {
  try {
    return decodeURIComponent(url.hash.slice(1));
  } catch {
    return "";
  }
}

// A section or story permalink needs its destination before the cover.
export function atEditionTop({ hash }: Pick<Location, "hash">) {
  return hash === "" || hash === "#top" || hash === "#content";
}

// The similarly named department contains news about upcoming games.
export function releaseAnchor(id: string) {
  return id.startsWith("release-") && id !== "release-news";
}

export function primaryClick(
  event: Pick<MouseEvent, "defaultPrevented" | "button" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey">
) {
  return !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

// Preserve a reading row's position when possible. After a rotation, zoom
// or font change its saved offset can be under the masthead or off screen.
export function readingRowShift(row: HTMLElement, savedTop: number, rect = row.getBoundingClientRect()) {
  const inset = parseFloat(getComputedStyle(row).scrollMarginTop) || 0;
  const last = window.innerHeight - rect.height;
  const outside = rect.height > 0 && (savedTop >= window.innerHeight || savedTop + rect.height <= inset);
  const wanted = outside ? (inset + last) / 2 : Math.min(savedTop, last);
  return rect.top - Math.max(inset, wanted);
}
