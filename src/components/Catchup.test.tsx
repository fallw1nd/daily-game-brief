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
      <Catchup index={index} english={false} error={false} onRetry={() => {}} onClose={() => {}} {...props} />
    </StrictMode>
  ));
  await act(async () => {
    await vi.dynamicImportSettled();
  });
}
async function click(text:string) { const b=Array.from(document.querySelectorAll('button')).find(b=>b.textContent===text)!;expect(b).toBeTruthy();await act(async()=>b.click()); }
it('renders inclusive presets, oldest-first stories, pagination and original anchored links',async()=>{await render();expect(document.querySelector('.cu-range')?.textContent).toContain('2026-10-13 — 2026-10-19 · 15');expect(document.querySelectorAll('.cu-story')).toHaveLength(12);await click('再看 3 条');expect(document.querySelectorAll('.cu-story')).toHaveLength(15);await click('近 30 天');expect(document.querySelector('.cu-range')?.textContent).toContain('2026-09-20 — 2026-10-19 · 16');expect(document.querySelector('.cu-story h3')?.textContent).toBe('Headline 0');expect(document.querySelector('.cu-story a')?.getAttribute('href')).toContain('?view=reading&edition=edition-0#story-0');});
it('opens a topic dossier without confusing a company for a game and keeps media vs rumor labels',async()=>{await render();const select=document.querySelector('select')!;await act(async()=>{select.value='b';select.dispatchEvent(new Event('change',{bubbles:true}));});expect(document.querySelector('.cu-results-heading h2')?.textContent).toBe('公司乙');expect(document.querySelectorAll('.cu-story')).toHaveLength(7);expect(document.querySelector('.cu-timeline')?.textContent).toContain('媒体报道');await click('全部主题');expect(document.querySelector('.cu-timeline')?.textContent).toContain('传闻 / 未证实');});
it('validates custom dates and shows honest empty results',async()=>{await render();await click('自定义');const inputs=document.querySelectorAll('input');async function fill(i:number,value:string){await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(inputs[i],value);inputs[i].dispatchEvent(new Event('input',{bubbles:true}));inputs[i].dispatchEvent(new Event('change',{bubbles:true}));});}await fill(0,'2027-01-01');await fill(1,'2027-01-02');expect(document.querySelector('.cu-empty')?.textContent).toContain('不代表没有新消息');await fill(0,'2027-02-01');expect(document.querySelector('.cu-range')?.textContent).toContain('开始不能晚于结束');expect(document.querySelectorAll('.cu-story')).toHaveLength(0);});
it('fails safely and retries without substituting data',async()=>{const retry=vi.fn();await render({index:undefined,error:true,onRetry:retry});expect(document.querySelector('[role=alert]')?.textContent).toContain('日报仍可正常阅读');await click('重试');expect(retry).toHaveBeenCalledOnce();expect(document.querySelectorAll('.cu-story')).toHaveLength(0);});
it('supports English coverage and empty index',async()=>{await render({english:true,index:{schemaVersion:1,updatedAt:'',entries:[]}});expect(document.body.textContent).toContain('Coverage');expect(document.body.textContent).toContain('No indexed stories are available');expect(document.body.textContent).not.toContain('Invalid Date');});

it('keeps provisional naming separate from official event evidence', async()=>{ const provisional = {...index.entries[1], titleZhCn:'游戏甲（Game A，暂译）',titleStatus:'provisional_translation' as const,factStatus:'official' as const,section:'news' as const};await render({index:{...index,entries:[provisional]}});expect(document.querySelector('.cu-story-meta')?.textContent).toContain('暂译（非官方）');expect(document.querySelector('.cu-story-meta')?.textContent).toContain('官方消息');expect(document.querySelector('.cu-story-meta')?.textContent).not.toContain('传闻 / 未证实');await render({english:true,index:{...index,entries:[provisional]}});expect(document.querySelector('.cu-story-meta')?.textContent).not.toContain('暂译');});

it("keeps the live topic view free of snapshot and empty pin prompts", async () => {
  await render();
  expect(document.querySelector(".cu-back")?.textContent).toBe("回到日报");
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
  expect(document.querySelector('select')?.value).toBe('b');
  expect(document.querySelectorAll('.cu-story')).toHaveLength(8);
});

it('counts topics within the selected dates and shows unknown linked topics honestly', async () => {
  await render();
  expect(document.querySelector('option[value="b"]')?.textContent).toBe('公司乙 · 7');
  await click('全部收录');
  expect(document.querySelector('option[value="b"]')?.textContent).toBe('公司乙 · 8');
  await act(async () => {
    window.history.replaceState(null, '', '?catchup=1&cuTopic=missing');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  expect(document.querySelector('select')?.value).toBe('missing');
  expect(document.querySelector('.cu-results-heading h2')?.textContent).toBe('此主题未收录');
  expect(document.querySelectorAll('.cu-story')).toHaveLength(0);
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
  await click('复制链接');
  expect(document.querySelector<HTMLInputElement>('.cu-share input')?.value).toBe(url.href);
  await click('近 30 天');
  expect(document.querySelector('.cu-share input')).toBeNull();
  expect(document.querySelector('.cu-share [role=status]')?.textContent).toBe('');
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
  await new Promise(resolve => setTimeout(resolve, 60));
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
  expect(document.querySelector('select')?.value).toBe('grand-theft-auto-vi');
  expect(document.querySelector('option[value="gta-6"]')).toBeNull();
  expect(document.querySelectorAll('.cu-story')).toHaveLength(4);
  expect(document.querySelector('.cu-results-heading h2')?.textContent).toBe(english ? 'Grand Theft Auto VI' : '侠盗猎车手VI');
  expect(document.querySelector('.cu-timeline')?.textContent).toContain(english ? 'Rumor / unconfirmed' : '传闻 / 未证实');
  expect(document.querySelector('.cu-timeline')?.textContent).toContain(english ? 'Media report' : '媒体报道');
  expect(document.querySelector('.cu-coverage')?.textContent).toContain(english ? 'Only reviewed topic aliases are grouped' : '仅合并已经核对的主题别名');
  const links = [...document.querySelectorAll<HTMLAnchorElement>('.cu-story-links a')];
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
  const search = document.querySelector<HTMLInputElement>('#cu-topic-search')!;
  const fill = async (value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, value);
    search.dispatchEvent(new Event('input', {bubbles:true}));
  });
  const originalUrl = window.location.href;
  await fill(' ＧＡＭＥ  a ');
  expect(document.querySelectorAll('select option')).toHaveLength(2);
  expect(document.querySelector('option[value="a"]')).not.toBeNull();
  expect(window.location.href).toBe(originalUrl);
  expect(document.querySelectorAll('.cu-story')).toHaveLength(12);
  const select = document.querySelector('select')!;
  await act(async () => { select.value='a'; select.dispatchEvent(new Event('change',{bubbles:true})); });
  const selectedUrl = window.location.href;
  await fill('公司乙');
  expect(document.querySelector('option[value="a"]')).not.toBeNull();
  expect(document.querySelector('option[value="b"]')).not.toBeNull();
  expect(select.value).toBe('a');
  expect(window.location.href).toBe(selectedUrl);
  await fill('not-present');
  expect(document.querySelector('#cu-topic-matches')?.textContent).toContain('0');
  expect(select.value).toBe('a');
  await click(english ? 'Clear search' : '清除搜索');
  expect(search.value).toBe('');
  expect(document.activeElement).toBe(search);
  expect(document.querySelectorAll('select option')).toHaveLength(3);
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
  expect(document.activeElement).toBe(document.querySelectorAll(".cu-story h3")[12]);
  const topic = document.querySelectorAll<HTMLButtonElement>(".cu-story-meta button")[12];
  await act(async () => topic.click());
  expect(document.activeElement).toBe(document.getElementById("cu-results-title"));
  expect(document.activeElement?.textContent).toBe(topic.textContent);
  await click("全部主题");
  expect(document.activeElement).toBe(document.getElementById("cu-topic-search"));
});

it("accepts only an explicit unique match on Enter and respects IME composition", async () => {
  await render();
  const field = document.querySelector<HTMLInputElement>("#cu-topic-search")!;
  const key = async (key: string, isComposing = false) => act(async () => {
    field.dispatchEvent(new KeyboardEvent("keydown", { key, isComposing, bubbles: true, cancelable: true }));
  });
  const fill = async (value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await fill("a");
  await key("Enter");
  expect(document.activeElement).toBe(document.querySelector("#cu-topic-choice"));
  expect(window.location.search).toBe("?catchup=1");
  field.focus();
  await fill("公司乙");
  await key("Escape", true);
  await key("Enter", true);
  expect(field.value).toBe("公司乙");
  expect(window.location.search).toBe("?catchup=1");
  await key("Enter");
  expect(document.activeElement?.textContent).toBe("公司乙");
  expect(window.location.search).toContain("cuTopic=b");
  field.focus();
  await key("Escape");
  expect(field.value).toBe("");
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
  expect(document.querySelector("select")?.value).toBe("b");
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
  expect(document.querySelector(".cu-note dl > div:nth-child(2) dd")?.textContent).toBe("1");
});

it("opens the controls when the effective start supplied by the index is later than a linked end date", async () => {
  window.history.replaceState(null, "", "?catchup=1&cuTopic=b&cuDays=all&cuTo=1999-12-31");
  await render({ index: undefined });
  await render();
  expect(document.querySelector<HTMLDetailsElement>(".cu-filters")?.open).toBe(true);
  expect(document.querySelector(".cu-range")?.textContent).toContain("开始不能晚于结束");
  await click("全部收录");
  expect(document.querySelectorAll(".cu-story")).toHaveLength(8);
  expect(document.querySelector("select")?.value).toBe("b");
});

it("does not present an early edition omission as a platform or repeat a provisional headline warning", async () => {
  const entry = { ...index.entries[1], titleStatus: "provisional_translation" as const, headline: "《游戏甲（暂译）》",
    platforms: ["原始早报未单列"] };
  await render({ index: { ...index, entries: [entry] } });
  expect(document.querySelector(".cu-story-meta")?.textContent).not.toContain("暂译");
  expect(document.querySelector(".cu-story h3")?.textContent).toBe(entry.headline);
  await render({ english: true, index: { ...index, entries: [entry] } });
  expect(document.querySelector(".cu-story-links small")?.textContent).toBe("NO.001");
  await render({ english: true, index: { ...index, entries: [{ ...entry, platforms: ["PC", "PS5"] }] } });
  expect(document.querySelector(".cu-story-links small")?.textContent).toBe("NO.001 · PC / PS5");
});
