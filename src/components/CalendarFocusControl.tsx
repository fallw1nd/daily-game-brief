import { CaretDown } from "@phosphor-icons/react";
import type { useCalendarFocus } from "../lib/calendar-focus";

interface Props {
  focus: ReturnType<typeof useCalendarFocus>;
  english?: boolean;
  listId?: string;
  onToggle?: () => void;
}

export function CalendarFocusControl({ focus, english = false, listId, onToggle = focus.toggle }: Props) {
  const { expanded, selectedCards, totalCards } = focus;
  if (focus.status === "unavailable") {
    return (
      <p className="r-calendar-note">
        {english ? "Focus selection unavailable. Showing all plans." : "重点筛选暂不可用或已过期，已显示全部日程。"}
      </p>
    );
  }
  if (!focus.canToggle) return null;
  const t = (zh: string, en: string) => (english ? en : zh);
  return (
    <div className="calendar-focus-control">
      <button
        type="button"
        className={listId ? undefined : "r-button"}
        aria-expanded={expanded}
        aria-controls={listId}
        aria-describedby={listId && listId + "-count"}
        onClick={onToggle}
      >
        {expanded
          ? t("只看重点 " + selectedCards + " 项", "Show " + selectedCards + " featured")
          : t("查看全部 " + totalCards + " 项", "Show all " + totalCards)}
        {listId && <CaretDown aria-hidden="true" />}
      </button>
    </div>
  );
}
