import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { Catchup } from "./Catchup";

vi.mock("./TopicTimeline", () => {
  throw new Error("chunk unavailable");
});

it("keeps the heading and retry available when the separate topic bundle has expired", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const el = document.createElement("main");
  const root = createRoot(el);
  try {
    await act(async () => root.render(<Catchup english error={false} onRetry={vi.fn()} />));
    await act(async () => {
      await vi.dynamicImportSettled();
    });
    expect(el.querySelector("[role=alert]")?.textContent).toContain("Topics could not be loaded");
    expect(el.querySelector("[role=alert] button")?.textContent).toBe("Try again");
    expect(el.querySelector("#cu-title")?.textContent).toBe("Topics");
    expect(el.querySelector(".cu-back")).toBeNull();
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});
