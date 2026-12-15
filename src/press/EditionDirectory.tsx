import { useLayoutEffect, useRef, type MouseEvent } from "react";
import { readingHref } from "../lib/reading";
import { primaryClick } from "../lib/reader-location";
import type { BriefEdition } from "../types";
import { Headline, sectionNames, StoryFlags, type ReadStory } from "./News";
import type { readingPlan } from "./readingPlan";
import { Sheet } from "./Sheet";
import { listHeadline } from "./typography";

interface Props {
  edition: BriefEdition;
  english: boolean;
  plan: ReturnType<typeof readingPlan>;
  open: ReadStory;
  jump: (id: string) => void;
  close: () => void;
}

export function EditionDirectory({ edition, english, plan, open, jump, close }: Props) {
  const { sections, showcases, stories } = plan;
  const body = useRef<HTMLDivElement>(null);
  const t = (zh: string, en: string) => (english ? en : zh);
  const title = t("本期目录", "Contents");
  const section = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    if (!primaryClick(event)) return;
    event.preventDefault();
    jump(id);
  };

  useLayoutEffect(() => {
    const item = window.history.state?.directoryItem;
    if (!item) return;
    const link = Array.from(body.current?.querySelectorAll<HTMLElement>("[data-story]") ?? []).find(
      (el) => el.dataset.story === item
    );
    if (!link) return;
    // The browser can focus the fragment itself after React opens the dialog.
    const frame = requestAnimationFrame(() => {
      link.focus({ preventScroll: true });
      link.scrollIntoView?.({ block: "nearest", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <Sheet
      label={title}
      title={
        <span className="r-story-issue">
          {title}
          <time dateTime={edition.date}>{edition.date.replaceAll("-", ".")}</time>
        </span>
      }
      english={english}
      onDismiss={close}
    >
      <div className="r-sheet-body r-edition-directory" id="edition-directory" ref={body}>
        {(sections.length > 0 || showcases.length > 0) && (
          <nav className="r-section-nav" aria-label={t("本期栏目", "Edition sections")}>
            {sections.map(({ key, id, entries }) => (
              <a key={key} href={"#" + id} onClick={(event) => section(event, id)}>
                {sectionNames[key][english ? 1 : 0]}
                <span>{entries.length}</span>
              </a>
            ))}
            {showcases.map(({ group }) => (
              <a key={group.id} href={"#" + group.id} onClick={(event) => section(event, group.id)}>
                {english ? group.titleEn : group.title}
              </a>
            ))}
          </nav>
        )}
        <nav aria-label={t("本期新闻目录", "Edition contents")}>
          <ol>
            {stories.map((entry) => {
              const headline = listHeadline(entry, english, edition.id);
              return (
                <li key={entry.id}>
                  <a
                    href={readingHref(edition.id, entry.id, english)}
                    aria-haspopup="dialog"
                    data-story={entry.id}
                    onClick={(event) => open(event, entry.id)}
                  >
                    {entry === plan.lead && <small className="r-directory-lead">{t("头条", "Lead")}</small>}
                    <StoryFlags entry={entry} english={english} headline={headline} />
                    <Headline text={headline} />
                  </a>
                </li>
              );
            })}
          </ol>
        </nav>
      </div>
    </Sheet>
  );
}
