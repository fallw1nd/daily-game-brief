import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CaretDownIcon as CaretDown } from "@phosphor-icons/react/CaretDown";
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
  const [expandedFor, setExpandedFor] = useState<string | null>(null);
  const section = useRef<HTMLElement>(null);
  const removedFocusIndex = useRef<number | undefined>(undefined);
  const actionFocus = useRef(false);
  const labels = useMemo(() => new Map(topics.map(({ key, label }) => [key, label])), [topics]);

  useLayoutEffect(() => {
    if (actionFocus.current) {
      actionFocus.current = false;
      section.current?.querySelector<HTMLButtonElement>('.cu-pin-action, .cu-pin-topic[aria-pressed="true"] + .cu-pin-remove')?.focus();
    }
    const index = removedFocusIndex.current;
    if (index === undefined) return;
    removedFocusIndex.current = undefined;
    const buttons = section.current?.querySelectorAll<HTMLButtonElement>(
      '.cu-pin-topic[aria-pressed="false"], .cu-pin-topic[aria-pressed="true"] + .cu-pin-remove'
    );
    const target =
      buttons?.[Math.min(index, buttons.length - 1)] ??
      section.current?.querySelector<HTMLButtonElement>(".cu-pin-action") ??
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
  const count = saved.keys.length;
  const pinned = saved.keys.includes(activeTopic);
  const full = count >= pinnedTopicsLimit;
  // The timeline heading already names the current topic and gives its count.
  // A missing-language pin still needs its label and a way to remove it.
  const hasList = count > 0 && !(count === 1 && pinned && selected);
  const foldable = count > 2 && (!activeTopic || !!selected);
  const expanded = hasList && (!foldable || expandedFor === activeTopic);
  const showAction = pinned ? !expanded : !!selected;
  const local = saved.persistent ? t("仅保存在此浏览器", "Saved on this browser only") : undefined;
  const action = pinned ? t("取消常看", "Unpin") : t("设为常看主题", "Pin this topic");
  const caption = (
    <>
      <PushPin aria-hidden="true" />
      {t("常看主题", "Pinned topics")}
      <span>{count}</span>
    </>
  );
  return (
    <section ref={section} className="cu-pins" aria-labelledby="cu-pins-title">
      <div className="cu-pins-heading">
        <h3 id="cu-pins-title" className={hasList ? undefined : "r-sr-only"} title={local}>
          {foldable ? (
            <button
              className="cu-pins-toggle"
              aria-controls="cu-pin-list"
              aria-expanded={expanded}
              onClick={() => setExpandedFor(expanded ? null : activeTopic)}
            >
              {caption}
              <CaretDown aria-hidden="true" />
            </button>
          ) : caption}
        </h3>
        {showAction && (
          <button
            className="cu-text-button cu-pin-action"
            aria-label={action + " · " + (selected?.label ?? activeTopic)}
            title={local}
            disabled={full && !pinned}
            onClick={(event) => {
              actionFocus.current = event.currentTarget === document.activeElement;
              setSaved(changePin(saved.keys, activeTopic, pinned));
            }}
          >
            {!hasList && <PushPin aria-hidden="true" />}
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
      {hasList && (
        <ul id="cu-pin-list" hidden={!expanded}>
          {expanded && saved.keys.map((key, index) => {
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
                  onClick={active ? undefined : () => {
                    setExpandedFor(null);
                    onChoose(key);
                  }}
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
      {full && selected && !pinned && (
        <p>{t(`常看已满 ${pinnedTopicsLimit} 个，请先移除一个。`, `${pinnedTopicsLimit} pins saved. Remove one to pin another.`)}</p>
      )}
    </section>
  );
}
