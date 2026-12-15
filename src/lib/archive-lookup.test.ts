import { expect, it } from "vitest";
import { archiveEditionHint, archiveEditionQuery, archiveIndexIntent } from "./archive-lookup";
import { normalizeArchiveText } from "./brief";

it("accepts explicit issue labels and the formats printed in the masthead and archive", () => {
  for (const value of ["#018", "NO.018", "No 18", "第 １８ 期", "18期"]) {
    expect(archiveEditionQuery(normalizeArchiveText(value))).toBe(18);
  }
  for (const value of ["2026-08-29", "2026.08.29", "2026/8/29", "２０２６年８月２９日"]) {
    expect(archiveEditionQuery(normalizeArchiveText(value))).toBe("2026-08-29");
  }
  expect(archiveEditionQuery("2026-02-30")).toBe("2026-02-30");
});

it("offers shorthand dates and issue numbers without taking over keyword searches", () => {
  for (const term of ["8.29", "08-29", "8/29", "8月29日"]) {
    expect(archiveEditionHint(term)).toBe("08-29");
    expect(archiveEditionQuery(term)).toBeUndefined();
    expect(archiveIndexIntent(term)).not.toBe("skip");
  }
  expect(archiveEditionHint("126")).toBe(126);
  for (const term of ["007", "2042", "24 Killers", "08/29/2026", "8.", "2026-08"]) {
    expect(archiveEditionHint(term)).toBeUndefined();
  }
});

it("leaves ambiguous terms, numbers, game names and incomplete dates in full-text search", () => {
  for (const value of ["007", "2042", "24 Killers", "No Man's Sky", "No.18 PC", "第 18", "2026-08", "2026/8-29"]) {
    expect(archiveEditionQuery(normalizeArchiveText(value))).toBeUndefined();
  }
});

it("skips heavy index requests for empty, issue and date permalinks only", () => {
  for (const query of [null, " ", "　", " ＮＯ．０１８ ", " #018", "２０２６.８.２９", "第 18 期"]) {
    expect(archiveIndexIntent(query)).toBe("skip");
  }
  for (const prefix of ["2", "2042", "007", "2026-0", "2026/08/", "2026年8月2", "#", "第 18", "Ｎｏ．"]) {
    expect(archiveIndexIntent(prefix)).toBe("pause");
  }
  for (const term of [" Steam ", "24 Killers", "No Man's Sky", "第八日", "2026 年的游戏"]) {
    expect(archiveIndexIntent(term)).toBe("load");
  }
});
