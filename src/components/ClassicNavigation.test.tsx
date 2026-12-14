import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import EnglishApp from "../EnglishApp";
import { edition } from "../data/brief";
import published from "../../public/data/archive/2026/09/2026-09-07-daily.json";
import prior from "../../public/data/archive/2026/09/2026-09-06-daily.json";
import earlier from "../../public/data/archive/2026/09/2026-09-05-daily.json";
import translation from "../../public/data/locales/en/archive/2026/09/2026-09-06-daily.json";
import { classicLanguageHref } from "./ClassicNavigation";
import { EditorialImage, StorySupport } from "./ClassicMedia";

const page = () => document.querySelector<HTMLElement>(".site-shell")!;
const get = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!;
const json = (value: unknown) => new Response(JSON.stringify(value));
const manifest = {
  schemaVersion: 1,
  updatedAt: published.generatedAt,
  latest: published.id,
  editions: [{ ...published, path: "archive/2026/09/" + published.id + ".json" }],
};
let root: Root;
let host: HTMLElement;
let fetcher: ReturnType<typeof vi.fn<typeof fetch>>;
const mount = async (app: ReactNode) => act(async () => root.render(app));
const calls = (suffix: string) => fetcher.mock.calls.filter(([url]) => String(url).endsWith(suffix)).length;
const click = (selector: string) => act(async () => get(selector).click());
const press = (key: string) =>
  act(async () => {
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  history.replaceState(null, "", "/daily-game-brief/?view=classic");
  localStorage.clear();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    }
  );
  fetcher = vi.fn<typeof fetch>(async (input) => {
    const url = String(input);
    if (url.endsWith("manifest.json")) return json(manifest);
    if (url.endsWith("search-index.json")) return json({ schemaVersion: 1, updatedAt: "", entries: [] });
    return json(published);
  });
  vi.stubGlobal("fetch", fetcher);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-accent");
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("classic source and photo credits", () => {
  it("retries the image when revisiting a story after a failed request", async () => {
    const photo = { alt: "Game", kind: "editorial" as const, sourceUrl: "https://example.org/photo", credit: "Studio" };
    const show = (url: string) => mount(<EditorialImage asset={{ ...photo, url }} title="Game" kind="editorial" />);
    await show("first.jpg");
    await act(async () => {
      get("img").dispatchEvent(new Event("error"));
    });
    expect(get("img").getAttribute("src")).toContain("media/fallback/editorial.svg");
    await show("second.jpg");
    expect(get("img").getAttribute("src")).toContain("second.jpg");
    await show("first.jpg");
    expect(get("img").getAttribute("src")).toContain("first.jpg");
    expect(get("figcaption").textContent).toContain(photo.credit);
  });

  it.each([false, true])("uses one exact source link per row and retains image credits (English=%s)", async (english) => {
    const source = { label: "Example News", url: "https://example.org/report", kind: "secondary" as const };
    const image = {
      url: "photo.jpg",
      kind: "editorial" as const,
      credit: "Studio photo",
      alt: "Photo",
      sourceUrl: source.url,
    };
    const entry = { ...edition.entries[0], sources: [source] };
    const render = (sourceUrl: string) =>
      mount(<StorySupport entry={{ ...entry, images: [{ ...image, sourceUrl }] }} index={0} title="Game" english={english} />);
    await render(source.url);
    expect(get(".media-slot--role-feature .media-slot__visual img").getAttribute("alt")).toBe(image.alt);
    expect(host.querySelectorAll("a")).toHaveLength(1);
    expect(get(".source-list a").textContent).toContain(
      english ? "Example News · Image · Studio photo" : "Example News · 图源 · Studio photo"
    );
    expect(get(".source-list a").getAttribute("href")).toBe(source.url);
    const distinct = source.url + "?photo";
    await render(distinct);
    expect(host.querySelectorAll("a")).toHaveLength(2);
    expect(get("figcaption a").getAttribute("href")).toBe(distinct);
    expect(get("figcaption").textContent).toContain(image.credit);
    expect(get(".source-list a").textContent).not.toContain(image.credit);
  });
});

describe("classic reader shell", () => {
  it("leaves a reader-only accent untouched until the user chooses another one", async () => {
    localStorage.setItem("brief-accent", "xbox");
    await mount(<App initialEdition={edition} />);
    expect(page().dataset.accent).toBe("orange");
    for (const selector of [".locale-toggle", ".accent-toggle"]) {
      const toggle = get(selector);
      expect(toggle.getAttribute("aria-label")).toContain(toggle.querySelector("span")!.textContent);
    }
    expect(localStorage.getItem("brief-accent")).toBe("xbox");
    expect(localStorage.getItem("brief-theme")).toBeNull();
    await click(".accent-toggle");
    get("[role=radio][aria-checked=true]").focus();
    await press("ArrowLeft");
    expect(localStorage.getItem("brief-accent")).toBe("rose");
    expect(document.activeElement).toBe(get(".accent-option--rose"));
    expect(document.querySelectorAll('[role=radio][tabindex="0"]')).toHaveLength(1);
    await press("ArrowDown");
    expect(document.activeElement).toBe(get(".accent-option--orange"));
    await press("Escape");
    expect(get("#accent-options").hidden).toBe(true);
    expect(document.activeElement).toBe(get(".accent-toggle"));
    await click("button.theme-toggle");
    expect(page().dataset.theme).toBe("dark");
    expect(localStorage.getItem("brief-theme")).toBe("dark");
  });

  it("offers only translated neighbours and persists the selected English accent", async () => {
    history.replaceState(null, "", "?view=classic&lang=en");
    const { hash } = await vi.importActual<{ hash(algorithm: string, data: Uint8Array, output: "buffer"): Uint8Array }>(
      "node:crypto"
    );
    vi.stubGlobal("crypto", { subtle: { digest: async (algorithm: string, data: Uint8Array) => hash(algorithm, data, "buffer") } });
    fetcher.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("manifest.json")) {
        const editions = [earlier, published, prior].map((item) => ({ ...item, path: "archive/2026/09/" + item.id + ".json" }));
        return json({ ...manifest, editions });
      }
      if (url.endsWith("locales/en/index.json"))
        return json({
          schemaVersion: 1,
          locale: "en",
          latestCanonicalEditionId: published.id,
          latestAvailableEditionId: prior.id,
          editions: [
            { editionId: published.id, status: "unavailable" },
            { editionId: prior.id, status: "available", archiveTitle: translation.archiveTitle },
            { editionId: earlier.id, status: "available", archiveTitle: "Earlier issue" },
          ],
        });
      if (url.endsWith("locales/en/archive/2026/09/" + prior.id + ".json")) return json(translation);
      if (url.endsWith("archive/2026/09/" + prior.id + ".json")) return json(prior);
      throw new Error(url);
    });
    await mount(<EnglishApp />);
    const pager = get('nav[aria-label="Edition navigation"]');
    expect(pager.querySelectorAll("a")).toHaveLength(1);
    const destination = new URL(pager.querySelector("a")!.href);
    expect(destination.searchParams.get("edition")).toBe(earlier.id);
    expect(destination.searchParams.get("lang")).toBe("en");
    expect(pager.textContent).toContain("Latest available edition");
    expect(get(".locale-toggle").getAttribute("href")).toContain(prior.id);
    await click(".accent-toggle");
    await click(".accent-option--jade");
    expect(get(".accent-toggle").getAttribute("aria-label")).toContain("Jade");
    expect(localStorage.getItem("brief-accent")).toBe("jade");
    expect(document.activeElement).toBe(get(".accent-toggle"));
  });

  it("reveals each classic section rule once and skips observers when motion is reduced", async () => {
    type Notify = (entries: Pick<IntersectionObserverEntry, "target" | "isIntersecting">[]) => void;
    const handlers: Notify[] = [];
    const unobserve = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(fn: Notify) {
          handlers.push(fn);
        }
        observe() {}
        unobserve = unobserve;
        disconnect = disconnect;
      }
    );
    await mount(<App initialEdition={edition} initialSearchIndex={{ schemaVersion: 1, updatedAt: "", entries: [] }} />);
    const header = get(".section-header");
    expect(handlers).toHaveLength(1);
    const report = (isIntersecting: boolean) => handlers[0]([{ target: header, isIntersecting }]);
    report(false);
    expect(header.hasAttribute("data-seen")).toBe(false);
    report(true);
    expect(header.hasAttribute("data-seen")).toBe(true);
    expect(unobserve).toHaveBeenCalledWith(header);
    await mount(null);
    expect(disconnect).toHaveBeenCalledOnce();
    expect(header.hasAttribute("data-seen")).toBe(false);
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduced-motion") }));
    await mount(<App initialEdition={edition} initialSearchIndex={{ schemaVersion: 1, updatedAt: "", entries: [] }} />);
    expect(handlers).toHaveLength(1);
    expect(get(".section-header").hasAttribute("data-seen")).toBe(false);
  });

  it("never stacks popovers and dismisses the navigation on focus departure", async () => {
    await mount(<App initialEdition={edition} />);
    await click(".menu-button");
    expect(get("#primary-navigation").classList.contains("is-open")).toBe(true);
    await click(".accent-toggle");
    expect(get(".menu-button").getAttribute("aria-expanded")).toBe("false");
    expect(get("#accent-options").hidden).toBe(false);
    await act(async () => get(".locale-toggle").focus());
    expect(get("#accent-options").hidden).toBe(true);
    await click(".menu-button");
    await press("Escape");
    expect(document.activeElement).toBe(get(".menu-button"));
    expect(get("#primary-navigation").classList.contains("is-open")).toBe(false);
  });

  it("keeps keyboard focus visible when the navigation collapses or expands", async () => {
    const disconnect = vi.fn();
    let resize!: () => void;
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(private callback: () => void) {}
        observe(element: Element) {
          if (element.matches(".menu-button")) resize = this.callback;
        }
        disconnect = disconnect;
      }
    );
    await mount(<App initialEdition={edition} />);
    const toggle = get(".menu-button");
    const links = get("#primary-navigation");
    const first = get("#primary-navigation a");
    let compact = false;
    Object.defineProperty(get(".topbar"), "offsetHeight", { get: () => (compact ? 98 : 65) });
    Object.defineProperty(toggle, "offsetWidth", { get: () => (compact ? 44 : 0) });
    Object.defineProperty(links, "offsetWidth", { get: () => (compact && !links.classList.contains("is-open") ? 0 : 300) });
    const layout = (narrow: boolean) =>
      act(async () => {
        compact = narrow;
        resize();
      });

    first.focus();
    await layout(true);
    expect(page().style.getPropertyValue("--classic-header-height")).toBe("98px");
    expect(document.activeElement).toBe(toggle);
    await click(".menu-button");
    await layout(false);
    expect(page().style.getPropertyValue("--classic-header-height")).toBe("65px");
    expect(document.activeElement).toBe(first);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await layout(true);
    expect(links.classList.contains("is-open")).toBe(false);
    await click(".accent-toggle");
    get(".accent-option--orange").focus();
    await layout(false);
    expect(document.activeElement).toBe(get(".accent-option--orange"));
    expect(get("#accent-options").hidden).toBe(false);
    await mount(null);
    expect(disconnect).toHaveBeenCalled();
  });

  it("loads a pinned article without waiting for a catalogue or fetching a search index", async () => {
    history.replaceState(null, "", "?view=classic&edition=" + published.id);
    const load = fetcher.getMockImplementation()!;
    fetcher.mockImplementation((input, init) =>
      String(input).endsWith("manifest.json") ? new Promise<Response>(() => {}) : load(input, init)
    );
    await mount(<App />);
    expect(get("h1").textContent).toBe(published.archiveTitle);
    expect(calls("latest.json")).toBe(0);
    expect(calls(published.id + ".json")).toBe(1);
    expect(calls("search-index.json")).toBe(0);
    const field = get("input[type=search]");
    await act(async () => field.focus());
    expect(calls("search-index.json")).toBe(0);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "steam");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(calls("search-index.json")).toBe(1);
  });

  it("waits for committed text before starting classic search", async () => {
    await mount(<App />);
    const field = document.querySelector<HTMLInputElement>("input[type=search]")!;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    await act(async () => {
      set.call(field, "you");
      field.dispatchEvent(new InputEvent("input", { bubbles: true, isComposing: true }));
    });
    expect(calls("search-index.json")).toBe(0);
    await act(async () => {
      set.call(field, "游戏");
      field.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "游戏" }));
    });
    expect(calls("search-index.json")).toBe(1);
    expect(field.value).toBe("游戏");
  });

  it("labels the offline example at home, with no false empty catalogue", async () => {
    fetcher.mockRejectedValue(new Error("offline"));
    await mount(<App />);
    expect(get(".classic-notice").textContent).toContain(edition.date);
    expect(get("#archive .archive-retry").textContent).toBe("重试归档目录");
    expect(document.querySelector("#archive .empty-line")).toBeNull();
    expect(document.querySelector("#source-report")).toBeTruthy();
  });

  it.each([false, true])("keeps a failed historical request on its own recovery page (English=%s)", async (english) => {
    history.replaceState(null, "", "?view=classic&edition=" + published.id + (english ? "&lang=en" : ""));
    fetcher.mockRejectedValue(new Error("internal diagnostics"));
    await mount(english ? <EnglishApp /> : <App />);
    expect(get("[role=alert] button").textContent).toBe(english ? "Try again" : "重试");
    expect(document.body.textContent).not.toContain("internal diagnostics");
    expect(document.querySelector(".classic-notice")).toBeNull();
    expect(document.querySelector("article")).toBeNull();
    expect(calls("latest.json")).toBe(0);
  });

  it("lets the search recover independently and reach matches after the first hundred", async () => {
    history.replaceState(null, "", "?view=classic&q=PC#archive");
    const load = fetcher.getMockImplementation()!;
    let fail = true;
    fetcher.mockImplementation(async (input, init) => {
      if (!String(input).endsWith("search-index.json")) return load(input, init);
      if (fail) return new Response("", { status: 503 });
      return json({
        schemaVersion: 1,
        updatedAt: "",
        entries: Array.from({ length: 101 }, (_, i) => ({
          editionId: published.id,
          date: published.date,
          issueNumber: published.issueNumber,
          period: "daily",
          entryId: "item/" + i,
          titleEn: "Game",
          headline: "News " + i,
          summary: "PC",
          platforms: ["PC"],
          region: "Global",
          factStatus: "official",
        })),
      });
    });
    await mount(<App />);
    const lead = get("h1");
    fail = false;
    await click(".archive-status .archive-retry");
    expect(document.querySelectorAll("#archive-search-results > a")).toHaveLength(100);
    await click(".archive-search .archive-toggle");
    expect(document.querySelectorAll("#archive-search-results > a")).toHaveLength(101);
    expect(document.activeElement?.getAttribute("href")).toContain("view=classic&edition=" + published.id + "#item%2F100");
    expect(calls("search-index.json")).toBe(2);
    expect(calls("latest.json")).toBe(1);
    expect(get("h1")).toBe(lead);
  });

  it("drops malformed issue IDs and their story, retaining a valid query", () => {
    const href = classicLanguageHref("https://example.org/?view=classic&edition=no&q=PS5#unrelated", true);
    expect(href).toBe(import.meta.env.BASE_URL + "?view=classic&q=PS5&lang=en");
  });
});
