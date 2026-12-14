import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { Catchup } from "./Catchup";

vi.mock("./TopicTimeline", () => {
  throw new Error("chunk unavailable");
});

it("keeps the daily route reachable when the separate topic bundle has expired", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const el = document.createElement("main");
  const root = createRoot(el);
  const onClose = vi.fn();
  try {
    await act(async () => root.render(<Catchup english error={false} onRetry={vi.fn()} onClose={onClose} />));
    await act(async () => {
      await vi.dynamicImportSettled();
    });
    expect(el.querySelector("[role=alert]")?.textContent).toContain("Topics could not be loaded");
    expect(el.querySelector("[role=alert] button")?.textContent).toBe("Try again");
    await act(async () => el.querySelector<HTMLButtonElement>(".cu-back")!.click());
    expect(onClose).toHaveBeenCalledOnce();
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});
