import { useEffect, useMemo, useState } from "react";
import { readEdition } from "../lib/reader-edition";
import { readingHref } from "../lib/reading";
import type { BriefEdition } from "../types";
import { StoryReader, type OnTopic } from "./News";
import { readingPlan } from "./readingPlan";

// A result may come from a different issue than the one behind the sheet.
// Load just that issue, without replacing the page, its filters or focus.
export function LinkedStory({
  editionId,
  storyId,
  english,
  move,
  close,
  onTopic,
}: {
  editionId: string;
  storyId: string;
  english: boolean;
  move: (id: string) => void;
  close: () => void;
  onTopic: OnTopic;
}) {
  const [attempt, setAttempt] = useState(0);
  const [edition, setEdition] = useState<BriefEdition | null>();
  useEffect(() => {
    const controller = new AbortController();
    readEdition(editionId, english, controller.signal, () => {}).then(
      (issue) => {
        if (!controller.signal.aborted) setEdition(issue);
      },
      () => {
        if (!controller.signal.aborted) setEdition(null);
      }
    );
    return () => controller.abort();
  }, [editionId, english, attempt]);
  const plan = useMemo(() => readingPlan(edition ?? undefined), [edition]);
  const index = plan.positions.get(storyId);
  if (edition && index !== undefined) {
    return (
      <StoryReader
        edition={edition}
        entries={plan.stories}
        index={index}
        english={english}
        move={move}
        close={close}
        onTopic={onTopic}
      />
    );
  }
  const t = (zh: string, en: string) => (english ? en : zh);
  return (
    <StoryReader english={english} close={close}>
      {edition === undefined ? (
        <div role="status">
          {t("正在读取报道…", "Loading story…")}
          <div className="r-loader-track" aria-hidden="true">
            <span />
          </div>
        </div>
      ) : (
        <>
          <p role="alert">
            {edition
              ? t("原期未收录这条报道。", "This story is missing from the edition.")
              : t("暂时无法读取原期报道。", "The original story is unavailable.")}
          </p>
          <div className="r-recovery-actions">
            {!edition && (
              <button
                className="r-button"
                onClick={(event) => {
                  event.currentTarget.closest("dialog")?.querySelector<HTMLButtonElement>(".r-sheet-close")?.focus();
                  setEdition(undefined);
                  setAttempt((value) => value + 1);
                }}
              >
                {t("重试", "Retry")}
              </button>
            )}
            <a href={readingHref(editionId, undefined, english)}>{t("打开原期", "Open edition")}</a>
          </div>
        </>
      )}
    </StoryReader>
  );
}
