// Some historical links are percent-encoded. Ignore incomplete escapes without
// losing the edition or double-decoding the fragment when changing languages.
export function fragment(url: Pick<Location, "hash">) {
  try {
    return decodeURIComponent(url.hash.slice(1));
  } catch {
    return "";
  }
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
