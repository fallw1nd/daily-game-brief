import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
const { metadata } = vi.hoisted(() => ({ metadata: {} as Record<string, unknown> }));
vi.mock("../generated/calendar-focus.json", () => ({ default: metadata }));
import { calendarSnapshot, resolveCalendarFocus, useCalendarFocus } from "../lib/calendar-focus";
import { CalendarFocusControl } from "./CalendarFocusControl";
import { Releases } from "../press/Releases";
import ReadingApp from "../ReadingApp";
import fixture from "../../public/data/archive/2026/09/2026-09-07-daily.json";
import type { BriefEdition, BriefManifest, UpcomingEntry } from "../types";
const items = ["Focus", "Other"].map((name, index) => ({ id: String(index), date: "2026-10-24", title: { title_key: name, title_en: name, title_zh_status: "unavailable" }, platforms: ["PC"], region: "Global", releaseType: "Full", source: { label: "Official", url: "https://example.com", kind: "primary" } })) as UpcomingEntry[];
const valid = () => ({ version: 1, status: "available", editionId: "latest", snapshot: calendarSnapshot(items), selectedIds: ["0"] });
function Harness({ editionId = "latest", english = false, rows = items }: { editionId?: string; english?: boolean; rows?: UpcomingEntry[] }) {
  const focus = useCalendarFocus(rows, editionId, "latest");
  return <><CalendarFocusControl focus={focus} english={english} /><ul>{focus.items.map(item => <li key={item.id}>{item.title.title_en}</li>)}</ul></>;
}
let root: Root;
async function render(editionId = "latest", english = false, rows = items) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  if (!root) { document.body.innerHTML = '<div id="test-root"></div>'; root = createRoot(document.getElementById("test-root")!); }
  await act(async () => root.render(<Harness editionId={editionId} english={english} rows={rows} />));
}
afterEach(async () => { if (root) await act(async () => root.unmount()); root = undefined as unknown as Root; document.body.innerHTML = ""; Object.keys(metadata).forEach(key => delete metadata[key]); });
describe("calendar focus", () => {
  it.each([[0, 0], [0, 2], [1, 1], [1, 2], [2, 2]])("only offers a meaningful view change for %i selected / %i total", async (selectedCount, totalCount) => {
    const rows = items.slice(0, totalCount);
    const selected = rows.slice(0, selectedCount);
    Object.assign(metadata, valid(), { snapshot: calendarSnapshot(rows), selectedIds: selected.map(item => item.id) });
    const result = resolveCalendarFocus(rows, "latest", "latest", metadata);
    expect(result.status).toBe("available");
    expect(result.selected).toEqual(selected);
    await render("latest", true, rows);
    const changesView = selectedCount > 0 && selectedCount < totalCount;
    expect(document.querySelectorAll("li")).toHaveLength(changesView ? selectedCount : totalCount);
    expect(document.querySelectorAll(".calendar-focus-control button")).toHaveLength(changesView ? 1 : 0);
    expect(document.querySelector(".r-calendar-note")).toBeNull();
  });

  it("filters the real reading calendar and retains all rows for historical editions", async () => {
    Object.assign(metadata, valid());
    await render();
    const edition = { ...fixture, id: "latest", upcoming: items } as BriefEdition;
    const manifest = { schemaVersion: 1, updatedAt: "now", latest: "latest", editions: [] } as BriefManifest;
    await act(async () => root.render(<ReadingApp initialEdition={edition} initialManifest={manifest} />));
    expect(document.querySelectorAll(".r-calendar-item")).toHaveLength(1);
    expect(document.querySelector(".r-release-date")?.textContent).toContain("重点");
    expect(document.querySelector(".r-release-index")).toBeNull();
    const toggle = document.querySelector<HTMLButtonElement>(".calendar-focus-control button")!;
    expect(toggle.textContent).toContain("查看全部 2 项");
    await act(async () => toggle.click());
    expect(document.querySelectorAll(".r-calendar-item")).toHaveLength(2);
    expect(document.querySelectorAll(".r-release-date > span")).toHaveLength(1);
    expect(toggle.textContent).toContain("只看重点 1 项");
    await act(async () => root.render(<ReadingApp initialEdition={{ ...edition, id: "archive" }} initialManifest={manifest} />));
    expect(document.querySelectorAll(".r-calendar-item")).toHaveLength(2);
    expect(document.querySelector(".calendar-focus-control")).toBeNull();
    expect(document.querySelector(".r-release-date")?.textContent).not.toContain("重点");
  });

  it("renders all cards once when none are featured, with no empty filter state to toggle into", async () => {
    Object.assign(metadata, valid(), { selectedIds: [] });
    await render();
    const edition = { ...fixture, id: "latest", upcoming: items } as BriefEdition;
    const manifest = { schemaVersion: 1, updatedAt: "now", latest: "latest", editions: [] } as BriefManifest;
    await act(async () => root.render(<ReadingApp initialEdition={edition} initialManifest={manifest} />));
    expect(document.querySelectorAll(".r-calendar-item")).toHaveLength(2);
    expect(document.querySelector(".r-calendar-empty, .calendar-focus-control")).toBeNull();
  });

  it("waits for an inherited calendar, then lands stale release links on the calendar without hijacking release-news", async () => {
    const prior = location.href;
    const state = history.state;
    const positionSection = vi.fn();
    const edition = { ...fixture, id: "archive", upcoming: [] } as unknown as BriefEdition;
    function Inherited({ ready }: { ready: boolean }) {
      const focus = useCalendarFocus(ready ? items : [], edition.id, "latest");
      const calendar = ready ? { items, sourceId: "original", sourceDate: "2026-09-01" } : undefined;
      return <Releases location={new URL(location.href)} edition={edition} focus={focus} groups={focus.cards} calendar={calendar}
        state={ready ? "ready" : "loading"} english={false} positionSection={positionSection} />;
    }
    await render();
    try {
      history.replaceState({ keep: true }, "", "?edition=archive&month=2026-11&q=Steam#release-old");
      await act(async () => root.render(<Inherited ready={false} />));
      expect(positionSection).not.toHaveBeenCalled();
      await act(async () => root.render(<Inherited ready />));
      expect(document.activeElement?.id).toBe("upcoming");
      expect(positionSection).toHaveBeenCalledWith("upcoming");
      expect(location.hash).toBe("#release-old");
      expect(history.state).toEqual({ keep: true });
      expect(document.querySelector(".r-calendar-note[role=status]")?.textContent).toContain("本期未收录");
      expect(document.querySelector(".r-calendar-note a")?.getAttribute("href")).toContain("edition=original&q=Steam&month=2026-11#upcoming");
      history.replaceState(null, "", "#release-news");
      await act(async () => root.render(<Inherited ready />));
      expect(positionSection).toHaveBeenCalledOnce();
      expect(document.querySelector(".r-calendar-note[role=status]")).toBeNull();
    } finally {
      history.replaceState(state, "", prior);
    }
  });

  it.each(["1", "0"])("only replaces a release permalink hidden by collapsing the calendar (record %s)", async (id) => {
    const prior = location.href;
    const state = history.state;
    Object.assign(metadata, valid());
    await render();
    const edition = { ...fixture, id: "latest", upcoming: items } as BriefEdition;
    const manifest = { schemaVersion: 1, updatedAt: "now", latest: "latest", editions: [] } as BriefManifest;
    try {
      Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
      history.replaceState({ keep: 7 }, "", "?edition=latest&month=2026-11#release-" + id);
      const length = history.length;
      await act(async () => root.render(<ReadingApp initialEdition={edition} initialManifest={manifest} />));
      const toggle = document.querySelector<HTMLButtonElement>(".calendar-focus-control button")!;
      expect(document.activeElement?.id).toBe("release-" + id);
      if (id === "0") await act(async () => toggle.click());
      toggle.focus();
      await act(async () => toggle.click());
      expect(document.querySelectorAll(".r-calendar-item")).toHaveLength(1);
      expect(location.hash).toBe(id === "1" ? "#upcoming" : "#release-0");
      expect(location.search).toBe("?edition=latest&month=2026-11");
      expect(history.state).toEqual({ keep: 7 });
      expect(history.length).toBe(length);
      expect(document.activeElement).toBe(toggle);
    } finally {
      Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
      history.replaceState(state, "", prior);
    }
  });

  it.each([2, 14])("preserves a linked card's evidence, DOM identity and focus when a late manifest filters %i cards", async (count) => {
    const prior = location.href;
    const state = history.state;
    const rows = [items[0], { ...items[1], note: "已公布日期" }, ...Array.from({ length: count - 2 }, (_, i) => ({
      ...items[1], id: "other-" + i, title: { ...items[1].title, title_key: "other-" + i },
    }))];
    const edition = { ...fixture, id: "latest", upcoming: rows } as BriefEdition;
    Object.assign(metadata, valid(), { snapshot: calendarSnapshot(rows) });
    const positionSection = vi.fn();
    function Pinned({ latest }: { latest?: string }) {
      const focus = useCalendarFocus(rows, edition.id, latest);
      return <Releases location={new URL(location.href)} edition={edition} focus={focus} groups={focus.cards} state="ready" english={false} positionSection={positionSection} />;
    }
    await render();
    try {
      history.replaceState(null, "", "?edition=latest#release-1");
      await act(async () => root.render(<Pinned />));
      const summary = document.querySelector<HTMLElement>("#release-1 summary")!;
      expect(summary.closest("[hidden]")).toBeNull();
      summary.focus();
      await act(async () => summary.click());
      await act(async () => root.render(<Pinned latest="latest" />));
      expect(document.querySelector(".r-calendar-day")).toBeNull();
      expect(document.querySelectorAll(".r-calendar-item")).toHaveLength(count);
      expect(document.querySelector("#release-1 details[open] summary")).toBe(summary);
      expect(document.activeElement).toBe(summary);
      expect(document.querySelector(".calendar-focus-control button")?.getAttribute("aria-expanded")).toBe("true");
      expect(positionSection).toHaveBeenCalledExactlyOnceWith("release-1");
    } finally {
      history.replaceState(state, "", prior);
    }
  });

  it("counts grouped game dates consistently through focus/all toggles", async () => {
    const pair = [items[0], { ...items[0], id: "platform-two", platforms: ["PS5"] }, items[1]];
    Object.assign(metadata, valid(), { snapshot: calendarSnapshot(pair), selectedIds: ["0", "platform-two"] });
    await render();
    const edition = { ...fixture, id: "latest", upcoming: pair } as BriefEdition;
    const manifest = { schemaVersion: 1, updatedAt: "now", latest: "latest", editions: [] } as BriefManifest;
    await act(async () => root.render(<ReadingApp initialEdition={edition} initialManifest={manifest} />));
    expect(document.querySelectorAll(".r-calendar-item")).toHaveLength(1);
    expect(document.querySelectorAll(".calendar-platform-record")).toHaveLength(2);
    const toggle = document.querySelector<HTMLButtonElement>(".calendar-focus-control button")!;
    const count = document.getElementById(toggle.getAttribute("aria-describedby")!)!;
    expect(count.textContent).toBe("1 个游戏日程");
    expect(toggle.textContent).toBe("查看全部 2 项");
    await act(async () => toggle.click());
    expect(document.querySelectorAll(".r-calendar-item")).toHaveLength(2);
    expect(document.querySelectorAll(".calendar-platform-record")).toHaveLength(3);
    expect(count.textContent).toBe("2 个游戏日程");
    expect(toggle.textContent).toBe("只看重点 1 项");
    await act(async () => toggle.click());
    expect(document.querySelectorAll(".r-calendar-item")).toHaveLength(1);
  });

  it("defaults latest to focus, toggles all, preserves native keyboard access and English labels", async () => {
    Object.assign(metadata, valid()); await render("latest", true);
    expect(document.querySelectorAll("li")).toHaveLength(1);
    const button = document.querySelector("button")!;
    expect(button.textContent).toBe("Show all 2");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.type).toBe("button"); expect(button.tabIndex).toBe(0);
    button.focus(); expect(document.activeElement).toBe(button);
    await act(async () => button.click());
    expect(document.querySelectorAll("li")).toHaveLength(2); expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(button.textContent).toBe("Show 1 featured");
    await act(async () => button.click()); expect(document.querySelectorAll("li")).toHaveLength(1);
  });
  it("never filters archives", async () => {
    Object.assign(metadata, valid()); await render("archive"); expect(document.querySelectorAll("li")).toHaveLength(2); expect(document.querySelector("button")).toBeNull();
  });
  it("never offers a return to an empty selection after metadata is revised in place", async () => {
    Object.assign(metadata, valid()); await render();
    await act(async () => document.querySelector("button")!.click());
    Object.assign(metadata, { selectedIds: [] }); await render("latest", false, [...items]);
    expect(document.querySelectorAll("li")).toHaveLength(2);
    expect(document.querySelector("button, .r-calendar-note")).toBeNull();
  });
  it("falls back on missing, malformed or same-edition stale metadata", async () => {
    for (const bad of [null, {}, { ...valid(), selectedIds: ["unknown"] }, { ...valid(), selectedIds: ["0", "0"] }, { ...valid(), snapshot: "old" }, { ...valid(), status: "unavailable" }]) {
      const result = resolveCalendarFocus(items, "latest", "latest", bad); expect(result.status).toBe("unavailable"); expect(result.selected).toEqual(items);
    }
    Object.assign(metadata, valid(), { snapshot: "old" }); await render();
    expect(document.querySelectorAll("li")).toHaveLength(2); expect(document.body.textContent).toContain("重点筛选暂不可用或已过期");
    expect(resolveCalendarFocus([...items, { ...items[0], id: "new" }], "latest", "latest", valid()).status).toBe("unavailable");
    expect(resolveCalendarFocus(items.map(item => ({ ...item, source: { ...item.source, url: "https://example.com/different-product" } })), "latest", "latest", valid()).status).toBe("unavailable");
    expect(resolveCalendarFocus(items.map(item => ({ ...item, title: { ...item.title, title_en: "Changed" } })), "latest", "latest", valid()).status).toBe("unavailable");
  });
});
