import { expect, it } from "vitest";
import { archiveEditionQuery, needsArchiveIndex } from "./archive-lookup";
import { normalizeArchiveText } from "./brief";

it("accepts explicit issue labels and the formats printed in the masthead and archive", () => {
  for (const value of ["#018", "NO.018", "No 18", "第 １８ 期"]) {
    expect(archiveEditionQuery(normalizeArchiveText(value))).toBe(18);
  }
  for (const value of ["2026-08-29", "2026.08.29", "2026/8/29", "２０２６年８月２９日"]) {
    expect(archiveEditionQuery(normalizeArchiveText(value))).toBe("2026-08-29");
  }
  expect(archiveEditionQuery("2026-02-30")).toBe("2026-02-30");
});

it("leaves ambiguous terms, numbers, game names and incomplete dates in full-text search", () => {
  for (const value of ["007", "2042", "24 Killers", "No Man's Sky", "No.18 PC", "第 18", "2026-08", "2026/8-29"]) {
    expect(archiveEditionQuery(normalizeArchiveText(value))).toBeUndefined();
  }
});

it("skips heavy index requests for empty, issue and date permalinks only", () => {
  for (const query of [null, " ", "　", " ＮＯ．０１８ ", " #018", "２０２６.８.２９", "第 18 期"]) {
    expect(needsArchiveIndex(query)).toBe(false);
  }
  expect(needsArchiveIndex("007")).toBe(true);
  expect(needsArchiveIndex(" Steam ")).toBe(true);
});
