import { afterEach, describe, expect, it, vi } from "vitest";
import { edition, sourceReport } from "./brief";
import {
  archivedBriefUrl,
  englishLocaleIndexUrl,
  englishOverlayUrl,
  latestBriefUrl,
  loadArchivedEdition,
  loadBriefManifest,
  loadEnglishLocaleIndex,
  loadEnglishOverlay,
  loadPublishedEdition,
  loadSearchIndex,
  manifestUrl,
  searchIndexUrl,
} from "./briefLoader";
import { loadLatestEdition } from "./classicLoader";
import type { BriefManifest, BriefSearchIndex, BriefSearchIndexV2 } from "../types";
import { loadEnglishSearchIndex } from "./englishLoader";
import { matchingCatchupTopicKeys, topicLabel } from "../lib/catchup";
import { JSON_REQUEST_TIMEOUT_MS } from "./fetchJson";

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

function responseFor(value: unknown) {
  return vi.fn<typeof fetch>().mockImplementation(async () => new Response(JSON.stringify(value)));
}

const publishedEdition = { ...edition, schemaVersion: 1 as const, sourceReport };
const manifest: BriefManifest = {
  schemaVersion: 1,
  updatedAt: edition.generatedAt,
  latest: edition.id,
  editions: [{
    id: edition.id,
    issueNumber: edition.issueNumber,
    date: edition.date,
    period: edition.period,
    generatedAt: edition.generatedAt,
    revised: false,
    path: "archive/2026/08/" + edition.id + ".json",
  }],
};
const searchIndex: BriefSearchIndex = {
  schemaVersion: 1,
  updatedAt: edition.generatedAt,
  entries: [{
    editionId: edition.id,
    issueNumber: edition.issueNumber,
    date: edition.date,
    period: edition.period,
    entryId: edition.entries[0].id,
    titleZhCn: edition.entries[0].title.title_zh_cn,
    titleEn: edition.entries[0].title.title_en,
    headline: edition.entries[0].headline,
    summary: edition.entries[0].summary,
    platforms: edition.entries[0].platforms,
    region: edition.entries[0].region,
    factStatus: edition.entries[0].fact_status,
  }],
};
const searchIndexV2: BriefSearchIndexV2 = {
  schemaVersion: 2,
  updatedAt: edition.generatedAt,
  items: [{
    editionId: edition.id,
    entryId: edition.entries[0].id,
    issue: edition.issueNumber,
    date: edition.date,
    period: edition.period,
    section: edition.entries[0].section,
    tracking: false,
    availableLocales: ["zh-CN"],
    titleKey: edition.entries[0].title.title_key,
    titleZhCn: edition.entries[0].title.title_zh_cn,
    titleEn: edition.entries[0].title.title_en,
    copy: {
      "zh-CN": {
        subject: edition.entries[0].title.title_zh_cn ?? edition.entries[0].title.title_en,
        headline: edition.entries[0].headline,
        summary: edition.entries[0].summary,
      },
    },
    platforms: edition.entries[0].platforms,
    region: edition.entries[0].region,
    factStatus: edition.entries[0].fact_status,
    titleStatus: edition.entries[0].title.title_zh_status,
  }],
};

describe("brief loader", () => {
  it("resolves canonical and locale data paths against the Vite base URL", () => {
    expect(latestBriefUrl("/daily-game-brief/")).toBe("/daily-game-brief/data/latest.json");
    expect(manifestUrl("/daily-game-brief")).toBe("/daily-game-brief/data/manifest.json");
    expect(searchIndexUrl("/daily-game-brief/")).toBe("/daily-game-brief/data/search-index.json");
    expect(englishLocaleIndexUrl("/daily-game-brief/")).toBe("/daily-game-brief/data/locales/en/index.json");
    expect(englishOverlayUrl("2026-08-29-am", "/daily-game-brief/")).toBe("/daily-game-brief/data/locales/en/archive/2026/08/2026-08-29-am.json");
    expect(archivedBriefUrl(manifest.editions[0], "/daily-game-brief/")).toBe("/daily-game-brief/data/archive/2026/08/" + edition.id + ".json");
  });

  it("loads a valid published edition", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify(publishedEdition), { status: 200 })) as unknown as typeof fetch;
    const result = await loadLatestEdition(undefined, fetcher);
    expect(result.source).toBe("remote");
    expect(result.edition.id).toBe(edition.id);
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("falls back when the published payload is invalid", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify(edition), { status: 200 })) as unknown as typeof fetch;
    const result = await loadLatestEdition(undefined, fetcher);
    expect(result.source).toBe("fallback");
    expect(result.edition).toBe(edition);
    expect(result.error).toContain("schemaVersion");
  });

  it("isolates the current reader from the classic fixture on network and validation failures", async () => {
    const failed = vi.fn<typeof fetch>().mockRejectedValue(new Error("offline"));
    await expect(loadPublishedEdition(undefined, failed)).rejects.toThrow("offline");
    await expect(loadPublishedEdition(undefined, responseFor(edition))).rejects.toThrow("schemaVersion");
    await expect(loadPublishedEdition(undefined, responseFor(publishedEdition))).resolves.toEqual(publishedEdition);
  });

  it("falls back offline after one bounded classic home request, without starting more network work", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn<typeof fetch>().mockImplementation(() => new Promise<Response>(() => {}));
    const pending = loadLatestEdition(undefined, fetcher);
    await vi.advanceTimersByTimeAsync(JSON_REQUEST_TIMEOUT_MS);
    const classic = await pending;
    expect(classic.source).toBe("fallback");
    expect(classic.edition).toBe(edition);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("reads both v1 and v2 search indexes through the current Chinese compatibility view", async () => {
    const v1Fetcher = vi.fn(async () => new Response(JSON.stringify(searchIndex), { status: 200 })) as unknown as typeof fetch;
    const v2Fetcher = vi.fn(async () => new Response(JSON.stringify(searchIndexV2), { status: 200 })) as unknown as typeof fetch;
    await expect(loadSearchIndex(undefined, v1Fetcher)).resolves.toEqual(searchIndex);
    await expect(loadSearchIndex(undefined, v2Fetcher)).resolves.toEqual({
      ...searchIndex,
      entries: [{ ...searchIndex.entries[0], titleKey: searchIndexV2.items[0].titleKey, section: searchIndexV2.items[0].section, titleStatus: searchIndexV2.items[0].titleStatus }],
    });
  });

  it("preserves topic identities and sections in the English compatibility view", async () => {
    const item = searchIndexV2.items[0];
    const englishCopy = { subject: item.titleEn, headline: "English headline", summary: "English summary" };
    const payload: BriefSearchIndexV2 = {
      ...searchIndexV2,
      items: [
        { ...item, tracking: true, availableLocales: ["zh-CN", "en"], copy: { ...item.copy, en: englishCopy } },
        { ...item, entryId: "no-english-copy", availableLocales: ["zh-CN", "en"] },
        { ...item, entryId: "unavailable-english", copy: { ...item.copy, en: englishCopy } },
      ],
    };
    const fetcher = vi.fn(async () => new Response(JSON.stringify(payload), { status: 200 })) as unknown as typeof fetch;
    await expect(loadEnglishSearchIndex(undefined, fetcher)).resolves.toEqual({
      schemaVersion: 1,
      updatedAt: payload.updatedAt,
      entries: [{
        editionId: item.editionId, issueNumber: item.issue, tracking: true, date: item.date, period: item.period,
        entryId: item.entryId, titleKey: item.titleKey, section: item.section, titleStatus: item.titleStatus, titleZhCn: item.titleZhCn, titleEn: item.titleEn,
        headline: englishCopy.headline, summary: englishCopy.summary, platforms: item.platforms,
        region: item.region, factStatus: item.factStatus,
      }],
    });
  });

  it("keeps published Chinese names searchable through the English loading path without changing English copy", async () => {
    const item = searchIndexV2.items[0];
    const copy = { subject: "Grand Theft Auto VI", headline: "English headline", summary: "English summary" };
    const payload: BriefSearchIndexV2 = { ...searchIndexV2, items: [
      { ...item, titleKey: "grand-theft-auto-vi", titleZhCn: "侠盗猎车手VI", titleEn: copy.subject,
        availableLocales: ["zh-CN", "en"], copy: { ...item.copy, en: copy } },
      { ...item, entryId: "untranslated", titleKey: "untranslated", titleZhCn: "只在中文发布" },
      { ...item, entryId: "no-chinese-name", titleKey: "english-only", titleZhCn: undefined, titleEn: "English Only",
        availableLocales: ["en"], copy: { ...item.copy, en: copy } },
    ] };
    const fetcher = vi.fn(async () => new Response(JSON.stringify(payload))) as unknown as typeof fetch;
    const result = await loadEnglishSearchIndex(undefined, fetcher);
    expect([...matchingCatchupTopicKeys(result.entries, "侠盗")]).toEqual(["grand-theft-auto-vi"]);
    expect([...matchingCatchupTopicKeys(result.entries, "Grand Theft")]).toEqual(["grand-theft-auto-vi"]);
    expect([...matchingCatchupTopicKeys(result.entries, "只在中文发布")]).toEqual([]);
    expect([...matchingCatchupTopicKeys(result.entries, "English Only")]).toEqual(["english-only"]);
    expect(topicLabel(result.entries[0], true)).toBe(copy.subject);
    expect(result.entries[0]).toMatchObject({ headline: copy.headline, summary: copy.summary });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("does not treat Chinese v1 copy as an English search archive", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify(searchIndex), { status: 200 })) as unknown as typeof fetch;
    await expect(loadEnglishSearchIndex(undefined, fetcher)).resolves.toEqual({ schemaVersion: 1, updatedAt: "", entries: [] });
  });

  it("uses a published English subject when an older v2 item lacks titleEn", async () => {
    const item = searchIndexV2.items[0];
    const copy = { ...item.copy, en: { subject: "Published title", headline: "English headline", summary: "English summary" } };
    const payload = { ...searchIndexV2, items: [{ ...item, titleEn: undefined, availableLocales: ["zh-CN", "en"], copy }] };
    const english = await loadEnglishSearchIndex(undefined, responseFor(payload));
    const chinese = await loadSearchIndex(undefined, responseFor(payload));
    expect(english.entries[0]).toMatchObject({ titleEn: copy.en.subject, headline: copy.en.headline });
    expect(chinese.entries[0]).toMatchObject({ titleEn: copy.en.subject, headline: copy["zh-CN"].headline });
  });

  it("keeps rows searchable when an optional Chinese name is explicitly null", async () => {
    const item = { ...searchIndexV2.items[0], titleZhCn: null };
    const result = await loadSearchIndex(undefined, responseFor({ ...searchIndexV2, items: [item] }));
    expect(result.entries[0].titleEn).toBe(item.titleEn);
    expect([...matchingCatchupTopicKeys(result.entries, item.titleEn)]).toEqual([item.titleKey]);
  });

  it("reports unusable indexes as retryable errors instead of a crash or an empty English search", async () => {
    const item = searchIndexV2.items[0];
    const invalidV1 = { ...searchIndex, entries: [{ ...searchIndex.entries[0], platforms: [null] }] };
    await expect(loadSearchIndex(undefined, responseFor(invalidV1))).rejects.toThrow("search index is invalid");
    for (const invalid of [null, { schemaVersion: 3, items: [] }, { ...searchIndexV2, items: [null] }]) {
      await expect(loadSearchIndex(undefined, responseFor(invalid))).rejects.toThrow("search index is invalid");
      await expect(loadEnglishSearchIndex(undefined, responseFor(invalid))).rejects.toThrow("search index is invalid");
    }
    const invalidV2 = { ...searchIndexV2, items: [{ ...item, titleKey: {}, date: "2026-09-01" }] };
    await expect(loadSearchIndex(undefined, responseFor(invalidV2))).rejects.toThrow("search index is invalid");
  });

  it("loads the manifest and selected archive", async () => {
    const manifestFetcher = vi.fn(async () => new Response(JSON.stringify(manifest), { status: 200 })) as unknown as typeof fetch;
    const archiveFetcher = vi.fn(async () => new Response(JSON.stringify(publishedEdition), { status: 200 })) as unknown as typeof fetch;
    await expect(loadBriefManifest(undefined, manifestFetcher)).resolves.toEqual(manifest);
    await expect(loadArchivedEdition(manifest.editions[0], undefined, archiveFetcher)).resolves.toMatchObject({ id: edition.id });
  });

  it("rejects malformed navigation rows and duplicate identities before rendering", async () => {
    const row = manifest.editions[0];
    for (const editions of [[null], [row, row], [{ ...row, period: "daily" }], [{ ...row, date: [row.date] }], [{ ...row, archiveTitle: {} }]]) {
      await expect(loadBriefManifest(undefined, responseFor({ ...manifest, editions }))).rejects.toThrow("manifest is invalid");
    }
    const english = { schemaVersion: 1, locale: "en" };
    const translation = { editionId: row.id, status: "available", archiveTitle: "Evening Brief | Title" };
    for (const editions of [[null], [translation, translation], [{ ...translation, archiveTitle: "" }], [{ ...translation, status: "unknown" }]]) {
      await expect(loadEnglishLocaleIndex(undefined, responseFor({ ...english, editions }))).rejects.toThrow("locale index is invalid");
    }
    const unavailable = { ...english, editions: [{ editionId: row.id, status: "unavailable" }] };
    await expect(loadEnglishLocaleIndex(undefined, responseFor(unavailable))).resolves.toEqual(unavailable);
  });

  it("loads an exact archive ID without depending on the manifest", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(publishedEdition)));
    await expect(loadArchivedEdition(edition.id, undefined, fetcher)).resolves.toMatchObject({ id: edition.id });
    expect(fetcher.mock.calls[0][0]).toBe(archivedBriefUrl(manifest.editions[0]));
  });

  it.each(["", "../latest", "2026-08-21-pm/../../latest", "2026-02-30-daily", "2026-13-01-am", "2026-01-01-weekly"])("rejects an invalid archive ID before fetching: %s", async (id) => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(loadArchivedEdition(id, undefined, fetcher)).rejects.toThrow("Invalid archive edition ID");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects a valid canonical archive belonging to a different edition", async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => new Response(JSON.stringify(publishedEdition)));
    await expect(loadArchivedEdition({ ...manifest.editions[0], id: "2026-08-22-am" }, undefined, fetcher)).rejects.toThrow("does not match");
    expect(fetcher).not.toHaveBeenCalled();
    await expect(loadArchivedEdition("2026-08-22-am", undefined, fetcher)).rejects.toThrow("does not match");
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("guards both manifest paths and locale paths before starting a request", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const item = manifest.editions[0];
    for (const path of ["../latest.json", "archive/2026/08/%2e%2e/latest.json", item.path + "?redirect"]) {
      await expect(loadArchivedEdition({ ...item, path }, undefined, fetcher)).rejects.toThrow("does not match");
    }
    for (const id of ["../latest", "2026-02-29-pm", "2026-12-01-daily/../latest"]) {
      await expect(loadEnglishOverlay(id, undefined, fetcher)).rejects.toThrow("Invalid archive edition ID");
    }
    expect(fetcher).not.toHaveBeenCalled();
    expect(englishOverlayUrl("2028-02-29-daily")).toContain("/2028/02/2028-02-29-daily.json");
  });

  it("revalidates large payloads while always requesting the current publication and catalogues", async () => {
    const fetcher = responseFor(searchIndexV2);
    await loadSearchIndex(undefined, fetcher);
    await loadEnglishSearchIndex(undefined, fetcher);
    const archive = responseFor(publishedEdition);
    await loadArchivedEdition(edition.id, undefined, archive);
    const overlay = responseFor({ schemaVersion: 1, locale: "en", editionId: edition.id });
    await loadEnglishOverlay(edition.id, undefined, overlay);
    const latest = responseFor(publishedEdition);
    await loadPublishedEdition(undefined, latest);
    const catalogue = responseFor(manifest);
    await loadBriefManifest(undefined, catalogue);
    const locale = responseFor({ schemaVersion: 1, locale: "en", editions: [] });
    await loadEnglishLocaleIndex(undefined, locale);
    for (const [, init] of [...fetcher.mock.calls, ...archive.mock.calls, ...overlay.mock.calls]) expect(init?.cache).toBe("no-cache");
    for (const [, init] of [...latest.mock.calls, ...catalogue.mock.calls, ...locale.mock.calls]) expect(init?.cache).toBe("no-store");
  });
});

describe("bounded JSON requests", () => {
  it("retains the caller's exact cancellation reason, including explicit null", async () => {
    const controller = new AbortController();
    const fetcher = vi.fn<typeof fetch>().mockImplementation(() => new Promise<Response>(() => {}));
    const pending = loadBriefManifest(controller.signal, fetcher);
    controller.abort(null);
    await expect(pending).rejects.toBeNull();
    await expect(loadBriefManifest(controller.signal, fetcher)).rejects.toBeNull();
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("does not hand a resolved body to a reader cancelled in the same turn", async () => {
    const controller = new AbortController();
    const reason = new Error("navigated");
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue({
      ok: true,
      json: () => ({
        then(complete: (data: BriefManifest) => void) {
          complete(manifest);
          queueMicrotask(() => controller.abort(reason));
        },
      }),
    } as unknown as Response);
    await expect(loadBriefManifest(controller.signal, fetcher)).rejects.toBe(reason);
  });

  it("cancels the unread error stream without waiting for cancellation to finish", async () => {
    const cancel = vi.fn(() => new Promise<void>(() => {}));
    const body = new ReadableStream({ cancel });
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(body, { status: 503 }));
    await expect(loadBriefManifest(undefined, fetcher)).rejects.toThrow("503");
    expect(cancel).toHaveBeenCalledOnce();
  });

  it.each(["headers", "body"])("times out a never-settling %s read and cleans up", async (stage) => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const add = vi.spyOn(controller.signal, "addEventListener");
    const remove = vi.spyOn(controller.signal, "removeEventListener");
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => {
      if (stage === "headers") return new Promise<Response>(() => {});
      return { ok: true, json: () => new Promise(() => {}) } as Response;
    });
    const pending = loadBriefManifest(controller.signal, fetcher);
    const result = expect(pending).rejects.toMatchObject({ name: "TimeoutError" });
    await vi.advanceTimersByTimeAsync(JSON_REQUEST_TIMEOUT_MS);
    await result;
    expect(fetcher.mock.calls[0][1]?.signal?.aborted).toBe(true);
    expect(remove).toHaveBeenCalledWith("abort", add.mock.calls[0][1]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(["headers", "body"])("settles caller cancellation during %s even when the reader ignores abort", async (stage) => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const remove = vi.spyOn(controller.signal, "removeEventListener");
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => {
      if (stage === "headers") return new Promise<Response>(() => {});
      return { ok: true, json: () => new Promise(() => {}) } as Response;
    });
    const pending = loadLatestEdition(controller.signal, fetcher);
    const result = expect(pending).rejects.toMatchObject({ name: "AbortError" });
    await Promise.resolve();
    controller.abort();
    await result;
    expect(fetcher.mock.calls[0][1]?.signal?.aborted).toBe(true);
    expect(remove).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not begin a previously cancelled request", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    controller.abort();
    const fetcher = vi.fn<typeof fetch>();
    await expect(loadLatestEdition(controller.signal, fetcher)).rejects.toMatchObject({ name: "AbortError" });
    expect(fetcher).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(["success", "http-error", "json-error"])("cleans the timeout and caller listener on %s", async (outcome) => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const add = vi.spyOn(controller.signal, "addEventListener");
    const remove = vi.spyOn(controller.signal, "removeEventListener");
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(
      outcome === "json-error" ? "not JSON" : JSON.stringify(manifest),
      { status: outcome === "http-error" ? 503 : 200 },
    ));
    const pending = loadBriefManifest(controller.signal, fetcher);
    if (outcome === "success") await expect(pending).resolves.toEqual(manifest);
    else await expect(pending).rejects.toThrow();
    expect(remove).toHaveBeenCalledWith("abort", add.mock.calls[0][1]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("bounds English search JSON body reads too", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue({ ok: true, json: () => new Promise(() => {}) } as Response);
    const pending = expect(loadEnglishSearchIndex(undefined, fetcher)).rejects.toMatchObject({ name: "TimeoutError" });
    await vi.advanceTimersByTimeAsync(JSON_REQUEST_TIMEOUT_MS);
    await pending;
    expect(fetcher.mock.calls[0][1]?.signal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});
