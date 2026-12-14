import { expect, it } from "vitest";
import { editionsNewestFirst } from "./edition-order";
it("keeps same-day PM ahead of AM across the Daily cutover without relying on browser collation", () => {
  const days = ["2026-08-30-am", "2026-08-31-daily", "2026-08-30-pm", "2026-09-01-daily"];
  const ordered = editionsNewestFirst(days.map(id => ({ id })));
  expect(ordered.map(item => item.id)).toEqual(["2026-09-01-daily", "2026-08-31-daily", "2026-08-30-pm", "2026-08-30-am"]);
});

it("orders a late supplement by its news date without mutating issue allocation order", () => {
  const items = [{ id: "2026-09-27-daily", issueNumber: 47 }, { id: "2026-10-01-daily", issueNumber: 50 }, { id: "2026-09-28-daily", issueNumber: 51 }];
  expect(editionsNewestFirst(items).map(item => item.issueNumber)).toEqual([50, 51, 47]);
  expect(items.map(item => item.issueNumber)).toEqual([47, 50, 51]);
});
