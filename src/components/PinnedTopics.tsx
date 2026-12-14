import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CheckIcon as Check } from "@phosphor-icons/react/Check";
import { PushPinIcon as PushPin } from "@phosphor-icons/react/PushPin";
import { XIcon as X } from "@phosphor-icons/react/X";
import type { CatchupTopic } from "../lib/catchup";
import { changePin, pinnedTopicsKey, pinnedTopicsLimit, readPinnedTopics } from "../lib/pinned-topics";

export function PinnedTopics({
  topics,
  counts,
  selected,
  activeTopic,
  english,
  onChoose,
}: {
  topics: CatchupTopic[];
  counts: Map<string, number>;
  selected?: CatchupTopic;
  activeTopic: string;
  english: boolean;
  onChoose: (key: string) => void;
}) {
  const t = (zh: string, en: string) => (english ? en : zh);
  const [saved, setSaved] = useState(readPinnedTopics);
  const section = useRef<HTMLElement>(null);
  const removedFocusIndex = useRef<number | undefined>(undefined);
  const addedFocus = useRef(false);
  const labels = useMemo(() => new Map(topics.map(({ key, label }) => [key, label])), [topics]);

  useLayoutEffect(() => {
    if (addedFocus.current) {
      addedFocus.current = false;
      section.current?.querySelector<HTMLButtonElement>('.cu-pin-topic[aria-pressed="true"] + .cu-pin-remove')?.focus();
    }
    const index = removedFocusIndex.current;
    if (index === undefined) return;
    removedFocusIndex.current = undefined;
    const buttons = section.current?.querySelectorAll<HTMLButtonElement>(".cu-pin-topic");
    const target =
      buttons?.[Math.min(index, buttons.length - 1)] ??
      section.current?.querySelector<HTMLButtonElement>(".cu-pins-heading button") ??
      document.getElementById("cu-results-title");
    target?.focus();
  }, [saved.keys]);

  useEffect(() => {
    function sync(event: StorageEvent) {
      try {
        if (event.storageArea !== localStorage || (event.key !== pinnedTopicsKey && event.key !== null)) return;
        setSaved(readPinnedTopics());
      } catch {
        /* In-memory pins still work when storage is blocked. */
      }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  if (!selected && !saved.keys.length) return null;
  const pinned = Boolean(selected && saved.keys.includes(selected.key));
  const action = t("设为常看主题", "Pin this topic");
  return (
    <section ref={section} className="cu-pins" aria-labelledby="cu-pins-title">
      <div className="cu-pins-heading">
        <h3 id="cu-pins-title" className={saved.keys.length ? undefined : "r-sr-only"}>
          <PushPin aria-hidden="true" />
          {t("常看主题", "Pinned topics")}
          <span>
            {saved.keys.length}/{pinnedTopicsLimit}
          </span>
        </h3>
        {selected && !pinned && (
          <button
            className="cu-text-button"
            aria-label={action + " · " + selected.label}
            disabled={saved.keys.length >= pinnedTopicsLimit}
            onClick={(event) => {
              addedFocus.current = event.currentTarget === document.activeElement;
              setSaved(changePin(saved.keys, selected.key, false));
            }}
          >
            {!saved.keys.length && <PushPin aria-hidden="true" />}
            {action}
          </button>
        )}
      </div>
      {!saved.persistent && (
        <p className="cu-pins-warning" role="status">
          {t(
            "浏览器存储不可用，常看主题仅在本页临时保留，刷新后可能丢失。",
            "Browser storage is unavailable. Pins are temporary on this page and may be lost on reload."
          )}
        </p>
      )}
      <span hidden id="cu-pin-scope">
        {t("所选时间内的报道数", "Stories in the selected period")}
      </span>
      {saved.keys.length > 0 && (
        <ul>
          {saved.keys.map((key, index) => {
            const label = labels.get(key) ?? t(`当前语言未收录：${key}`, `Not indexed in this language: ${key}`);
            const count = counts.get(key) ?? 0;
            const active = activeTopic === key;
            return (
              <li key={key}>
                <button
                  className="cu-pin-topic"
                  aria-pressed={active}
                  aria-disabled={active || undefined}
                  tabIndex={active ? -1 : undefined}
                  aria-describedby="cu-pin-scope"
                  onClick={active ? undefined : () => onChoose(key)}
                >
                  {active && <Check weight="bold" aria-hidden="true" />}
                  <span>{label}</span>
                  <span className="cu-pin-count">{count}</span>
                </button>
                <button
                  className="cu-pin-remove"
                  aria-label={t(`取消常看 · ${label}`, `Unpin topic · ${label}`)}
                  onClick={() => {
                    removedFocusIndex.current = index;
                    setSaved(changePin(saved.keys, key, true));
                  }}
                >
                  {active ? t("取消常看", "Unpin") : <X aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {saved.persistent && saved.keys.length > 0 && <p>{t("仅保存在此浏览器", "Saved on this browser only")}</p>}
      {saved.keys.length >= pinnedTopicsLimit && (
        <p>{t("最多保留12个常看主题。移除一个后可继续添加。", "Keep up to 12 pinned topics. Remove one to add another.")}</p>
      )}
    </section>
  );
}
