import { readingRowShift } from "../lib/reader-location";

// Only confirmed filters belong in the URL. Drafts live in the current
// document, keyed by a small handle so Back and Forward can revisit each one.
const drafts = new Map<number, string>();
let sequence = Date.now();

interface TopicPosition {
  search: string;
  open?: boolean;
  returnToList?: boolean;
  draft?: number;
  y?: number;
  href?: string;
  top?: number;
  keyboard?: boolean;
  target?: "button" | "article";
}

export function currentPosition(): TopicPosition | undefined {
  const saved = window.history.state?.catchupPosition;
  return saved?.search === window.location.search ? saved : undefined;
}

export function topicDraft() {
  const token = currentPosition()?.draft;
  return token ? (drafts.get(token) ?? "") : "";
}

function keepDraft(query: string) {
  if (!query) return;
  // Cap memory even if the reader keeps navigating between different drafts.
  if (drafts.size >= 16) drafts.delete(drafts.keys().next().value!);
  drafts.set(++sequence, query);
  return sequence;
}

// When the reader leaves through the masthead, the trigger is outside the
// timeline. Anchor to the report at the centre, not an unrelated header link.
function visibleStory(timeline: HTMLElement | null) {
  if (!timeline || window.scrollY <= 0) return;
  const middle = window.innerHeight / 2;
  return Array.from(timeline.querySelectorAll<HTMLElement>(".cu-story")).find((story) => {
    const rect = story.getBoundingClientRect();
    return rect.top <= middle && rect.bottom > middle;
  });
}

export function rememberPosition(
  timeline: HTMLElement | null,
  open: boolean,
  query: string,
  trigger?: HTMLButtonElement | HTMLAnchorElement,
  keyboard?: boolean,
  url = new URL(window.location.href)
) {
  const item = trigger ?? visibleStory(timeline);
  const link = item?.closest(".cu-story")?.querySelector("a");
  const catchupPosition: TopicPosition = {
    search: url.search,
    y: window.scrollY,
    href: link?.href,
    top: item?.getBoundingClientRect().top,
    target: !trigger ? "article" : trigger.tagName === "BUTTON" ? "button" : undefined,
    keyboard,
    open,
    draft: keepDraft(query),
    returnToList: currentPosition()?.returnToList,
  };
  window.history.replaceState({ ...window.history.state, catchupPosition }, "", url);
}

export function restorePosition(timeline: HTMLElement | null, saved: TopicPosition) {
  const link = Array.from(timeline?.querySelectorAll("a") ?? []).find((row) => row.href === saved.href);
  const story = link?.closest<HTMLElement>(".cu-story");
  const target = saved.target === "button" ? story?.querySelector("button") : saved.target === "article" ? story : link;
  if (saved.keyboard) target?.focus({ preventScroll: true });
  // Older entries only have y. A stable link survives wrapping, date controls
  // and changes to the number of pins above the original article.
  let top = saved.y;
  if (target && Number.isFinite(saved.top)) {
    // A passive reading position may deliberately show only part of a summary.
    const shift = target === story ? target.getBoundingClientRect().top - saved.top! : readingRowShift(target, saved.top!);
    top = window.scrollY + shift;
  }
  window.scrollTo({ top, behavior: "instant" });
}
