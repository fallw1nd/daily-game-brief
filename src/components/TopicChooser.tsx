import { useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { CaretDownIcon as CaretDown } from "@phosphor-icons/react/CaretDown";
import { CheckIcon as Check } from "@phosphor-icons/react/Check";
import { MagnifyingGlassIcon as MagnifyingGlass } from "@phosphor-icons/react/MagnifyingGlass";
import { XIcon as X } from "@phosphor-icons/react/X";
import type { BriefSearchEntry } from "../types";
import { createTopicFinder, topicKey, type CatchupTopic } from "../lib/catchup";
import { topicDraft } from "./TopicTimeline.position";

export interface TopicInput {
  query: string;
  setQuery: (query: string) => void;
}

interface ChooserProps {
  ref: Ref<TopicInput>;
  stories: BriefSearchEntry[];
  topics: CatchupTopic[];
  counts: Map<string, number>;
  topic: string;
  english: boolean;
  onChoose: (key: string) => void;
}

const batch = 32;
const optionId = (index: number) => `cu-option-${index}`;

// Different keys can legitimately share a title. Keep both identities and
// distinguish them with a real archived headline, never an inferred alias.
function topicExamples(topics: CatchupTopic[], stories: BriefSearchEntry[]) {
  const used = new Set<string>();
  const shared = new Set<string>();
  for (const { label } of topics) {
    if (used.has(label)) shared.add(label);
    used.add(label);
  }
  const keys = new Set(topics.filter(({ label }) => shared.has(label)).map(({ key }) => key));
  const examples = new Map<string, BriefSearchEntry>();
  for (const story of stories) {
    const key = topicKey(story);
    if (!keys.has(key)) continue;
    const prior = examples.get(key);
    if (!prior || story.date > prior.date) examples.set(key, story);
  }
  return examples;
}

// Only the confirmed topic changes the timeline. Typing, browsing and IME
// composition are local, even when the input sits above hundreds of stories.
export function TopicChooser({ ref, stories, topics, counts, topic, english, onChoose }: ChooserProps) {
  const t = (zh: string, en: string) => (english ? en : zh);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const composing = useRef(false);
  const [query, setQuery] = useState(topicDraft);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [start, setStart] = useState(0);
  const examples = useMemo(() => topicExamples(topics, stories), [topics, stories]);
  const find = useMemo(() => createTopicFinder(stories), [stories]);
  // Start with topics that have reports in this window. Equal counts keep
  // the overall index order, including searchable topics outside the window.
  const ranked = useMemo(
    () => [...topics].sort((a, b) => (counts.get(b.key) ?? 0) - (counts.get(a.key) ?? 0)),
    [topics, counts]
  );
  const options = useMemo(() => {
    if (!query.trim()) return ranked;
    const keys = find(query);
    return ranked.filter(({ key }) => keys.has(key));
  }, [ranked, find, query]);
  const total = options.length;
  const end = Math.min(start + 2 * batch, total);
  const expanded = open && total > 0;
  const focused = expanded && active >= start && active < end;
  const current = topics.find(({ key }) => key === topic)?.label ?? (topic ? t("此主题未收录", "Topic not indexed") : "");
  const empty = !query.trim();

  function resetPopup(show: boolean) {
    setOpen(show);
    setStart(0);
    setActive(-1);
    if (list.current) list.current.scrollTop = 0;
  }
  function changeQuery(value: string, show: boolean) {
    setQuery(value);
    resetPopup(show);
  }
  useImperativeHandle(ref, () => ({ query, setQuery: (value) => changeQuery(value, false) }), [query]);

  // On mobile, the software keyboard can shrink just the visual viewport.
  // Keep both the match count and the first few rows within the reading area.
  useLayoutEffect(() => {
    if (!open) return;
    const viewport = window.visualViewport;
    function fit(event?: Event) {
      const field = input.current;
      const control = field?.closest(".cu-topic-select");
      if (!field || !control || !list.current) return;
      const bounds = control.getBoundingClientRect();
      const top = viewport?.offsetTop ?? 0;
      const bottom = top + (viewport?.height ?? window.innerHeight);
      if (event && (bounds.bottom <= top || bounds.top >= bottom)) return;
      const inset = parseFloat(getComputedStyle(field).scrollMarginTop) || 0;
      if (bounds.top < top + inset || bounds.bottom + 155 > bottom) {
        const filters = field.closest(".cu-filters");
        const fits = filters && inset + filters.getBoundingClientRect().height + 155 <= bottom - top;
        (fits ? filters : control).scrollIntoView?.({ block: "start", behavior: "instant" });
      }
      const room = Math.max(92, bottom - control.getBoundingClientRect().bottom - 16);
      list.current.style.setProperty("--cu-room", `${room}px`);
    }
    fit();
    viewport?.addEventListener("resize", fit);
    return () => viewport?.removeEventListener("resize", fit);
  }, [open]);

  // Keep at most two batches mounted. Retain a real row across each shift
  // instead of guessing the height of long, wrapped Chinese or English names.
  const anchor = useRef<{ item: Element; top: number } | null>(null);
  function browse() {
    const box = list.current;
    if (!box || anchor.current || !box.clientHeight) return;
    const down = end < total && box.scrollHeight - box.clientHeight - box.scrollTop < 88;
    const up = start > 0 && box.scrollTop < 88;
    if (!down && !up) return;
    const next = down ? Math.min(start + batch, total - 2 * batch) : Math.max(0, start - batch);
    const item = box.children[Math.max(0, next - start)];
    anchor.current = { item, top: item.getBoundingClientRect().top };
    setStart(next);
    if (active < next || active >= next + 2 * batch) setActive(-1);
  }
  useLayoutEffect(() => {
    const box = list.current;
    const saved = anchor.current;
    anchor.current = null;
    if (!box) return;
    if (saved && box.contains(saved.item)) box.scrollTop += saved.item.getBoundingClientRect().top - saved.top;
    if (!focused) return;
    const row = box.children[active - start];
    const bounds = box.getBoundingClientRect();
    const rect = row.getBoundingClientRect();
    if (rect.top < bounds.top) box.scrollTop += rect.top - bounds.top;
    else if (rect.bottom > bounds.bottom) box.scrollTop += rect.bottom - bounds.bottom;
  }, [active, focused, start]);

  function move(index: number) {
    setOpen(true);
    const next = Math.max(0, Math.min(total - 1, index));
    if (next < start || next >= end) setStart(Math.max(0, Math.min(next - batch, total - 2 * batch)));
    setActive(next);
  }

  function keydown(event: KeyboardEvent<HTMLInputElement>) {
    if (composing.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    const { key } = event;
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (key === "Escape" && (open || query)) {
      event.preventDefault();
      event.stopPropagation();
      changeQuery(expanded ? query : "", false);
    } else if (event.altKey && (key === "ArrowDown" || key === "ArrowUp")) {
      event.preventDefault();
      resetPopup(key === "ArrowDown");
    } else if (total && (key === "ArrowDown" || key === "ArrowUp")) {
      event.preventDefault();
      if (key === "ArrowDown") move(focused ? active + 1 : 0);
      else move(focused ? active - 1 : total - 1);
    } else if (key === "Enter" && total) {
      event.preventDefault();
      if (focused) onChoose(options[active].key);
      else if (expanded && !empty && total === 1) onChoose(options[0].key);
      else move(0);
    } else if (key === "ArrowLeft" || key === "ArrowRight" || key === "Home" || key === "End") {
      setActive(-1); // Leave native text editing and caret movement intact.
    }
  }

  return (
    <div className="cu-topic-select">
      <div className="cu-topic-label">
        <label id="cu-topic-label" htmlFor="cu-topic-search">
          {t("查找主题", "Find a topic")}
        </label>
        <small id="cu-topic-matches" role="status">
          {empty
            ? t(`共 ${total} 个主题`, `${total} ${total === 1 ? "topic" : "topics"}`)
            : t(`找到 ${total} 个主题`, `${total} matching ${total === 1 ? "topic" : "topics"}`)}
        </small>
      </div>
      <div className="cu-query">
        <MagnifyingGlass aria-hidden="true" />
        <input
          id="cu-topic-search"
          ref={input}
          role="combobox"
          data-topic={topic}
          value={query || (open ? "" : current)}
          placeholder={current || t("中文或英文名称", "Chinese or English name")}
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-expanded={expanded}
          aria-autocomplete="list"
          aria-controls="cu-topic-choice"
          aria-activedescendant={focused ? optionId(active) : undefined}
          aria-describedby="cu-topic-matches"
          onFocus={() => setOpen(true)}
          onClick={() => {
            setOpen(true);
            setActive(-1);
          }}
          onBlur={() => {
            // Focus can move to the heading during acceptance. Don't overwrite
            // the just-committed selection with the previous input draft.
            composing.current = false;
            resetPopup(false);
          }}
          onChange={(event) => changeQuery(event.target.value, true)}
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={() => {
            composing.current = false;
          }}
          onKeyDown={keydown}
        />
        <button
          type="button"
          tabIndex={-1}
          aria-controls="cu-topic-choice"
          aria-expanded={query ? undefined : expanded}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            input.current?.focus();
            changeQuery("", !!query || !open);
          }}
        >
          {query ? <X aria-hidden="true" /> : <CaretDown aria-hidden="true" />}
          <span className="r-sr-only">
            {query ? t("清除搜索", "Clear search") : open ? t("收起主题", "Hide topics") : t("浏览主题", "Browse topics")}
          </span>
        </button>
      </div>
      <div
        ref={list}
        id="cu-topic-choice"
        role="listbox"
        aria-labelledby="cu-topic-label"
        hidden={!expanded}
        onScroll={browse}
        onMouseDown={(event) => event.preventDefault()}
      >
        {expanded &&
          options.slice(start, end).map(({ key, label }, i) => {
            const index = start + i;
            const count = counts.get(key) ?? 0;
            const example = examples.get(key);
            return (
              <div
                key={key}
                id={optionId(index)}
                role="option"
                data-topic={key}
                aria-selected={active === index}
                aria-current={key === topic || undefined}
                aria-setsize={total}
                aria-posinset={index + 1}
                onClick={() => onChoose(key)}
              >
                <span>
                  {label}
                  {example && (
                    <span className="cu-topic-example">
                      <time dateTime={example.date}>{example.date}</time> · {example.headline}
                    </span>
                  )}
                </span>
                {key === topic && <Check aria-hidden="true" />}
                <small>
                  {count}
                  <span className="r-sr-only">{t(" 条记录", count === 1 ? " story" : " stories")}</span>
                </small>
              </div>
            );
          })}
      </div>
    </div>
  );
}
