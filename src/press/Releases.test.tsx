import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import archive from "../../public/data/archive/2026/10/2026-10-04-daily.json";
import { useCalendarFocus } from "../lib/calendar-focus";
import type { BriefEdition } from "../types";
import { Releases } from "./Releases";

const old = archive as BriefEdition;
const sample = {
  ...old,
  upcoming: old.upcoming.filter((item, i) => i < 13 || item.id.startsWith("upcoming-gears-of-war-e-day")),
};
const positionSection = vi.fn();
const days = () => [...document.querySelectorAll<HTMLButtonElement>(".r-calendar-day")];
const visible = () => [...document.querySelectorAll(".r-calendar-item")].filter(card => !card.closest("[hidden]"));
const click = (button: HTMLElement) => act(async () => button.click());
const escape = (node: HTMLElement) => act(async () => {
  node.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
});

let root: Root;
function Calendar({ edition, english }: { edition: BriefEdition; english: boolean }) {
  const focus = useCalendarFocus(edition.upcoming, edition.id, "newer");
  return <Releases location={new URL(location.href)} edition={edition} groups={focus.cards}
    focus={focus} state="ready" positionSection={positionSection} english={english} />;
}
const show = (edition = old, english = false) =>
  act(async () => root.render(<Calendar edition={edition} english={english} />));

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  history.replaceState({ keep: 1 }, "", "?q=Steam&edition=" + old.id + "#upcoming");
  document.body.innerHTML = '<div id="mount"></div>';
  root = createRoot(document.getElementById("mount")!);
  positionSection.mockClear();
});
afterEach(async () => {
  await act(async () => root.unmount());
  history.replaceState(null, "", "/");
  document.body.innerHTML = "";
});

describe("archive release days", () => {
  it("indexes a long issue without dropping anchors or counting multiple platforms twice", async () => {
    await show();
    expect(days()).toHaveLength(9);
    expect(visible()).toHaveLength(0);
    expect(days()[0].textContent).toContain("28 项");
    const cards = [...document.querySelectorAll(".r-calendar-item")];
    expect(cards).toHaveLength(136);
    const byDay = days().flatMap(day => [...document.getElementById(day.getAttribute("aria-controls")!)!.children]);
    expect(byDay.map(card => card.id)).toEqual(cards.map(card => card.id));
    expect(document.querySelectorAll("[data-calendar-record]")).toHaveLength(old.upcoming.length);
    for (const entry of old.upcoming) expect(document.getElementById("release-" + entry.id)).not.toBeNull();
  });

  it("lets browser find reveal a single date without changing the address or stealing focus", async () => {
    Object.defineProperty(HTMLElement.prototype, "onbeforematch", { value: null, configurable: true });
    try {
      await show(sample);
      const button = days()[1];
      const list = document.getElementById(button.getAttribute("aria-controls")!)!;
      expect(list.getAttribute("hidden")).toBe("until-found");
      await act(async () => { list.dispatchEvent(new Event("beforematch", { bubbles: true })); });
      expect(button.getAttribute("aria-expanded")).toBe("true");
      expect(visible()).toHaveLength(1);
      expect(location.hash).toBe("#upcoming");
      expect(document.activeElement).toBe(document.body);
      await click(button);
      expect(list.getAttribute("hidden")).toBe("until-found");
    } finally {
      Reflect.deleteProperty(HTMLElement.prototype, "onbeforematch");
    }
  });

  it("keeps each day and its evidence open independently", async () => {
    await show(sample);
    await click(days()[0]);
    const note = visible()[0].querySelector("details")!;
    await click(note.querySelector("summary")!);
    await click(days()[1]);
    expect(visible()).toHaveLength(14);
    await click(days()[0]);
    expect(visible()).toHaveLength(1);
    await click(days()[0]);
    expect(visible()[0].querySelector("details[open]")).toBe(note);
  });

  it("reveals a secondary platform before focusing it and closes one level at a time", async () => {
    const id = "release-upcoming-gears-of-war-e-day-xbox-series-x-s-us";
    history.replaceState(history.state, "", "#" + id);
    const length = history.length;
    await show(sample);
    const record = document.getElementById(id)!;
    expect(record.matches(".calendar-platform-record")).toBe(true);
    expect(record.closest("[hidden]")).toBeNull();
    expect(document.activeElement).toBe(record);
    expect(positionSection).toHaveBeenCalledExactlyOnceWith(id, expect.any(Function));
    const [, align] = positionSection.mock.calls[0];
    const game = record.closest("article")!;
    game.scrollIntoView = vi.fn();
    record.scrollIntoView = vi.fn();
    align();
    expect(game.scrollIntoView).toHaveBeenCalledOnce();
    vi.spyOn(record, "getBoundingClientRect").mockReturnValue(new DOMRect(0, window.innerHeight, 120, 60));
    align();
    expect(record.scrollIntoView).toHaveBeenCalledOnce();
    const button = document.querySelector<HTMLButtonElement>('.r-calendar-day[aria-expanded="true"]')!;
    const summary = record.querySelector("summary")!;
    await click(summary);
    await escape(summary);
    expect(summary.closest("details")!.open).toBe(false);
    expect(document.activeElement).toBe(summary);
    expect(location.hash).toBe("#" + id);
    await escape(summary);
    await show(sample);
    expect(document.activeElement).toBe(button);
    expect(visible()).toHaveLength(0);
    expect(location.hash).toBe("#upcoming");
    expect(location.search).toBe("?q=Steam&edition=" + old.id);
    expect(history.state).toEqual({ keep: 1 });
    expect(history.length).toBe(length);
  });

  it("keeps a linked date open without reordering noncontiguous days", async () => {
    const id = "release-" + old.upcoming[0].id;
    history.replaceState(null, "", "#" + id);
    const mixed = { ...sample, upcoming: [sample.upcoming[0], ...sample.upcoming.slice(13), ...sample.upcoming.slice(1, 13)] };
    await show(mixed, true);
    expect(days().map(day => day.querySelector("time")!.dateTime)).toEqual(["2026-10-05", "2026-10-06", "2026-10-05"]);
    expect(days()[0].textContent).toContain("1 release");
    expect(days()[2].textContent).toContain("12 releases");
    history.replaceState(null, "", "#outlook");
    await show(mixed, true);
    expect(document.getElementById(id)?.closest("[hidden]")).toBeNull();
    expect(positionSection).toHaveBeenCalledTimes(1);
    await click(days()[0]);
    expect(location.hash).toBe("#outlook");
  });

  it("keeps short schedules immediately readable", async () => {
    await show({ ...old, upcoming: old.upcoming.slice(0, 12) });
    expect(days()).toHaveLength(0);
    expect(visible()).toHaveLength(12);
  });
});
