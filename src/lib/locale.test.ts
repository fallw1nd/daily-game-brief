import { afterEach, describe, expect, it, vi } from "vitest";
import published from "../../public/data/archive/2026/11/2026-11-23-daily.json";
import translation from "../../public/data/locales/en/archive/2026/11/2026-11-23-daily.json";
import type { BriefEdition, EnglishLocaleOverlay } from "../types";
import { projectEnglishEdition } from "./english-render";
import { validateEnglishOverlayForRender } from "./locale";

const canonical = published as BriefEdition;
const overlay = translation as EnglishLocaleOverlay;

afterEach(() => vi.unstubAllGlobals());

describe("English publication integrity", () => {
  it("checks both content digests while allowing Chinese copy edits", async () => {
    // jsdom has no SubtleCrypto. Exercise the same SHA-256 against published digests.
    const { hash } = await vi.importActual<{ hash(name: string, data: Uint8Array, output: "buffer"): Uint8Array }>("node:crypto");
    vi.stubGlobal("crypto", { subtle: { digest: async (name: string, bytes: Uint8Array) => hash(name, bytes, "buffer") } });
    const first = canonical.entries[0];
    const edited = { ...canonical, entries: [{ ...first, headline: "修订中文标题" }, ...canonical.entries.slice(1)] };
    await expect(validateEnglishOverlayForRender(edited, overlay)).resolves.toMatchObject({ status: "available" });
    const changedFacts = { ...canonical, issueNumber: canonical.issueNumber + 1 };
    await expect(validateEnglishOverlayForRender(changedFacts, overlay)).resolves.toMatchObject({ status: "stale" });
    const changedCopy = { ...overlay, archiveTitle: overlay.archiveTitle + " edited" };
    await expect(validateEnglishOverlayForRender(canonical, changedCopy)).resolves.toMatchObject({ status: "invalid" });
    expect(projectEnglishEdition(canonical, overlay)?.sourceReport?.calendarReview).toEqual(canonical.sourceReport?.calendarReview);
  });

  it("does not match a translated release to another calendar row of the same size", async () => {
    const swapped = { ...overlay, upcoming: [...overlay.upcoming].reverse() };
    const digest = vi.fn();
    vi.stubGlobal("crypto", { subtle: { digest } });
    await expect(validateEnglishOverlayForRender(canonical, swapped)).resolves.toMatchObject({ status: "invalid" });
    expect(digest).not.toHaveBeenCalled();
    expect(projectEnglishEdition(canonical, swapped)).toBeNull();
  });

  it("keeps verification unavailable when the browser cannot calculate a digest", async () => {
    vi.stubGlobal("crypto", {});
    await expect(validateEnglishOverlayForRender(canonical, overlay)).resolves.toMatchObject({ status: "invalid" });
  });
});
