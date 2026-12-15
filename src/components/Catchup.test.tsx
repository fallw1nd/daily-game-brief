import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Catchup } from './Catchup';
import type { BriefSearchIndex } from '../types';
let root: Root;
const index: BriefSearchIndex = { schemaVersion:1, updatedAt:'2026-10-19', entries:Array.from({length:16},(_,i)=>({editionId:`edition-${i}`,entryId:`story-${i}`,issueNumber:i,date:i === 0 ? '2026-09-21' : '2026-10-19',period:'daily',titleKey:i%2?'a':'b',titleEn:i%2?'Game A':'Company B',titleZhCn:i%2?'游戏甲':'公司乙',headline:`Headline ${i}`,summary:`Summary ${i}`,platforms:['PC'],region:'Global',factStatus:i===1?'unconfirmed':i===2?'media_report':'official',section:i===1?'rumors':'news'})) };
beforeEach(()=>{window.history.replaceState(null, "", "/daily-game-brief/?catchup=1");document.body.innerHTML='<div id="root"></div>';root=createRoot(document.getElementById('root')!);Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});});
afterEach(async()=>{await act(async()=>root.unmount());vi.restoreAllMocks();});
async function render(props: Partial<Parameters<typeof Catchup>[0]> = {}) {
  await act(async () => root.render(
    <StrictMode>
      <Catchup index={index} english={false} error={false} onRetry={() => {}} {...props} />
    </StrictMode>
  ));
  await act(async () => {
    await vi.dynamicImportSettled();
  });
}
// The history restore follows the browser's own layout and scroll update.
async function afterHistoryLayout() {
  await act(async () => {
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
}
function topicField() { return document.querySelector<HTMLInputElement>("#cu-topic-search")!; }
function option(key: string) { return document.querySelector<HTMLElement>(`[role="option"][data-topic="${key}"]`); }
async function browse() {
  await act(async () => topicField().focus());
}
async function fillTopic(value: string) {
  await act(async () => {
    const field = topicField();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function key(key: string, init: KeyboardEventInit = {}) {
  await act(async () => {
    topicField().dispatchEvent(new KeyboardEvent("keydown", { key, ...init, bubbles: true, cancelable: true }));
  });
}
async function click(text:string) { const b=Array.from(document.querySelectorAll('button')).find(b=>b.textContent===text)!;expect(b).toBeTruthy();await act(async()=>b.click()); }
it('renders inclusive presets, oldest-first stories, pagination and original anchored links',async()=>{await render();expect(document.querySelector('.cu-range')?.textContent).toContain('2026-10-13 — 2026-10-19 · 15');expect(document.querySelectorAll('.cu-story')).toHaveLength(12);await click('再看 3 条');expect(document.querySelectorAll('.cu-story')).toHaveLength(15);await click('近 30 天');expect(document.querySelector('.cu-range')?.textContent).toContain('2026-09-20 — 2026-10-19 · 16');expect(document.querySelector('.cu-story h3')?.textContent).toBe('Headline 0');expect(document.querySelector('.cu-story a')?.getAttribute('href')).toContain('?view=reading&edition=edition-0#story-0');});
it("opens a topic dossier without confusing a company for a game and keeps media vs rumor labels", async () => {
  await render();
  await browse();
  await act(async () => option("b")!.click());
  expect(document.querySelector(".cu-results-heading h2")?.textContent).toBe("公司乙");
  expect(document.querySelectorAll(".cu-story")).toHaveLength(7);
  expect(document.querySelector(".cu-timeline")?.textContent).toContain("媒体报道");
  await click("全部主题");
  expect(document.querySelector(".cu-timeline")?.textContent).toContain("传闻 / 未证实");
});
it('validates custom dates and shows honest empty results',async()=>{await render();await click('自定义');const inputs=document.querySelectorAll('input');async function fill(i:number,value:string){await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(inputs[i],value);inputs[i].dispatchEvent(new Event('input',{bubbles:true}));inputs[i].dispatchEvent(new Event('change',{bubbles:true}));});}await fill(0,'2027-01-01');await fill(1,'2027-01-02');expect(document.querySelector('.cu-empty')?.textContent).toContain('所选时段未收录相关报道');await fill(0,'2027-02-01');expect(document.querySelector('.cu-range')?.textContent).toContain('开始不能晚于结束');expect(document.querySelectorAll('.cu-story')).toHaveLength(0);});
it('fails safely and retries without substituting data',async()=>{const retry=vi.fn();await render({index:undefined,error:true,onRetry:retry});expect(document.querySelector('[role=alert]')?.textContent).toContain('日报仍可正常阅读');await click('重试');expect(retry).toHaveBeenCalledOnce();expect(document.querySelectorAll('.cu-story')).toHaveLength(0);});
it('supports English coverage and empty index',async()=>{await render({english:true,index:{schemaVersion:1,updatedAt:'',entries:[]}});expect(document.body.textContent).toContain('Coverage');expect(document.body.textContent).toContain('No indexed stories are available');expect(document.body.textContent).not.toContain('Invalid Date');});

it('keeps provisional naming separate from official event evidence', async()=>{ const provisional = {...index.entries[1], titleZhCn:'游戏甲（Game A，暂译）',titleStatus:'provisional_translation' as const,factStatus:'official' as const,section:'news' as const};await render({index:{...index,entries:[provisional]}});expect(document.querySelector('.cu-story-meta')?.textContent).toContain('暂译（非官方）');expect(document.querySelector('.cu-story-meta')?.textContent).toContain('官方消息');expect(document.querySelector('.cu-story-meta')?.textContent).not.toContain('传闻 / 未证实');await render({english:true,index:{...index,entries:[provisional]}});expect(document.querySelector('.cu-story-meta')?.textContent).not.toContain('暂译');});

it("keeps the live topic view free of snapshot and empty pin prompts", async () => {
  await render();
  expect(document.querySelector(".cu-back")).toBeNull();
  expect(document.querySelector("#cu-title")?.textContent).toBe("主题追踪");
  expect(document.querySelector(".cu-intro")?.textContent).not.toContain("功能预览");
  expect(document.querySelector(".cu-pins")).toBeNull();
});


it('restores a linked topic, dates and expanded result count after remount and popstate', async () => {
  window.history.replaceState(null, '', '?catchup=1&cuDays=30&cuTo=2026-10-19&cuLimit=24');
  await render();
  expect(document.querySelectorAll('.cu-story')).toHaveLength(16);
  await click('近 7 天');
  expect(new URLSearchParams(window.location.search).get('cuDays')).toBe('7');
  await act(async () => {
    window.history.replaceState(null, '', '?catchup=1&cuDays=all&cuTopic=b');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  expect(document.querySelector('.cu-results-heading h2')?.textContent).toBe('公司乙');
  expect(document.querySelectorAll('.cu-story')).toHaveLength(8);
  await act(async () => root.unmount());
  root = createRoot(document.getElementById('root')!);
  await render();
  expect(topicField().dataset.topic).toBe('b');
  expect(document.querySelectorAll('.cu-story')).toHaveLength(8);
});

it('counts topics within the selected dates and shows unknown linked topics honestly', async () => {
  await render();
  await browse();
  expect(option("b")?.textContent).toBe("公司乙7 条记录");
  await click('全部收录');
  expect(option("b")?.textContent).toBe("公司乙8 条记录");
  await act(async () => {
    window.history.replaceState(null, '', '?catchup=1&cuTopic=missing');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  expect(topicField().dataset.topic).toBe('missing');
  expect(document.querySelector('.cu-results-heading h2')?.textContent).toBe('此主题未收录');
  expect(document.querySelectorAll('.cu-story')).toHaveLength(0);
});

it.each([false, true])("ranks topics by matches in the current window, keeping older topics searchable (English=%s)", async english => {
  const entries = [
    ...Array.from({ length: 3 }, (_, i) => ({ ...index.entries[0], entryId: `old-${i}` })),
    index.entries[1],
    index.entries[3],
    { ...index.entries[5], titleKey: "c", titleZhCn: "游戏丙", titleEn: "Game C" },
  ];
  await render({ english, index: { ...index, entries } });
  await browse();
  const keys = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')].map((option) => option.dataset.topic);
  expect(keys()).toEqual(["a", "c", "b"]);
  await fillTopic("Company B");
  expect(keys()).toEqual(["b"]);
  expect(option("b")?.querySelector("small")?.textContent).toMatch(/^0/);
  await key("Enter");
  expect(document.querySelectorAll(".cu-story")).toHaveLength(0);
  await click(english ? "View all 3" : "查看全部 3 条");
  expect(document.querySelectorAll(".cu-story")).toHaveLength(3);
  await browse();
  expect(keys()).toEqual(["b", "a", "c"]);
  expect(option("b")?.getAttribute("aria-current")).toBe("true");
});

it('copies a stable date range and provides a selectable fallback if clipboard is unavailable', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  await render();
  await click('复制链接');
  const url = new URL(writeText.mock.calls[0][0]);
  expect(url.searchParams.get('cuFrom')).toBe('2026-10-13');
  expect(url.searchParams.get('cuTo')).toBe('2026-10-19');
  expect(document.querySelector('.cu-share [role=status]')?.textContent).toContain('链接已复制');
  writeText.mockRejectedValue(new Error('Clipboard blocked'));
  await act(async () => document.querySelector<HTMLButtonElement>('.cu-share button')!.click());
  expect(document.querySelector<HTMLInputElement>('.cu-share input')?.value).toBe(url.href);
  await click('近 30 天');
  expect(document.querySelector('.cu-share input')).toBeNull();
  expect(document.querySelector('.cu-share [role=status]')?.textContent).toBe('');
});

it("acknowledges a copy inside the button, then restores the original caption", async () => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn().mockResolvedValue(undefined) } });
  await render();
  vi.useFakeTimers();
  try {
    await click("复制链接");
    const button = document.querySelector<HTMLButtonElement>(".cu-share button")!;
    const status = document.querySelector(".cu-share [role=status]")!;
    expect(button.querySelector('.r-copy-caption [aria-hidden="true"] + span')?.textContent).toBe("已复制");
    expect(status.classList.contains("r-sr-only")).toBe(true);
    await act(async () => { vi.advanceTimersByTime(1800); });
    expect(button.textContent).toBe("复制链接");
    expect(status.textContent).toBe("");
  } finally {
    vi.useRealTimers();
  }
});

it('does not announce a stale clipboard response after the filters change', async () => {
  let complete!: () => void;
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => new Promise<void>(resolve => { complete = resolve; }) } });
  await render();
  await click('复制链接');
  await click('全部收录');
  await act(async () => complete());
  expect(document.querySelector('.cu-share [role=status]')?.textContent).toBe('');
});

it('pins the source-page history entry and restores its scroll after the index loads', async () => {
  await render();
  await click('再看 3 条');
  const link = document.querySelector<HTMLAnchorElement>('.cu-story a')!;
  document.addEventListener('click', event => event.preventDefault(), { once: true });
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 640 });
  await act(async () => link.click());
  expect(window.history.state.catchupPosition).toMatchObject({ search: window.location.search, y: 640, href: link.href, top: 0, keyboard: true });
  expect(new URLSearchParams(window.location.search).get('cuLimit')).toBe('24');
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  await act(async () => root.unmount());
  root = createRoot(document.getElementById('root')!);
  await render({ index: undefined });
  expect(scroll).not.toHaveBeenCalled();
  await render();
  await afterHistoryLayout();
  expect(scroll).toHaveBeenCalledWith({ top: 640, behavior: 'instant' });
  expect(document.activeElement).toBe(document.querySelector('.cu-story a'));
  expect(document.querySelectorAll('.cu-story')).toHaveLength(15);
});


it.each([false, true])('shows one reviewed GTA VI dossier from an old link while preserving unrelated topics and evidence (English=%s)', async english => {
  const keys = ['grand-theft-auto-vi', 'gta-6', 'gta 6 all the major new details', 'twitch ceo says gta 6 multiplayer will', 'gta-online', 'unreviewed-same-name'];
  const gtaIndex: BriefSearchIndex = { ...index, entries: keys.map((titleKey, i) => ({ ...index.entries[i], editionId: `2026-11-0${i + 1}-daily`, entryId: `original-gta-${i}`, date: `2026-11-0${i + 1}`, titleKey, titleEn: 'Grand Theft Auto VI', titleZhCn: '侠盗猎车手VI', headline: english ? `Original headline ${i}` : `原始标题 ${i}`, summary: english ? `Original summary ${i}` : `原始摘要 ${i}`, factStatus: i === 3 ? 'unconfirmed' : 'media_report', section: i === 3 ? 'rumors' : 'news' })) };
  const before = structuredClone(gtaIndex);
  window.history.replaceState(null, '', '?catchup=1&cuDays=all&cuTopic=gta-6');
  await render({ english, index: gtaIndex });
  expect(topicField().dataset.topic).toBe('grand-theft-auto-vi');
  await browse();
  expect(option("grand-theft-auto-vi")?.getAttribute("aria-current")).toBe("true");
  expect(option("gta-6")).toBeNull();
  expect(document.querySelectorAll('.cu-story')).toHaveLength(4);
  expect(document.querySelector('.cu-results-heading h2')?.textContent).toBe(english ? 'Grand Theft Auto VI' : '侠盗猎车手VI');
  expect(document.querySelector('.cu-timeline')?.textContent).toContain(english ? 'Rumor / unconfirmed' : '传闻 / 未证实');
  expect(document.querySelector('.cu-timeline')?.textContent).toContain(english ? 'Media report' : '媒体报道');
  expect(document.querySelector('.cu-coverage')?.textContent).toContain(english ? 'Only reviewed topic aliases are grouped' : '仅合并已经核对的主题别名');
  const links = [...document.querySelectorAll<HTMLAnchorElement>('.cu-story h3 a')];
  expect(links).toHaveLength(4);
  links.forEach((link, i) => {
    const url = new URL(link.href);
    expect(url.searchParams.get('edition')).toBe(gtaIndex.entries[i].editionId);
    expect(url.hash).toBe(`#${gtaIndex.entries[i].entryId}`);
    expect(url.searchParams.get('lang')).toBe(english ? 'en' : null);
  });
  const copy = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: copy } });
  await click(english ? 'Copy link' : '复制链接');
  expect(new URL(copy.mock.calls[0][0]).searchParams.get('cuTopic')).toBe('grand-theft-auto-vi');
  expect(gtaIndex).toEqual(before);
});

it.each([false, true])('searches published Chinese and English topic names without changing selection or dates (English=%s)', async english => {
  await render({english});
  await browse();
  const search = topicField();
  const originalUrl = window.location.href;
  await fillTopic(" ＧＡＭＥ  a ");
  expect(document.querySelectorAll('[role="option"]')).toHaveLength(1);
  expect(option("a")).not.toBeNull();
  expect(window.location.href).toBe(originalUrl);
  expect(document.querySelectorAll(".cu-story")).toHaveLength(12);
  await act(async () => option("a")!.click());
  expect(search.value).toBe(english ? "Game A" : "游戏甲");
  const selectedUrl = window.location.href;
  await browse();
  await fillTopic("公司乙");
  expect(option("a")).toBeNull();
  expect(option("b")).not.toBeNull();
  expect(search.dataset.topic).toBe("a");
  expect(window.location.href).toBe(selectedUrl);
  await fillTopic("not-present");
  expect(document.querySelector("#cu-topic-matches")?.textContent).toContain("0");
  expect(search.getAttribute("aria-expanded")).toBe("false");
  expect(search.dataset.topic).toBe("a");
  await click(english ? "Clear search" : "清除搜索");
  expect(search.value).toBe("");
  expect(document.activeElement).toBe(search);
  expect(document.querySelectorAll('[role="option"]')).toHaveLength(2);
  expect(option("a")?.getAttribute("aria-current")).toBe("true");
});

it("supports an explicit recent-first view, preserving the window and canonical topic through copy and browser history", async () => {
  window.history.replaceState({ keep: true }, "", "?catchup=1&cuDays=all&cuTopic=b&q=private&month=2026-10");
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  await render();
  const dates = () => [...document.querySelectorAll(".cu-date time")].map(time => time.getAttribute("datetime"));
  const old = dates();
  expect(old[0]).toBe("2026-09-21");
  await click("最早在前");
  expect(dates()).toEqual([...old].reverse());
  expect(window.history.state.keep).toBe(true);
  await click("复制链接");
  const url = new URL(writeText.mock.calls[0][0]);
  expect(url.searchParams.get("cuTopic")).toBe("b");
  expect(url.searchParams.get("cuOrder")).toBe("latest");
  expect(url.searchParams.has("q")).toBe(false);
  expect(url.searchParams.has("month")).toBe(false);
  expect(window.location.search).toContain("q=private");
  await click("最新在前");
  expect(dates()).toEqual(old);
  await act(async () => {
    window.history.replaceState(null, "", url.search);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(dates()).toEqual([...old].reverse());
});

it("moves by keyboard from more stories to the first added headline and from a story to its chosen topic", async () => {
  await render();
  await click("再看 3 条");
  expect(document.activeElement).toBe(document.querySelectorAll(".cu-story h3 a")[12]);
  const topic = document.querySelectorAll<HTMLButtonElement>(".cu-story-meta button")[12];
  await act(async () => topic.click());
  expect(document.activeElement).toBe(document.getElementById("cu-results-title"));
  expect(document.activeElement?.textContent).toBe(topic.textContent);
  expect(document.querySelector(".cu-filters")?.hasAttribute("open")).toBe(false);
  const restored = new Promise<void>((resolve) => window.addEventListener("popstate", () => resolve(), { once: true }));
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  await click("返回列表");
  await act(async () => restored);
  await afterHistoryLayout();
  expect(document.querySelectorAll(".cu-story")).toHaveLength(15);
  expect(document.activeElement).toBe(document.querySelectorAll(".cu-story-meta button")[12]);
});

it("moves focus in the popup without committing ambiguous results, and respects native IME", async () => {
  await render();
  await browse();
  const field = topicField();
  await fillTopic("a");
  await key("Enter");
  expect(document.activeElement).toBe(field);
  expect(field.getAttribute("aria-activedescendant")).toBe("cu-option-0");
  expect(window.location.search).toBe("?catchup=1");
  await fillTopic("公司乙");
  await key("Escape", { isComposing: true });
  await key("Enter", { isComposing: true });
  await key("Enter", { keyCode: 229 });
  await act(async () => { field.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true })); });
  await key("Enter");
  expect(field.value).toBe("公司乙");
  expect(window.location.search).toBe("?catchup=1");
  await act(async () => { field.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true })); });
  await key("Enter");
  expect(document.activeElement?.textContent).toBe("公司乙");
  expect(window.location.search).toContain("cuTopic=b");
  await browse();
  await fillTopic("game");
  await key("Escape");
  expect(field.value).toBe("game");
  await key("Escape");
  expect(field.value).toBe("公司乙");
  expect(window.location.search).toContain("cuTopic=b");
});

it("keeps modified, auxiliary and cancelled original-source links from touching the current history entry", async () => {
  window.history.replaceState({ keep: true }, "", "?catchup=1");
  await render();
  const link = document.querySelector<HTMLAnchorElement>(".cu-story a")!;
  for (const args of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
    document.addEventListener("click", event => event.preventDefault(), { once: true });
    link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...args }));
  }
  link.addEventListener("click", event => event.preventDefault(), { once: true });
  link.click();
  expect(window.location.search).toBe("?catchup=1");
  expect(window.history.state).toEqual({ keep: true });
  expect(link.getAttribute("aria-label")).toContain(document.querySelector(".cu-story h3")?.textContent);
});

it("exposes invalid custom dates on deep links and offers the full window for a real topic outside the chosen dates", async () => {
  window.history.replaceState(null, "", "?catchup=1&cuTopic=b&cuDays=custom&cuFrom=2026-09-31&cuTo=2026-10-05");
  await render();
  expect(document.querySelector<HTMLDetailsElement>(".cu-filters")?.open).toBe(true);
  const start = document.querySelector<HTMLInputElement>(".cu-dates input")!;
  expect(start.value).toBe("");
  expect(start.getAttribute("aria-invalid")).toBe("true");
  expect(start.getAttribute("aria-describedby")).toBe("cu-range");
  expect(document.querySelector<HTMLButtonElement>(".cu-share button")?.disabled).toBe(true);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(start, "2026-10-01");
    start.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(start.getAttribute("aria-invalid")).toBe("false");
  expect(document.querySelectorAll(".cu-story")).toHaveLength(0);
  await click("查看全部 8 条");
  expect(document.querySelectorAll(".cu-story")).toHaveLength(8);
  expect(topicField().dataset.topic).toBe("b");
  expect(document.activeElement?.id).toBe("cu-results-title");
});

it("selects the manual fallback only after an explicit copy, and removes it when a retry succeeds", async () => {
  const writeText = vi.fn().mockRejectedValueOnce(new Error("Denied")).mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  await render();
  const button = document.querySelector<HTMLButtonElement>(".cu-share button")!;
  button.focus();
  await click("复制链接");
  const input = document.querySelector<HTMLInputElement>(".cu-share input")!;
  expect(document.activeElement).toBe(input);
  expect([input.selectionStart, input.selectionEnd]).toEqual([0, input.value.length]);
  await click("复制链接");
  expect(document.querySelector(".cu-share input")).toBeNull();
  expect(document.querySelector(".cu-share [role=status]")?.textContent).toBe("链接已复制");
});


it("preserves the source grade alongside a rumor label when the article belongs to the rumor desk", async () => {
  const report = { ...index.entries[1], factStatus: "media_report" as const, section: "rumors" as const };
  await render({ index: { ...index, entries: [report] } });
  expect(document.querySelector(".cu-story-meta")?.textContent).toContain("传闻 / 未证实 · 媒体报道");
  expect(document.querySelector(".cu-note")).toBeNull();
  expect(document.getElementById("cu-coverage-title")).not.toBeNull();
  await render({ index: { ...index, entries: [report, { ...index.entries[2], editionId: report.editionId }] } });
  expect(document.querySelector(".cu-range")?.textContent).toContain("2 条记录");
  expect(document.querySelector(".cu-sort")).toBeNull();
  expect(document.querySelector(".cu-note")?.textContent).toContain("来源期数1");
  expect(document.querySelector(".cu-note")?.textContent).toContain("传闻 / 未证实1");
});

it("opens the controls when the effective start supplied by the index is later than a linked end date", async () => {
  window.history.replaceState(null, "", "?catchup=1&cuTopic=b&cuDays=all&cuTo=1999-12-31");
  await render({ index: undefined });
  await render();
  expect(document.querySelector<HTMLDetailsElement>(".cu-filters")?.open).toBe(true);
  expect(document.querySelector(".cu-range")?.textContent).toContain("开始不能晚于结束");
  await click("全部收录");
  expect(document.querySelectorAll(".cu-story")).toHaveLength(8);
  expect(topicField().dataset.topic).toBe("b");
});

it("does not present an early edition omission as a platform or repeat a provisional headline warning", async () => {
  const entry = { ...index.entries[1], titleStatus: "provisional_translation" as const, headline: "《游戏甲（暂译）》",
    platforms: ["原始早报未单列"] };
  await render({ index: { ...index, entries: [entry] } });
  expect(document.querySelector(".cu-story-meta")?.textContent).not.toContain("暂译");
  expect(document.querySelector(".cu-story h3")?.textContent).toBe(entry.headline);
  await render({ english: true, index: { ...index, entries: [entry] } });
  expect(document.querySelector(".cu-issue")?.textContent).toBe("NO.001");
  await render({ english: true, index: { ...index, entries: [{ ...entry, platforms: ["PC", "PS5"] }] } });
  expect(document.querySelector(".cu-issue")?.textContent).toBe("NO.001 · PC / PS5");
});

it("retains pagination on an unchanged filter and refreshes a dated preset", async () => {
  const original = "?catchup=1&cuDays=all&cuLimit=24";
  window.history.replaceState({ readerOrigin: "day" }, "", original);
  await render();
  await click("全部收录");
  expect(document.querySelectorAll(".cu-story")).toHaveLength(16);
  expect(window.location.search).toBe(original);
  expect(window.history.state).toEqual({ readerOrigin: "day" });

  await act(async () => {
    window.history.replaceState(null, "", "?catchup=1&cuDays=7&cuTo=2026-09-21&cuLimit=24");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(document.querySelectorAll(".cu-story")).toHaveLength(1);
  expect(document.querySelector('.cu-presets [aria-pressed="true"]')?.textContent).toBe("自定义");
  expect([...document.querySelectorAll<HTMLInputElement>(".cu-dates input")].map(input => input.value))
    .toEqual(["2026-09-15", "2026-09-21"]);
  await click("近 7 天");
  expect(document.querySelector(".cu-range")?.textContent).toContain("2026-10-13 — 2026-10-19");
  expect(document.querySelectorAll(".cu-story")).toHaveLength(12);
  expect(document.querySelector(".cu-dates")).toBeNull();
});

it.each(["7", "30", "all"])("shows a shared %s snapshot as editable dates while keeping both bounds and the link stable", async days => {
  const original = `?catchup=1&cuDays=${days}&cuTo=2026-10-18&cuOrder=latest&cuLimit=24`;
  window.history.replaceState(null, "", original);
  await render({ english: true });
  expect(document.querySelector('.cu-presets [aria-pressed="true"]')?.textContent).toBe("Custom");
  const [start, end] = document.querySelectorAll<HTMLInputElement>(".cu-dates input");
  const from = days === "7" ? "2026-10-12" : days === "30" ? "2026-09-19" : "2026-09-21";
  expect([start.value, end.value]).toEqual([from, "2026-10-18"]);
  expect(window.location.search).toBe(original);
  const copy = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: copy } });
  await click("Copy link");
  const pinned = new URL(copy.mock.calls[0][0]).searchParams;
  expect([pinned.get("cuFrom"), pinned.get("cuTo")]).toEqual([from, "2026-10-18"]);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(end, "2026-10-19");
    end.dispatchEvent(new Event("change", { bubbles: true }));
  });
  const edited = new URLSearchParams(window.location.search);
  expect([edited.get("cuDays"), edited.get("cuFrom"), edited.get("cuTo")]).toEqual(["custom", from, "2026-10-19"]);
  expect(edited.get("cuOrder")).toBe("latest");
  expect(edited.has("cuLimit")).toBe(false);
  expect(document.querySelectorAll(".cu-story")).toHaveLength(12);
});

it("resets narrowed options when clearing an explicit topic without adding a history step", async () => {
  await render();
  const field = document.querySelector<HTMLInputElement>("#cu-topic-search")!;
  const push = vi.spyOn(window.history, "pushState");
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "公司乙");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  expect(field.dataset.topic).toBe("b");
  expect(field.getAttribute("aria-expanded")).toBe("false");
  await click("全部主题");
  expect(field.value).toBe("");
  expect(document.activeElement).toBe(document.querySelector("#cu-results-title"));
  await browse();
  expect(document.querySelectorAll('[role="option"]')).toHaveLength(2);
  expect(push).not.toHaveBeenCalled();
});

it("saves the reading row and open filters on departure without publishing an uncommitted search", async () => {
  const departureRef: { current: (() => void) | null } = { current: null };
  const original = "?catchup=1&cuDays=all&cuTopic=b&cuLimit=24&cuOrder=latest";
  window.history.replaceState({ readerOrigin: "from-archive" }, "", original);
  const before = window.scrollY;
  Object.defineProperty(window, "scrollY", { configurable: true, value: 550 });
  const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  let top = 200;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    return this.matches(".cu-story:nth-of-type(2)") ? new DOMRect(0, top, 360, 500) : new DOMRect();
  });
  try {
    await render({ departureRef });
    const details = document.querySelector<HTMLDetailsElement>(".cu-filters")!;
    await act(async () => {
      details.open = true;
      details.dispatchEvent(new Event("toggle"));
    });
    const field = document.querySelector<HTMLInputElement>("#cu-topic-search")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "unsent-topic");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    departureRef.current!();
    const saved = window.history.state;
    expect(saved.catchupPosition).toMatchObject({ search: original, open: true, top: 200, target: "article" });
    expect(saved.readerOrigin).toBe("from-archive");
    expect(JSON.stringify(saved)).not.toContain("unsent-topic");
    expect(window.location.search).toBe(original);
    await act(async () => root.render(null));
    expect(departureRef.current).toBeNull();
    top = 250;
    await render({ departureRef });
    await afterHistoryLayout();
    expect(document.querySelector<HTMLDetailsElement>(".cu-filters")?.open).toBe(true);
    expect(document.querySelector<HTMLInputElement>("#cu-topic-search")?.value).toBe("unsent-topic");
    expect(scroll).toHaveBeenCalledWith({ top: 600, behavior: "instant" });
  } finally {
    Object.defineProperty(window, "scrollY", { configurable: true, value: before });
  }
});

it("opens an in-page report only after recording the original link and bypasses modified visits", async () => {
  const onRead = vi.fn((event: React.MouseEvent<HTMLAnchorElement>) => {
    expect(window.history.state.catchupPosition.href).toBe(event.currentTarget.href);
    event.preventDefault();
  });
  await render({ onRead });
  const link = document.querySelector<HTMLAnchorElement>(".cu-story a")!;
  const href = link.href;
  expect(link.getAttribute("aria-haspopup")).toBe("dialog");
  expect(link.textContent).toBe(index.entries.find((entry) => "#" + entry.entryId === link.hash)?.headline);
  expect(link.getAttribute("aria-label")).toContain("报道与来源");
  expect(link.closest(".cu-story")?.querySelectorAll("a")).toHaveLength(1);
  expect(link.closest("h3")).toBeTruthy();
  for (const init of [{ ctrlKey: true }, { metaKey: true }, { button: 1 }, { shiftKey: true }, { altKey: true }]) {
    document.addEventListener("click", event => event.preventDefault(), { once: true });
    await act(async () => { link.dispatchEvent(new MouseEvent("click", { ...init, bubbles: true, cancelable: true })); });
  }
  expect(onRead).not.toHaveBeenCalled();
  await act(async () => link.click());
  expect(onRead).toHaveBeenCalledOnce();
  expect(link.href).toBe(href);
});

it("increments the daily reader return depth only for a deliberate list-to-topic visit", async () => {
  const origin = { depth: 1, url: "?q=Steam#archive" };
  window.history.replaceState({ readerOrigin: origin }, "", "?catchup=1");
  await render();
  await click("近 30 天");
  expect(window.history.state.readerOrigin).toEqual(origin);
  await act(async () => document.querySelector<HTMLButtonElement>(".cu-story-meta button")!.click());
  expect(window.history.state.readerOrigin).toEqual({ ...origin, depth: 2 });
  expect(window.history.state.catchupPosition.returnToList).toBe(true);
  await click("全部收录");
  expect(window.history.state.readerOrigin.depth).toBe(2);
});

it.each([false, true])("browses the full library in one bounded editable combobox (English=%s)", async english => {
  const entries = Array.from({ length: 1011 }, (_, i) => ({
    ...index.entries[1],
    titleKey: `topic-${i}`,
    entryId: `article-${i}`,
    titleEn: `Topic ${i}`,
    titleZhCn: `主题 ${i}`,
  }));
  await render({ english, index: { ...index, entries } });
  const field = topicField();
  const selected = () => document.getElementById(field.getAttribute("aria-activedescendant") ?? "");
  const list = document.getElementById(field.getAttribute("aria-controls")!)!;
  expect(field.role).toBe("combobox");
  expect(document.querySelector(".cu select")).toBeNull();
  expect(list.role).toBe("listbox");
  expect(list.hidden).toBe(true);
  expect(list.children).toHaveLength(0);
  await browse();
  expect(field.getAttribute("aria-expanded")).toBe("true");
  expect(field.getAttribute("aria-autocomplete")).toBe("list");
  expect(list.children.length).toBeLessThanOrEqual(64);
  expect(list.firstElementChild?.getAttribute("aria-setsize")).toBe("1011");
  expect(selected()).toBeNull();
  await key("ArrowUp");
  expect(selected()?.getAttribute("aria-posinset")).toBe("1011");
  expect(selected()?.getAttribute("aria-selected")).toBe("true");
  expect(document.activeElement).toBe(field);
  expect(list.children).toHaveLength(64);
  await key("ArrowUp");
  expect(selected()?.getAttribute("aria-posinset")).toBe("1010");
  await key("ArrowLeft");
  expect(selected()).toBeNull();
  await key("ArrowDown");
  expect(selected()?.getAttribute("aria-posinset")).toBe("1");
  await key("ArrowDown");
  const choice = selected()!.dataset.topic;
  expect(selected()?.getAttribute("aria-posinset")).toBe("2");
  expect(window.location.search).toBe("?catchup=1");
  await key("Enter");
  expect(field.dataset.topic).toBe(choice);
  expect(new URLSearchParams(window.location.search).get("cuTopic")).toBe(choice);
  expect(list.hidden).toBe(true);
  expect(list.children).toHaveLength(0);
  expect(document.activeElement).toBe(document.querySelector("#cu-results-title"));
});

it("preserves a draft on blur, cancels a zero-match search in one Escape and never chooses on Tab", async () => {
  await render();
  const field = topicField();
  const button = document.querySelector<HTMLButtonElement>(".cu-query button")!;
  await act(async () => button.click());
  expect(document.activeElement).toBe(field);
  expect(field.getAttribute("aria-expanded")).toBe("true");
  await fillTopic("game");
  await key("ArrowDown");
  await key("Tab");
  await act(async () => field.blur());
  expect(field.getAttribute("aria-expanded")).toBe("false");
  expect(field.hasAttribute("aria-activedescendant")).toBe(false);
  expect(field.value).toBe("game");
  await browse();
  expect(option("a")).not.toBeNull();
  await fillTopic("no-match");
  await key("Enter");
  expect(field.getAttribute("aria-expanded")).toBe("false");
  await key("Escape");
  expect(field.value).toBe("");
  expect(window.location.search).toBe("?catchup=1");
});

it("distinguishes identical labels using their own archived headlines without grouping them", async () => {
  const entries = [
    { ...index.entries[0], titleKey: "other", headline: "先前的另一款" },
    { ...index.entries[0], titleKey: "unrelated", headline: "同名但无关" },
    { ...index.entries[2], titleKey: "other", headline: "另一款的新报道" },
    index.entries[1],
  ];
  await render({ index: { ...index, entries } });
  await browse();
  expect(option("other")?.querySelector("time")?.dateTime).toBe(entries[2].date);
  expect(option("other")?.textContent).toContain("另一款的新报道");
  expect(option("unrelated")?.textContent).toContain("同名但无关");
  expect(option("a")?.querySelector("time")).toBeNull();
  await act(async () => option("unrelated")!.click());
  expect(new URLSearchParams(window.location.search).get("cuTopic")).toBe("unrelated");
  expect(document.querySelectorAll(".cu-story")).toHaveLength(0);
});

it("reselecting a current topic from the picker dismisses it without losing an expanded list", async () => {
  const original = "?catchup=1&cuDays=all&cuTopic=a&cuLimit=24";
  window.history.replaceState(null, "", original);
  await render({ index: { ...index, entries: index.entries.map(entry => ({ ...entry, titleKey: "a" })) } });
  await browse();
  await fillTopic("Game A");
  await key("Enter");
  expect(window.location.search).toBe(original);
  expect(topicField().getAttribute("aria-expanded")).toBe("false");
  expect(topicField().value).toBe(document.getElementById("cu-results-title")?.textContent);
  expect(document.querySelectorAll(".cu-story")).toHaveLength(16);
  expect(document.activeElement).toBe(document.querySelector("#cu-results-title"));
});
