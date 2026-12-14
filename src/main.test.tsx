import { act } from "react";
import { LocaleSwitch } from "./components/ClassicNavigation";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const loaded = vi.hoisted(() => ({ reading: vi.fn(), weekly: vi.fn(), classic: vi.fn(), english: vi.fn() }));
let root: Root | undefined;
vi.mock("react-dom/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-dom/client")>();
  return {
    ...actual,
    default: {
      ...actual,
      createRoot: (container: HTMLElement) => {
        root = actual.createRoot(container);
        return root;
      },
    },
  };
});
vi.mock("./weekly/WeeklyApp", () => {
  loaded.weekly();
  return { default: () => <main>weekly-zh</main> };
});
vi.mock("./ReadingApp", () => {
  loaded.reading();
  return { default: ({ english }: { english: boolean }) => <main>{english ? "reading-en" : "reading-zh"}</main> };
});
vi.mock("./App", () => {
  loaded.classic();
  return {
    default: () => (
      <main>
        <header className="topbar">
          <LocaleSwitch />
        </header>
        classic-zh
      </main>
    ),
  };
});
vi.mock("./EnglishApp", () => {
  loaded.english();
  return {
    default: () => (
      <main>
        <header className="topbar">
          <LocaleSwitch english />
        </header>
        classic-en
      </main>
    ),
  };
});

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = '<div id="root"></div>';
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
});

async function open(query: string) {
  window.history.replaceState(null, "", `/daily-game-brief/${query}`);
  await act(async () => {
    await import("./main");
  });
}

describe("entry-point route splitting", () => {
  it("loads the default reader without importing either classic app", async () => {
    await open("");
    expect(document.body.textContent).toContain("reading-zh");
    expect(loaded.reading).toHaveBeenCalledOnce();
    expect(loaded.weekly).not.toHaveBeenCalled();
    expect(loaded.classic).not.toHaveBeenCalled();
    expect(loaded.english).not.toHaveBeenCalled();
  });
  it("loads only the Chinese weekly reader on a weekly permalink", async () => {
    await open("?weekly=2026-12-13&lang=en#p2");
    expect(document.body.textContent).toContain("weekly-zh");
    expect(document.documentElement.lang).toBe("zh-CN");
    expect(loaded.weekly).toHaveBeenCalledOnce();
    expect(loaded.reading).not.toHaveBeenCalled();
    expect(loaded.classic).not.toHaveBeenCalled();
    expect(loaded.english).not.toHaveBeenCalled();
  });
  it("keeps the explicit English reader route", async () => {
    await open("?view=reading&lang=en");
    expect(document.body.textContent).toContain("reading-en");
    expect(document.documentElement.lang).toBe("en");
    expect(loaded.classic).not.toHaveBeenCalled();
    expect(loaded.english).not.toHaveBeenCalled();
  });
  it("keeps retry and daily navigation available when the weekly entry chunk fails", async () => {
    vi.doMock("./weekly/WeeklyApp", () => {
      throw new Error("unavailable");
    });
    try {
      await open("?weekly=latest");
      expect(document.querySelector('[role="alert"] h1')?.textContent).toBe("周刊暂时无法读取");
      expect(document.querySelector("main button")?.textContent).toBe("重试");
      expect(document.querySelector("main a")?.getAttribute("href")).toBe(import.meta.env.BASE_URL);
    } finally {
      vi.doUnmock("./weekly/WeeklyApp");
    }
  });
  it("preserves theme, accent and a reader's English daily issue on weekly entry failure", async () => {
    vi.doMock("./weekly/WeeklyApp", () => {
      throw new Error("unavailable");
    });
    localStorage.setItem("brief-theme", "dark");
    localStorage.setItem("brief-accent", "pink");
    try {
      await open("?weekly=2026-12-13&edition=2026-12-10-daily&backLang=en#p1");
      expect(document.querySelector('.r-loading-page[data-theme="dark"][data-accent="pink"]')).toBeTruthy();
      expect(document.querySelector("main a")?.getAttribute("href")).toBe(
        import.meta.env.BASE_URL + "?view=reading&edition=2026-12-10-daily&lang=en"
      );
    } finally {
      localStorage.removeItem("brief-theme");
      localStorage.removeItem("brief-accent");
      vi.doUnmock("./weekly/WeeklyApp");
    }
  });
  it("keeps the Chinese classic route and its locale switch", async () => {
    await open("?view=classic&edition=2026-10-22-daily#story");
    expect(document.body.textContent).toContain("classic-zh");
    expect(loaded.english).not.toHaveBeenCalled();
    expect(document.querySelector<HTMLAnchorElement>(".locale-toggle")?.href).toContain("lang=en#story");
  });
  it("preserves an encoded story and query when a classic link follows the current hash", async () => {
    await open("?view=classic&edition=2026-08-21-pm&q=GTA#archive");
    await act(async () => {
      history.replaceState(null, "", "#%E6%B8%B8%E6%88%8F%2F1");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    const url = new URL(document.querySelector<HTMLAnchorElement>(".locale-toggle")!.href);
    expect(url.search).toBe("?view=classic&edition=2026-08-21-pm&q=GTA&lang=en");
    expect(url.hash).toBe("#%E6%B8%B8%E6%88%8F%2F1");
  });
  it("keeps the English classic route and its locale switch", async () => {
    await open("?view=classic&lang=en#story");
    expect(document.body.textContent).toContain("classic-en");
    expect(document.querySelector<HTMLAnchorElement>(".locale-toggle")?.href).toMatch(/\?view=classic#story$/);
  });
  it("keeps a retry path and the English issue when the classic module fails", async () => {
    vi.doMock("./EnglishApp", () => {
      throw new Error("retired chunk");
    });
    try {
      await open("?view=classic&lang=en&edition=2026-12-10-daily");
      expect(document.querySelector("[role=alert] button")?.textContent).toBe("Try again");
      expect(document.querySelector("main a")?.getAttribute("href")).toBe(
        import.meta.env.BASE_URL + "?view=reading&lang=en&edition=2026-12-10-daily"
      );
    } finally {
      vi.doUnmock("./EnglishApp");
    }
  });
  it("retains a pinned story and archive context on an English chunk failure", async () => {
    vi.doMock("./ReadingApp", () => {
      throw new Error("retired chunk");
    });
    try {
      await open("?lang=en&edition=2026-12-10-daily&q=Steam#news%2F2");
      const url = new URL(document.querySelector<HTMLAnchorElement>("main a")!.href);
      expect(url.hash).toBe("#news%2F2");
      expect(Object.fromEntries(url.searchParams)).toEqual({
        view: "classic",
        lang: "en",
        edition: "2026-12-10-daily",
        q: "Steam",
      });
      expect(document.querySelector("main a")?.textContent).toBe("Classic reader");
    } finally {
      vi.doUnmock("./ReadingApp");
    }
  });
  it("offers a Chinese reload when the main reader chunk fails", async () => {
    vi.doMock("./ReadingApp", () => {
      throw new Error("retired chunk");
    });
    try {
      await open("");
      expect(document.querySelector("[role=alert] h1")?.textContent).toBe("暂时无法打开简报");
      expect(document.querySelector("[role=alert] button")?.textContent).toBe("重试");
    } finally {
      vi.doUnmock("./ReadingApp");
    }
  });
});
