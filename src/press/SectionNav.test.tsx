import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReadingFrame } from "../components/ReadingFrame";
import { SectionNav } from "./SectionNav";

let root: Root;
const get = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const theme = () => document.documentElement.dataset.theme;
const change = async (event: Event) =>
  act(async () => {
    window.dispatchEvent(event);
  });

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  history.replaceState(null, "", "/daily-game-brief/");
  document.body.innerHTML = "<div></div>";
  root = createRoot(get("div"));
  localStorage.clear();
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  delete document.documentElement.dataset.theme;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

async function mount() {
  const position = vi.fn();
  const nav = (
    <SectionNav
      english={false}
      catchupOpen={false}
      search=""
      editionId="2026-12-14-daily"
      archiveOffset={{ current: null }}
      onExit={vi.fn()}
      positionSection={position}
    />
  );
  await act(async () =>
    root.render(
      <StrictMode>
        <ReadingFrame navigation={nav} skipLabel="正文" skipHref="#content">
          <main id="content">
            <section id="upcoming" tabIndex={-1} />
            <section id="outlook" tabIndex={-1} />
            <section id="archive" tabIndex={-1}>
              <input />
            </section>
          </main>
        </ReadingFrame>
      </StrictMode>
    )
  );
  return position;
}

describe("reader navigation", () => {
  it("waits for native anchor history before alignment and realigns repeated taps", async () => {
    const position = await mount();
    // Emulate Firefox committing the URL after the React click. Hold jsdom's
    // default action at document level after React has seen the event.
    const press = async () => {
      document.addEventListener("click", (event) => event.preventDefault(), { once: true });
      await act(async () => get('nav a[href="#outlook"]').click());
    };
    await press();
    expect(position).not.toHaveBeenCalled();
    history.replaceState(null, "", "#outlook");
    await change(new HashChangeEvent("hashchange"));
    expect(position).toHaveBeenCalledExactlyOnceWith("outlook");
    await change(new HashChangeEvent("hashchange"));
    expect(position).toHaveBeenCalledOnce();
    await press();
    expect(position).toHaveBeenCalledTimes(2);
  });

  it("restores the weekly section on Back without taking focus from search, citations or an open dialog", async () => {
    await mount();
    history.replaceState(null, "", "#outlook-2026-12-06");
    get("#archive").focus();
    await change(new PopStateEvent("popstate", { state: { outlookCitation: true } }));
    expect(document.activeElement).toBe(get("#archive"));
    await change(new PopStateEvent("popstate"));
    expect(document.activeElement).toBe(get("#outlook"));
    get("#archive input").focus();
    await change(new PopStateEvent("popstate"));
    expect(document.activeElement).toBe(get("#archive input"));
    get("#archive input").blur();
    const dialog = document.createElement("dialog");
    dialog.open = true;
    document.body.append(dialog);
    await change(new PopStateEvent("popstate"));
    expect(document.activeElement).toBe(document.body);
  });

  it("reflects the chosen heading when a short archive leaves two anchors at the same scroll position", async () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => frames.push(fn));
    vi.stubGlobal("innerHeight", 1200);
    vi.stubGlobal("scrollY", 1600);
    vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(2800);
    await mount();
    for (const [id, y] of [["#upcoming", -200], ["#outlook", 220], ["#archive", 720]] as const) {
      vi.spyOn(get(id), "getBoundingClientRect").mockReturnValue(new DOMRect(0, y, 900, 400));
    }
    for (const [hash, tab] of [["#archive", "往期"], ["#outlook", "风向"], ["#outlook-2026-12-06", "风向"], ["#archive", "往期"]]) {
      history.replaceState(null, "", hash);
      await change(new HashChangeEvent("hashchange"));
      await act(async () => frames.shift()!(1));
      expect(get("nav [aria-current]").textContent).toBe(tab);
    }
  });

  it("writes progress only on the indicator and coalesces scroll events", async () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => frames.push(fn));
    await mount();
    await change(new Event("scroll"));
    await change(new Event("scroll"));
    expect(frames.length).toBe(1);
    await act(async () => frames[0](20));
    expect(get(".r-reading-progress").style.getPropertyValue("--r-progress")).toBe("0");
    expect(get(".reading-app").style.getPropertyValue("--r-progress")).toBe("");
  });
});

describe("reader preferences", () => {
  it("follows the system, explicit overrides and cross-tab changes without writing inferred defaults", async () => {
    const media = Object.assign(new EventTarget(), { matches: true });
    vi.stubGlobal("matchMedia", () => media);
    const system = async (matches: boolean) =>
      act(async () => {
        media.matches = matches;
        media.dispatchEvent(new Event("change"));
      });
    await mount();
    expect(theme()).toBe("dark");
    expect(localStorage.length).toBe(0);
    await system(false);
    expect(theme()).toBe("light");
    await act(async () => get(".r-theme").click());
    expect(localStorage.getItem("brief-theme")).toBe("dark");
    await system(true);
    await system(false);
    expect(theme()).toBe("dark");
    localStorage.setItem("brief-theme", "light");
    localStorage.setItem("brief-accent", "jade");
    await change(new StorageEvent("storage", { key: "brief-theme" }));
    await change(new StorageEvent("storage", { key: "brief-accent" }));
    expect(theme()).toBe("light");
    expect(get(".reading-app").dataset.accent).toBe("jade");
    localStorage.clear();
    await change(new StorageEvent("storage"));
    await system(true);
    expect(theme()).toBe("dark");
    expect(get(".reading-app").dataset.accent).toBe("orange");
  });

  it("retains a manual choice for the current tab if storage is unavailable", async () => {
    const media = Object.assign(new EventTarget(), { matches: false });
    vi.stubGlobal("matchMedia", () => media);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    await mount();
    await act(async () => get(".r-theme").click());
    await act(async () => {
      media.dispatchEvent(new Event("change"));
    });
    expect(theme()).toBe("dark");
    expect(localStorage.length).toBe(0);
  });
});
