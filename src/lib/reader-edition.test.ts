import { afterEach, describe, expect, it, vi } from "vitest";
import { readEdition } from "./reader-edition";

const id = "2026-12-15-daily";
const catalogue = {
  schemaVersion: 1, locale: "en", latestAvailableEditionId: id,
  editions: [{ editionId: id, status: "available", archiveTitle: "A translated story" }],
};
type File = "index" | "canonical" | "overlay";

// Hold each response independently. A fast local fetch can otherwise hide
// a dependency on the other file or a request left running after a failure.
function start(requested: string | null) {
  const calls = new Map<File, { signal: AbortSignal; finish: (response: Response) => void }>();
  const request = vi.fn((url: string, init: RequestInit) => {
    const file = url.endsWith("/index.json") ? "index" : url.includes("/locales/en/") ? "overlay" : "canonical";
    return new Promise<Response>((finish) => calls.set(file, { signal: init.signal!, finish }));
  });
  vi.stubGlobal("fetch", request);
  const controller = new AbortController();
  const update = vi.fn();
  const result = readEdition(requested, true, controller.signal, update);
  const fail = (file: File) => calls.get(file)!.finish(new Response(null, { status: 503 }));
  const publish = async () => {
    calls.get("index")!.finish(new Response(JSON.stringify(catalogue)));
    await vi.waitFor(() => expect(calls.has("overlay")).toBe(true), { interval: 5 });
  };
  return { calls, request, result, update, controller, fail, publish };
}

afterEach(() => vi.unstubAllGlobals());

describe("English edition requests", () => {
  it.each([null, id])("starts both files before either responds for %s", async (requested) => {
    const { calls, request, controller, result, publish } = start(requested);
    expect(calls.has("canonical")).toBe(requested !== null);
    expect(calls.has("overlay")).toBe(false);
    await publish();
    expect(calls.has("canonical")).toBe(true);
    expect(request).toHaveBeenCalledTimes(3);
    expect(request.mock.calls.map(([url]) => url)).toContainEqual(expect.stringContaining(`/locales/en/archive/2026/12/${id}.json`));
    controller.abort("changed issue");
    await expect(result).rejects.toThrow();
    for (const file of ["canonical", "overlay"] as const) {
      expect(calls.get(file)!.signal).toMatchObject({ aborted: true, reason: "changed issue" });
    }
  });

  it.each([
    ["canonical", "overlay", "The requested issue could not be loaded."],
    ["overlay", "canonical", "English version is temporarily unavailable for this edition."],
  ] as const)("cancels the other file when %s fails and preserves the recovery page", async (failed, pending, message) => {
    const { calls, controller, result, publish, update, fail } = start(null);
    await publish();
    fail(failed);
    await expect(result).rejects.toThrow(message);
    expect(calls.get(pending)!.signal.aborted).toBe(true);
    expect(controller.signal.aborted).toBe(false);
    expect(update).not.toHaveBeenCalled(); // No readable original has been confirmed.
  });

  it("does not start a late translation after a pinned issue has already failed", async () => {
    const { calls, result, update, fail } = start(id);
    fail("canonical");
    await expect(result).rejects.toThrow("The requested issue could not be loaded.");
    expect(calls.get("index")!.signal.aborted).toBe(true);
    calls.get("index")!.finish(new Response(JSON.stringify(catalogue)));
    expect(update).not.toHaveBeenCalled();
    expect(calls.has("overlay")).toBe(false);
  });
});
