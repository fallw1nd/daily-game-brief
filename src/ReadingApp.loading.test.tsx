import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ReadingApp from "./ReadingApp";
import { JSON_REQUEST_TIMEOUT_MS } from "./data/fetchJson";
import published from "../public/data/archive/2026/09/2026-09-07-daily.json";
import previous from "../public/data/archive/2026/09/2026-09-06-daily.json";
import previousEnglish from "../public/data/locales/en/archive/2026/09/2026-09-06-daily.json";
import type { BriefEdition, BriefManifest } from "./types";

const edition = published as BriefEdition;
const oldEdition = previous as BriefEdition;
const manifest: BriefManifest = {
  schemaVersion: 1, updatedAt: edition.generatedAt, latest: edition.id,
  editions: [{ ...edition, path: `archive/2026/09/${edition.id}.json` }],
};
const json = (value: unknown) => new Response(JSON.stringify(value));
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
};
let root: Root;
let container: HTMLDivElement;
let fetcher: ReturnType<typeof vi.fn<typeof fetch>>;
const mount = async (english = false) => {
  await act(async () => root.render(<ReadingApp english={english} />));
};
const navigate = async (id: string) => {
  await act(async () => {
    window.history.pushState(null, "", `/daily-game-brief/?view=reading&edition=${encodeURIComponent(id)}`);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
};
const callsTo = (suffix: string) => fetcher.mock.calls.filter(([url]) => String(url).endsWith(suffix));
const enterQuery = async (value: string, composing = false) => {
  const input = container.querySelector<HTMLInputElement>("#archive input")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new InputEvent("input", { bubbles: true, isComposing: composing }));
  });
  return input;
};
const button = (text: string) => [...container.querySelectorAll<HTMLButtonElement>("button")].find(node => node.textContent === text)!;

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.spyOn(window, "requestAnimationFrame").mockReturnValue(0);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  window.history.replaceState(null, "", "/daily-game-brief/?view=reading");
  localStorage.clear();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  fetcher = vi.fn<typeof fetch>().mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith("manifest.json")) return json(manifest);
    if (url.endsWith("search-index.json")) return json({ schemaVersion: 1, updatedAt: "", entries: [] });
    if (url.endsWith("locales/en/index.json")) return json({ schemaVersion: 1, locale: "en", editions: [] });
    return json(edition);
  });
  vi.stubGlobal("fetch", fetcher);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  // jsdom queues zero-delay disclosure toggle events; flush those, not request deadlines.
  await act(async () => vi.advanceTimersByTimeAsync(0));
  const remaining = vi.getTimerCount();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  expect(remaining).toBe(0);
});

describe("ReadingApp request recovery", () => {
  it("keeps injected editions isolated without leaving missing navigation or calendar loading forever", async () => {
    await act(async () => root.render(<ReadingApp initialEdition={edition} initialSearchIndex={{ schemaVersion: 1, updatedAt: "", entries: [] }} />));
    expect(fetcher).not.toHaveBeenCalled();
    expect(container.querySelector("h1")?.textContent).toBe(edition.archiveTitle);
    expect(container.textContent).toContain("归档目录暂时无法读取");
    expect(container.textContent).not.toContain("正在读取");
    expect(button("重试归档目录")).toBeUndefined();
  });

  it("pins home stories without rerequesting their archive on open, back or forward", async () => {
    await mount();
    const link = container.querySelector<HTMLAnchorElement>(".r-lead a[aria-haspopup='dialog']")!;
    const original = location.href;
    await act(async () => link.click());
    const pinned = location.href;
    const state = history.state;
    expect(new URL(pinned).searchParams.get("edition")).toBe(edition.id);
    expect(new URL(link.href).searchParams.get("edition")).toBe(edition.id);
    expect(location.hash).toBe(link.hash);
    expect(container.querySelector("dialog[open]")).toBeTruthy();
    const restore = async (url: string, state: unknown) => {
      await act(async () => {
        history.replaceState(state, "", url);
        window.dispatchEvent(new PopStateEvent("popstate", { state }));
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      });
    };
    await restore(original, null);
    expect(container.querySelector("dialog")).toBeNull();
    expect(link.isConnected).toBe(true);
    await restore(pinned, state);
    expect(container.querySelector("dialog[open]")).toBeTruthy();
    expect(callsTo("latest.json")).toHaveLength(1);
    expect(callsTo(edition.id + ".json")).toHaveLength(0);
    // The same pinned URL without local reader state must use its immutable archive.
    await restore(pinned, null);
    expect(callsTo(edition.id + ".json")).toHaveLength(1);
  });

  it("does not carry an invalid edition through the English topic recovery path", async () => {
    history.replaceState(null, "", "/daily-game-brief/?lang=en&edition=bad&catchup=1&cuDays=all#catchup");
    await mount(true);
    const url = new URL(container.querySelector<HTMLAnchorElement>(".r-recovery-actions a")!.href);
    expect(url.searchParams.get("edition")).toBeNull();
    expect(url.searchParams.get("lang")).toBeNull();
    expect(url.searchParams.get("cuDays")).toBe("all");
    expect(url.hash).toBe("#catchup");
    expect(callsTo("latest.json")).toHaveLength(0);
  });

  it("refocuses an already addressed search without adding duplicate history entries", async () => {
    history.replaceState(null, "", "/daily-game-brief/#archive");
    await mount();
    const search = container.querySelector<HTMLInputElement>("#archive input")!;
    const trigger = container.querySelector<HTMLButtonElement>(".r-find")!;
    const archive = container.querySelector<HTMLElement>("#archive")!;
    archive.scrollIntoView = vi.fn();
    const before = history.length;
    for (let i = 0; i < 2; i++) {
      trigger.focus();
      await act(async () => trigger.click());
      expect(document.activeElement).toBe(search);
    }
    expect(archive.scrollIntoView).toHaveBeenCalledTimes(2);
    expect(history.length).toBe(before);
    expect(callsTo("search-index.json")).toHaveLength(0);
    await enterQuery("Steam");
    expect(callsTo("search-index.json")).toHaveLength(1);
  });

  it("uses just the catalogue for dates or issue numbers typed in an empty field", async () => {
    await mount();
    for (const value of ["2026.09.07", "#018", "第 18 期", "No. 18", "２０２６年９月７日"]) {
      for (let i = 1; i <= value.length; i++) {
        await enterQuery(value.slice(0, i));
        await act(async () => vi.advanceTimersByTimeAsync(80));
      }
      await act(async () => vi.advanceTimersByTimeAsync(500));
      expect(callsTo("search-index.json"), value).toHaveLength(0);
      expect(new URL(location.href).searchParams.get("q")).toBe(value);
      await enterQuery("");
    }
  });

  it.each(["enter", "pause"])("looks up a numeric game title on %s", async action => {
    await mount();
    const field = await enterQuery("007");
    expect(callsTo("search-index.json")).toHaveLength(0);
    if (action === "enter") {
      await act(async () => {
        field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      });
    } else {
      await act(async () => vi.advanceTimersByTimeAsync(450));
    }
    expect(callsTo("search-index.json")).toHaveLength(1);
    await enterQuery("007 First Light");
    await act(async () => vi.advanceTimersByTimeAsync(500));
    expect(callsTo("search-index.json")).toHaveLength(1);
  });

  it.each(["", "2026-09-07"])("cancels a pending numeric search when the next lookup is '%s'", async value => {
    const requests: AbortSignal[] = [];
    const load = fetcher.getMockImplementation()!;
    fetcher.mockImplementation((input, init) => {
      if (!String(input).endsWith("search-index.json")) return load(input, init);
      requests.push(init!.signal!);
      return new Promise<Response>(() => {});
    });
    await mount();
    await enterQuery("2026");
    await act(async () => vi.advanceTimersByTimeAsync(450));
    expect(requests).toHaveLength(1);
    expect(requests[0].aborted).toBe(false);
    await enterQuery(value);
    expect(requests[0].aborted).toBe(true);
    await enterQuery("2");
    expect(requests).toHaveLength(1);
    await enterQuery("2026-09-07");
    await act(async () => vi.advanceTimersByTimeAsync(500));
    expect(requests).toHaveLength(1);
    await enterQuery("Steam");
    expect(requests).toHaveLength(2);
    await enterQuery("");
    expect(requests[1].aborted).toBe(true);
  });

  it("waits for the IME before choosing catalogue or text search", async () => {
    await mount();
    const field = await enterQuery("di", true);
    await act(async () => vi.advanceTimersByTimeAsync(500));
    expect(callsTo("search-index.json")).toHaveLength(0);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "第 18 期");
      field.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "第 18 期" }));
    });
    expect(new URL(location.href).searchParams.get("q")).toBe("第 18 期");
    expect(callsTo("search-index.json")).toHaveLength(0);
    await enterQuery("生化危机");
    expect(callsTo("search-index.json")).toHaveLength(1);
  });

  it("transfers focus only between navigated sections, never away from a search input", async () => {
    await mount();
    const restore = async (id: string) => {
      await act(async () => {
        history.replaceState(null, "", "#" + id);
        window.dispatchEvent(new PopStateEvent("popstate"));
      });
    };
    container.querySelector<HTMLElement>("#archive")!.focus();
    await restore("outlook");
    expect(document.activeElement?.id).toBe("outlook");
    const search = container.querySelector<HTMLInputElement>("#archive input")!;
    await act(async () => search.focus());
    await restore("upcoming");
    expect(document.activeElement).toBe(search);
  });

  it("renders latest content despite manifest failure and retries only navigation", async () => {
    const otherwise = fetcher.getMockImplementation()!;
    let fail = true;
    fetcher.mockImplementation(async (input, init) => String(input).endsWith("manifest.json") && fail
      ? new Response("Unavailable", { status: 503 }) : otherwise(input, init));
    await mount();
    const lead = container.querySelector(".r-lead");
    expect(lead?.textContent).toContain(edition.archiveTitle);
    expect(container.textContent).toContain("归档目录暂时无法读取");
    expect(container.textContent).not.toContain("正在读取发售日历");
    expect(container.querySelector(".r-pager")).toBeNull();
    fail = false;
    await act(async () => button("重试归档目录").click());
    expect(container.querySelector(".r-lead")).toBe(lead);
    expect(container.querySelector(".r-archive-list a")).not.toBeNull();
    expect(callsTo("latest.json")).toHaveLength(1);
    expect(callsTo("manifest.json")).toHaveLength(2);
  });

  it("does not claim both pager boundaries when the manifest lags behind latest", async () => {
    const otherwise = fetcher.getMockImplementation()!;
    let stale = true;
    fetcher.mockImplementation(async (input, init) =>
      String(input).endsWith("manifest.json") && stale ? json({
        ...manifest, latest: oldEdition.id, editions: [{...oldEdition, path: `archive/2026/09/${oldEdition.id}.json`}],
      }) : otherwise(input, init));
    await mount();
    const lead = container.querySelector(".r-lead");
    expect(lead?.textContent).toContain(edition.archiveTitle);
    expect(container.querySelector(".r-pager")).toBeNull();
    expect(container.textContent).not.toContain("已是最早一期");
    stale = false;
    await act(async () => button("重试归档目录").click());
    expect(container.querySelector(".r-lead")).toBe(lead);
    expect(container.querySelector(".r-pager")).not.toBeNull();
    expect(callsTo("latest.json")).toHaveLength(1);
  });

  it("opens a historical deep link while optional navigation hangs, without requesting latest", async () => {
    window.history.replaceState(null, "", `/daily-game-brief/?edition=${edition.id}`);
    const otherwise = fetcher.getMockImplementation()!;
    fetcher.mockImplementation(async (input, init) => String(input).endsWith("manifest.json")
      ? new Promise<Response>(() => {}) : otherwise(input, init));
    await mount();
    expect(container.querySelector("h1")?.textContent).toBe(edition.archiveTitle);
    expect(callsTo("latest.json")).toHaveLength(0);
    expect(callsTo(`archive/2026/09/${edition.id}.json`)).toHaveLength(1);
    await act(async () => vi.advanceTimersByTimeAsync(JSON_REQUEST_TIMEOUT_MS));
    expect(container.querySelector("h1")?.textContent).toBe(edition.archiveTitle);
    expect(button("重试归档目录")).toBeDefined();
  });

  it.each([100, 500])("preserves a visible archive after late navigation loads, without moving readers still above it (top %i)", async top => {
    window.history.replaceState(null, "", "/daily-game-brief/#archive");
    const navigation = deferred<Response>();
    const otherwise = fetcher.getMockImplementation()!;
    fetcher.mockImplementation(async (input, init) => String(input).endsWith("manifest.json") ? navigation.promise : otherwise(input, init));
    let offset = top;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return new DOMRect(0, this.id === "archive" ? offset : 0, 390, 844);
    });
    const scroll = vi.spyOn(window, "scrollBy").mockImplementation(() => { offset = top; });
    await mount();
    offset += 217;
    await act(async () => navigation.resolve(json(manifest)));
    expect(container.querySelector(".r-pager")).not.toBeNull();
    if (top === 100) expect(scroll).toHaveBeenCalledWith({ top: 217, behavior: "instant" });
    else expect(scroll).not.toHaveBeenCalled();
  });

  it("keeps recent archive recovery available after latest fails, then retries latest successfully", async () => {
    const otherwise = fetcher.getMockImplementation()!;
    let fail = true;
    fetcher.mockImplementation(async (input, init) => String(input).endsWith("latest.json") && fail
      ? new Response("Unavailable", { status: 503 }) : otherwise(input, init));
    await mount();
    expect(container.querySelector("h1")?.textContent).toBe("暂时无法打开这份简报");
    expect(container.querySelector<HTMLAnchorElement>(".r-loading a")?.href).toContain(`edition=${edition.id}`);
    fail = false;
    await act(async () => button("重试").click());
    expect(container.querySelector("h1")?.textContent).toBe(edition.archiveTitle);
    expect(callsTo("latest.json")).toHaveLength(2);
    expect(callsTo("manifest.json")).toHaveLength(1);
  });

  it.each(["headers", "body"])("recovers from a never-settling latest %s with a finite failure and working retry", async (stage) => {
    const otherwise = fetcher.getMockImplementation()!;
    let stalled = true;
    fetcher.mockImplementation(async (input, init) => {
      if (!String(input).endsWith("latest.json") || !stalled) return otherwise(input, init);
      return stage === "headers" ? new Promise<Response>(() => {}) : { ok: true, json: () => new Promise(() => {}) } as Response;
    });
    await mount();
    expect(container.querySelector(".r-loading-page h1")?.textContent).toBe("正在读取简报");
    expect(container.querySelector(".r-header, .r-footer")).toBeNull();
    await act(async () => vi.advanceTimersByTimeAsync(10_000));
    expect(container.textContent).toContain("连接较慢");
    await act(async () => vi.advanceTimersByTimeAsync(JSON_REQUEST_TIMEOUT_MS - 10_000));
    expect(container.querySelector("h1")?.textContent).toBe("暂时无法打开这份简报");
    expect(callsTo("latest.json")[0][1]?.signal?.aborted).toBe(true);
    expect(container.querySelector(".r-header")).toBeTruthy();
    stalled = false;
    await act(async () => button("重试").click());
    expect(container.querySelector("h1")?.textContent).toBe(edition.archiveTitle);
  });

  it("cancels the previous body read and ignores its late result after history navigation", async () => {
    window.history.replaceState(null, "", `/daily-game-brief/?edition=${oldEdition.id}`);
    const oldBody = deferred<BriefEdition>();
    const otherwise = fetcher.getMockImplementation()!;
    fetcher.mockImplementation(async (input, init) => String(input).endsWith(`${oldEdition.id}.json`)
      ? { ok: true, json: () => oldBody.promise } as Response : otherwise(input, init));
    await mount();
    await navigate(edition.id);
    expect(callsTo(`${oldEdition.id}.json`)[0][1]?.signal?.aborted).toBe(true);
    expect(container.querySelector("h1")?.textContent).toBe(edition.archiveTitle);
    await act(async () => oldBody.resolve(oldEdition));
    expect(container.querySelector("h1")?.textContent).toBe(edition.archiveTitle);
  });

  it("hides already rendered content immediately while another edition is loading", async () => {
    await mount();
    const nextBody = deferred<BriefEdition>();
    const otherwise = fetcher.getMockImplementation()!;
    fetcher.mockImplementation(async (input, init) => String(input).endsWith(`${oldEdition.id}.json`)
      ? { ok: true, json: () => nextBody.promise } as Response : otherwise(input, init));
    await navigate(oldEdition.id);
    expect(container.querySelector(".r-lead")).toBeNull();
    expect(container.querySelector("h1")?.textContent).toBe("正在读取简报");
    await act(async () => nextBody.resolve(oldEdition));
    expect(container.querySelector("h1")?.textContent).toBe(oldEdition.archiveTitle);
  });

  it("does not retain Chinese content when switching to unavailable English", async () => {
    await mount();
    expect(container.querySelector("h1")?.textContent).toBe(edition.archiveTitle);
    await mount(true);
    expect(container.querySelector(".r-lead")).toBeNull();
    expect(container.querySelector("h1")?.textContent).toBe("This edition is unavailable");
    expect(container.textContent).toContain("Read in Chinese");
    expect(container.querySelector(".r-english-alternative")).toBeNull();
    expect(container.querySelector(".r-header nav")).toBeNull();
    expect(container.querySelector(".r-skip")?.getAttribute("href")).toBe("#top");
    expect(container.querySelector("#top")).not.toBeNull();
  });

  it.each(["?lang=en", "?view=reading&lang=en"])("opens the latest available English edition from %s when the canonical latest is untranslated", async search => {
    window.history.replaceState(null, "", search);
    // jsdom lacks SubtleCrypto. Compute the real SHA-256 for this archived translation.
    const { hash } = await vi.importActual<{ hash(algorithm: string, data: Uint8Array, output: "buffer"): Uint8Array }>("node:crypto");
    vi.stubGlobal("crypto", { subtle: { digest: async (algorithm: string, data: Uint8Array) => hash(algorithm, data, "buffer") } });
    const otherwise = fetcher.getMockImplementation()!;
    fetcher.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("manifest.json")) return json({
        ...manifest, editions: [{ ...oldEdition, path: `archive/2026/09/${oldEdition.id}.json` }, ...manifest.editions],
      });
      if (url.endsWith("locales/en/index.json")) return json({
        schemaVersion: 1, locale: "en", latestCanonicalEditionId: edition.id, latestAvailableEditionId: oldEdition.id,
        editions: [
          { editionId: oldEdition.id, status: "available", archiveTitle: previousEnglish.archiveTitle },
          { editionId: edition.id, status: "unavailable" },
        ],
      });
      if (url.endsWith(`locales/en/archive/2026/09/${oldEdition.id}.json`)) return json(previousEnglish);
      if (url.endsWith(`archive/2026/09/${oldEdition.id}.json`)) return json(oldEdition);
      return otherwise(input, init);
    });
    await mount(true);
    expect(container.querySelector(".r-lead h1")?.textContent).toBe(previousEnglish.archiveTitle);
    expect(container.querySelector(".r-recovery")).toBeNull();
    expect(container.querySelector(".r-brand")?.getAttribute("href")).toBe("/daily-game-brief/?view=reading&lang=en");
    const chinese = new URL(container.querySelector<HTMLAnchorElement>(".r-controls a")!.href);
    expect(chinese.searchParams.get("edition")).toBe(oldEdition.id);
    expect(chinese.searchParams.has("lang")).toBe(false);
    const latest = container.querySelector('.r-pager a[hreflang="zh-CN"]');
    expect(latest?.textContent).toContain("Latest in Chinese");
    expect(latest?.querySelector("time")?.dateTime).toBe(edition.date);
    expect(callsTo("locales/en/index.json")).toHaveLength(1);
    expect(callsTo("latest.json")).toHaveLength(0);
    expect(callsTo(`${edition.id}.json`)).toHaveLength(0);
  });

  it.each([false, true])("recovers through the homepage when the most recent archive file failed (English=%s)", async english => {
    const search = english ? "lang=en" : "edition=" + edition.id;
    history.replaceState(null, "", "?" + search + "&q=Steam&month=2026-09#archive");
    const otherwise = fetcher.getMockImplementation()!;
    fetcher.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("locales/en/index.json")) return json({
        schemaVersion: 1, locale: "en", latestAvailableEditionId: edition.id,
        editions: [{ editionId: edition.id, status: "available", archiveTitle: "Latest" }],
      });
      if (url.endsWith(edition.id + ".json")) return new Response(null, { status: 503 });
      return otherwise(input, init);
    });
    await mount(english);
    const link = new URL(container.querySelector<HTMLAnchorElement>(".r-recovery-actions a")!.href);
    expect(link.searchParams.has("edition")).toBe(false);
    expect(link.searchParams.has("lang")).toBe(false);
    expect(link.searchParams.get("q")).toBe("Steam");
    expect(link.searchParams.get("month")).toBe("2026-09");
    expect(link.hash).toBe("#archive");
  });

  it("does not follow an English home pointer without an available index entry", async () => {
    window.history.replaceState(null, "", "?lang=en");
    const otherwise = fetcher.getMockImplementation()!;
    fetcher.mockImplementation(async (input, init) => String(input).endsWith("locales/en/index.json") ? json({
      schemaVersion: 1, locale: "en", latestCanonicalEditionId: edition.id, latestAvailableEditionId: oldEdition.id,
      editions: [{ editionId: oldEdition.id, status: "unavailable" }],
    }) : otherwise(input, init));
    await mount(true);
    expect(container.querySelector(".r-recovery p")?.textContent).toContain("No English edition is currently available");
    expect(container.querySelector(".r-english-alternative")).toBeNull();
    expect(callsTo("latest.json")).toHaveLength(0);
    expect(callsTo(`${oldEdition.id}.json`)).toHaveLength(0);
  });

  it.each(["#archive", "#upcoming", "#story-of-the-day"])("offers an explicit older English issue without losing the requested issue or filters at %s", async hash => {
    window.history.replaceState(null, "", `?lang=en&edition=${edition.id}&q=Steam&month=2026-08&results=24&editions=18${hash}`);
    const otherwise = fetcher.getMockImplementation()!;
    fetcher.mockImplementation(async (input, init) => String(input).endsWith("locales/en/index.json") ? json({
      schemaVersion: 1, locale: "en", latestCanonicalEditionId: oldEdition.id, latestAvailableEditionId: oldEdition.id,
      editions: [{ editionId: oldEdition.id, status: "available", archiveTitle: "Previous English edition" }],
    }) : otherwise(input, init));
    await mount(true);
    expect(container.querySelector(".r-lead")).toBeNull();
    expect(container.querySelector(".r-recovery p")?.textContent).toContain(edition.date);
    expect(callsTo(`archive/2026/09/${edition.id}.json`)).toHaveLength(1);
    expect(callsTo(`${oldEdition.id}.json`)).toHaveLength(0);
    expect(callsTo("latest.json")).toHaveLength(0);
    const original = new URL(container.querySelector<HTMLAnchorElement>(".r-recovery-actions a")!.href);
    const alternative = new URL(container.querySelector<HTMLAnchorElement>(".r-english-alternative")!.href);
    expect(original.searchParams.get("edition")).toBe(edition.id);
    expect(original.searchParams.has("lang")).toBe(false);
    expect(original.hash).toBe(hash);
    expect(alternative.searchParams.get("edition")).toBe(oldEdition.id);
    expect(alternative.searchParams.get("lang")).toBe("en");
    expect(container.querySelector(".r-english-alternative time")?.textContent).toBe(oldEdition.date);
    expect(alternative.hash).toBe(hash === "#story-of-the-day" ? "" : hash);
    for (const link of [original, alternative]) {
      expect(Object.fromEntries(link.searchParams)).toMatchObject({ q: "Steam", month: "2026-08", results: "24", editions: "18" });
    }
  });

  it("retains the English fact-digest safety gate even when the locale index says available", async () => {
    vi.stubGlobal("crypto", { subtle: { digest: async () => new Uint8Array(32).buffer } });
    const otherwise = fetcher.getMockImplementation()!;
    fetcher.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("locales/en/index.json")) return json({
        schemaVersion: 1, locale: "en", latestAvailableEditionId: edition.id,
        editions: [{ editionId: edition.id, status: "available", archiveTitle: "English test" }],
      });
      if (url.includes("/locales/en/archive/")) return json({
        schemaVersion: 1, locale: "en", editionId: edition.id, baseSchemaVersion: 2,
        factsDigest: `sha256:${"1".repeat(64)}`, entries: [], upcoming: [],
      });
      return otherwise(input, init);
    });
    await mount(true);
    expect(container.querySelector(".r-lead")).toBeNull();
    expect(container.textContent).toContain("English version is temporarily unavailable for this edition.");
    expect(container.querySelector(".r-english-alternative")).toBeNull();
  });

  it("retries a failed search without refetching or hiding readable content", async () => {
    window.history.replaceState(null, "", "/daily-game-brief/?q=test");
    const otherwise = fetcher.getMockImplementation()!;
    let fail = true;
    fetcher.mockImplementation(async (input, init) => String(input).endsWith("search-index.json") && fail
      ? new Response("Unavailable", { status: 503 }) : otherwise(input, init));
    await mount();
    const lead = container.querySelector(".r-lead");
    expect(container.textContent).toContain("搜索暂时不可用");
    fail = false;
    await act(async () => button("重新加载").click());
    expect(container.querySelector(".r-lead")).toBe(lead);
    expect(container.textContent).not.toContain("搜索暂时不可用");
    expect(callsTo("latest.json")).toHaveLength(1);
    expect(callsTo("search-index.json")).toHaveLength(2);
  });

  it("rejects a mismatched canonical archive instead of showing the wrong edition", async () => {
    window.history.replaceState(null, "", `/daily-game-brief/?edition=${oldEdition.id}`);
    await mount();
    expect(container.querySelector(".r-lead")).toBeNull();
    expect(container.textContent).toContain("无法核对该期归档");
    expect(container.textContent).not.toContain("/data/archive/");
  });

  it("rejects a malformed deep link without fetching archive or latest content", async () => {
    window.history.replaceState(null, "", "/daily-game-brief/?edition=..%2Flatest");
    await mount();
    expect(container.querySelector(".r-lead")).toBeNull();
    expect(container.textContent).toContain("期次链接无效");
    expect(container.textContent).not.toContain("../latest");
    expect(callsTo("latest.json")).toHaveLength(0);
    expect(fetcher.mock.calls.some(([url]) => String(url).includes("/archive/"))).toBe(false);
  });

  it("aborts all outstanding header and body reads on unmount", async () => {
    fetcher.mockImplementation(async (input) => String(input).endsWith("latest.json")
      ? { ok: true, json: () => new Promise(() => {}) } as Response : new Promise<Response>(() => {}));
    await mount();
    const signals = fetcher.mock.calls.map(([, init]) => init?.signal);
    await act(async () => root.unmount());
    expect(signals).toHaveLength(2);
    expect(signals.every(signal => signal?.aborted)).toBe(true);
    await act(async () => vi.advanceTimersByTimeAsync(0));
    expect(vi.getTimerCount()).toBe(0);
  });
});
