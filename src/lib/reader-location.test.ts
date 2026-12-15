import { afterEach, describe, expect, it, vi } from "vitest";
import { readingRowShift } from "./reader-location";

afterEach(() => vi.unstubAllGlobals());

describe("restoring the chosen link under a responsive masthead", () => {
  it.each([
    // [current top, height, saved top, expected top]
    [310, 52, 194, 194], // preserve the exact reading offset
    [212, 68, 78, 120], // a taller header covers the beginning
    [42, 88, 342, 302], // the last line no longer fits
    [500, 40, 535, 235], // rotation puts the entire link below the viewport
    [-20, 80, 20, 215], // the saved link is completely behind the masthead
    [0, 402, 445, 120], // the target itself is taller than the available space
  ])("moves a row at %i, height %i, from saved offset %i to %i", (top, height, saved, wanted) => {
    vi.stubGlobal("innerHeight", 390);
    const link = document.createElement("a");
    link.style.scrollMarginTop = "120px";
    const rect = new DOMRect(0, top, 300, height);
    expect(top - readingRowShift(link, saved, rect)).toBe(wanted);
  });
});
