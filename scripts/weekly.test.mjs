import { describe, expect, it, vi } from "vitest";
import { splitNews } from "./lib/archive-news.mjs";
import { maxInputBytes, modelPacket, offsetDay, weeklyMaterial, weeklyWindow } from "./lib/weekly-material.mjs";
import { compileWeekly, extractWeekly } from "./lib/weekly-edition.mjs";
import { generateWeeklyAI } from "./lib/weekly-ai.mjs";

const end = "2026-12-13";
const archive = (edit = editions => editions) => {
  const editions = edit(Array.from({ length: 9 }, (_, index) => {
    const day = offsetDay(end, 1 - index);
    const id = "e" + index;
    return {
      date: day, id: day + "-daily", leadEntryId: id, entries: [{
        id, title: { title_key: "game-" + id, title_zh_cn: "游戏" + id },
        section: "news", fact_status: "media_report", time_status: "verified", beijingTime: day + " 09:02",
        headline: "《游戏" + id + "》发布新消息",
        summary: index === 1 ? "团队计划于12月17日举办发布会。" : "团队已经公布主机版实机演示和定价。",
        sources: [{ url: "https://news.example/item/" + id, label: "媒体", kind: "secondary" }],
      }],
    };
  }));
  return {
    latest: editions[0].date, revision: "r1",
    async *stories({ asOf }) {
      for (const edition of editions) if (edition.date <= asOf) yield* splitNews(edition);
    },
  };
};
const base = (previous, edit) => weeklyMaterial(archive(edit), end, previous);
const prior = {
  end: "2026-12-06", forecasts: [
    { id: "p1", refs: ["old"], subject: "游戏e2", claim: "主机版定价会在下周公开。", check: "查定价。" },
  ], sources: { old: { topic: "game-e2", links: [{ url: "https://news.example/previous" }] } },
};
const draft = () => ({
  highlights: [{ title: "《游戏e1》公布发布会日期", body: "团队计划于12月17日举办发布会。", unknown: "节目单尚未公布。", refs: ["e1"] }],
  schedule: [{ date: "2026-12-17", title: "《游戏e1》举办发布会", ref: "e1" }],
  forecasts: [{
    subject: "游戏e1", claim: "发布会上有望公布主机版定价。", confidence: "低",
    why: "团队已经确定举办发布会，尚未透露议程。", change: "发布会延期。", check: "核对节目记录及公告。", refs: ["e1"],
  }], reviews: [], excerpts: [{ ref: "e1", quote: "计划于12月17日举办发布会" }],
});
const compile = (material, content) => compileWeekly(material, content, { mode: "ai" });
const answer = (overrides = {}) => ({
  id: "p1", verdict: "验证", reason: "团队公布了定价。", refs: ["e2"],
  quote: "已经公布主机版实机演示和定价", ...overrides,
});

describe("weekly source selection", () => {
  it("uses the last completed Shanghai edition week, including year boundaries", () => {
    expect(weeklyWindow("2027-01-04")).toEqual({ start: "2026-12-28", end: "2027-01-03", until: "2027-01-10" });
    expect(weeklyWindow(end).end).toBe(end);
    for (const invalid of ["2026-12-12", "2026-12-20", "2026-02-29", "../2026-12-13"]) {
      expect(() => weeklyWindow(end, invalid)).toThrow();
    }
  });

  it("excludes future editions, gates incomplete weeks and rejects ambiguous cross-edition IDs", async () => {
    const material = await base();
    expect(material.current).toHaveLength(7);
    expect(material.rows.has("e0")).toBe(false);
    expect(material.rows.get("e8").via).not.toBe("week");
    await expect(base(null, days => days.filter(day => day.date !== "2026-12-09"))).rejects.toThrow(/Incomplete week.*12-09/);
    await expect(base(null, days => { days[5].entries[0].id = "e3"; return days; })).rejects.toThrow("Ambiguous");
    await expect(base({ ...prior, end })).rejects.toThrow("not adjacent");
  });

  it("uses opaque, normalized source identifiers and excludes raw links, images and instructions from metadata", async () => {
    const material = await base(prior, days => {
      days[2].entries[0].sources[0].url = "https://news.example/item/e1?utm_source=feed#later";
      days[3].entries[0].summary += " https://private.example/secret";
      return days;
    });
    const packet = modelPacket(material);
    expect(packet.pending[0].topics).toEqual(["game-e2"]);
    expect(packet.reports[0].evidence).toEqual(packet.reports[1].evidence);
    expect(packet.reports[0].dates).toEqual(["2026-12-17"]);
    expect(packet.reports[0].lead).toBe(true);
    expect(JSON.stringify(packet)).not.toMatch(/private\.example|https:|sources|image|utm_source/);
    expect(Buffer.byteLength(JSON.stringify(packet))).toBeLessThanOrEqual(maxInputBytes);
    const onlyWeek = { ...packet, reports: packet.reports.filter(r => r.day >= packet.start) };
    const bytes = Buffer.byteLength(JSON.stringify(onlyWeek));
    expect(modelPacket(material, bytes)).toEqual(onlyWeek);
    expect(() => modelPacket(material, bytes - 1)).toThrow("exceeds the budget");
  });

  it("does not manufacture predictions or selectively count only admitted evidence", async () => {
    const data = await base(undefined, days => {
      days[3].entries[0].sources = [{ url: "javascript:alert(1)" }];
      days[4].entries[0].sources = [{ url: "https://user:password@news.example/" }];
      days[5].entries[0].sources[0].kind = "discovery";
      return days;
    });
    const result = compileWeekly(data, extractWeekly(data), { mode: "extract" });
    expect(result.forecasts).toEqual([]);
    expect(result.storyCount).toBe(7);
    expect(Object.keys(result.sources)).not.toContain("e5");
    expect(modelPacket(data).reports.some(r => r.ref === "e3" || r.ref === "e4")).toBe(false);
    expect(modelPacket(data).reports.find(r => r.ref === "e5").grade).toBe("unconfirmed");
  });

  it("omits a withdrawn appointment even when the follow-up omits the old date", async () => {
    const data = await base(undefined, days => {
      days[8].entries[0].headline = "《游戏e1》发布会定于12月17日举行";
      days[8].entries[0].title.title_key = "game-e1";
      days[1].entries[0].headline = "《游戏e1》发布会延期";
      days[1].entries[0].summary = "团队将在稍后公布新日期。";
      return days;
    });
    expect(data.rows.get("e8").dates).toContain("2026-12-17");
    expect(extractWeekly(data).schedule).toEqual([]);
    const content = draft();
    content.schedule[0].ref = "e8";
    content.highlights[0].body = "团队宣布延期。";
    expect(() => compile(data, content)).toThrow("schedule date");
  });
});

describe("weekly editorial validation", () => {
  it.each([
    ["unseen ID", d => { d.highlights[0].refs = ["e0"]; }],
    ["old news alone", d => { d.highlights[0].refs = ["e8"]; }],
    ["repeated ID", d => { d.highlights[0].refs = ["e1", "e1"]; }],
    ["duplicate highlights", d => { d.highlights.push(d.highlights[0]); }],
    ["new figure from edition date", d => { d.highlights[0].body = "售出13万套。"; }],
    ["made-up month and day assembled from real digits", d => { d.highlights[0].body = "定于 12 月 12 日举行。"; }],
    ["invented number in reason", d => { d.forecasts[0].why = "新增528万玩家。"; }],
    ["promotional copy", d => { d.highlights[0].body = "总而言之，值得期待。"; }],
    ["HTML", d => { d.highlights[0].body = "<script>alert(1)</script>"; }],
    ["self-supplied link", d => { d.highlights[0].unknown = "https://attacker.test/"; }],
    ["unsupported appointment", d => { d.schedule[0].date = "2026-12-18"; }],
    ["duplicate appointment", d => { d.schedule.push(d.schedule[0]); }],
    ["a plan copied as a prediction", d => { d.forecasts[0].claim = d.schedule[0].title + "。"; }],
    ["repeated claim", d => { d.forecasts.push(d.forecasts[0]); }],
    ["no falsification condition", d => { d.forecasts[0].check = ""; }],
    ["overconfidence", d => { d.forecasts[0].confidence = "高"; }],
    ["old prediction evidence", d => { d.forecasts[0].refs = ["e8"]; }],
    ["model-supplied coverage metric", d => { d.forecasts[0].direction = "up"; }],
    ["unrelated review", d => { d.reviews.push(answer()); }],
  ])("blocks %s", async (_, change) => {
    const content = draft();
    change(content);
    const data = await base();
    expect(() => compile(data, content)).toThrow();
  });

  it("rejects invented refs outside the actual transmitted packet even if the ID exists locally", async () => {
    const data = await base();
    expect(() => compileWeekly(data, draft(), { mode: "ai", allowedRefs: ["e2"] })).toThrow("citation");
  });

  it.each(["12万份", "12%", "12亿美元"])("does not reinterpret a date as %s", async amount => {
    const content = draft();
    content.highlights[0].body = "销量达到" + amount + "。";
    const data = await base();
    expect(() => compile(data, content)).toThrow("Unsupported quantity");
  });

  it("allows a marked uncertainty alongside evidence but never uses it for a forecast", async () => {
    const data = await base(null, days => { days[2].entries[0].section = "rumors"; return days; });
    const content = draft();
    content.highlights[0].refs.push("e2");
    expect(() => compile(data, content)).toThrow("Unmarked");
    content.highlights[0].body += "有关定价的传闻未获确认。";
    expect(compile(data, content).sources.e2.rumor).toBe(true);
    content.forecasts[0].refs.push("e2");
    expect(() => compile(data, content)).toThrow("reliable");
  });

  it("does not turn a hearing month or a cancelled date into a timetable", async () => {
    const data = await base(null, days => {
      days[1].entries[0].summary = "诉讼最早于2027年5月开庭，原定12月17日的听证已取消。";
      return days;
    });
    expect(data.rows.get("e1").dates).toEqual([]);
  });

  it("distinguishes a scheduled hearing from a scheduled verdict", async () => {
    const legal = action => base(null, days => {
      const item = days[1].entries[0];
      item.headline = "两家游戏公司的诉讼有新进展";
      item.summary = "法院定于12月17日" + action + "。";
      return days;
    });
    const content = draft();
    content.highlights = [{ title: "诉讼有新进展", body: "法院公布排期。", unknown: "", refs: ["e1"] }];
    content.schedule[0].title = "法院宣判";
    const hearing = await legal("开庭");
    expect(() => compile(hearing, content)).toThrow("verdict date");
    const decision = await legal("开庭并宣判");
    expect(compile(decision, content).schedule).toHaveLength(1);
    content.schedule[0].title = "法院开庭";
    content.forecasts[0].claim = "下周将公布判决。";
    expect(() => compile(hearing, content)).toThrow("verdict date");
  });
});

describe("follow-up evidence", () => {
  it("rejects a repeated URL with tracking parameters as the only new evidence", async () => {
    const material = await base(prior, days => {
      days[2].entries[0].sources[0].url = "https://news.example/previous?utm_source=again#republished";
      return days;
    });
    expect(() => compile(material, { ...draft(), reviews: [answer()] })).toThrow("supporting quote");
  });

  it("defaults to undecided and only accepts a quote from the actual follow-up week and topic", async () => {
    const material = await base(prior);
    expect(compile(material, draft()).reviews[0].verdict).toBe("尚无法判断");
    const input = draft();
    input.reviews = [answer()];
    expect(compile(material, input).reviews[0]).toMatchObject({ verdict: "验证", previousEnd: prior.end, quote: answer().quote });
    for (const overrides of [{ quote: "完全杜撰的引文" }, { refs: ["e8"] }, { refs: ["e3"] }, { refs: [] }]) {
      input.reviews = [answer(overrides)];
      expect(() => compile(material, input)).toThrow();
    }
    input.reviews = [answer({ verdict: "尚无法判断", quote: "", refs: [], reason: "本周没有结果。" })];
    expect(compile(material, input).reviews[0]).not.toHaveProperty("quote");
  });

  it.each([
    ["a future plan", { summary: "团队计划明天公开主机版的定价。" }, "公开主机版的定价"],
    ["a promised reveal", { summary: "节目将公开主机版的定价。" }, "公开主机版的定价"],
    ["a date after the cutoff", { headline: "免费更新消息：12月17日上线" }, "免费更新消息：12月17日上线"],
    ["a date after reporting but before the cutoff", { headline: "主机版12月13日上线" }, "主机版12月13日上线"],
    ["an older event", { summary: "主机版已于12月5日上市。" }, "已于12月5日上市"],
    ["a caveat after the quote", { summary: "团队已经公布主机版实机演示和定价的消息尚未证实。" }, answer().quote],
    ["an old story carried in on Monday", { beijingTime: "2026-12-06 21:20" }, answer().quote],
    ["a missing date", { beijingTime: "" }, answer().quote],
    ["a source without verified time", { time_status: "uncertain" }, answer().quote],
    ["a rumor", { fact_status: "unconfirmed" }, answer().quote],
  ])("does not grade on %s", async (_, changes, quote) => {
    const material = await base(prior, days => {
      Object.assign(days[2].entries[0], changes);
      return days;
    });
    expect(() => compile(material, { ...draft(), reviews: [answer({ quote })] })).toThrow("supporting quote");
  });

  it("allows a completed event beside a separate sentence about an upcoming date", async () => {
    const data = await base(prior, days => {
      days[2].entries[0].summary = "团队已于12月11日公开主机版定价。试玩版将于12月19日上线。";
      return days;
    });
    const reviews = [answer({ quote: "已于12月11日公开主机版定价" })];
    expect(compile(data, { ...draft(), reviews }).reviews[0].verdict).toBe("验证");
  });

  it("computes the coverage verdict from the complete week rather than a submitted verdict", async () => {
    const claim = { ...prior.forecasts[0], measure: { topic: "game-e2", direction: "up", hits: 1, total: 10 } };
    const source = { ...prior, forecasts: [claim] };
    const data = await base(source);
    const result = compileWeekly(data, draft(), { mode: "pilot" });
    expect(result.reviews[0]).toMatchObject({ verdict: "验证", refs: ["e2"] });
    expect(result.reviews[0].reason).toContain("1/7");
    claim.measure.direction = "down";
    expect(compileWeekly(data, draft(), { mode: "pilot" }).reviews[0].verdict).toBe("证伪");
    expect(() => compileWeekly(data, { ...draft(), reviews: [answer()] }, { mode: "pilot" })).toThrow("review target");
  });
});

describe("Responses API adapter with in-memory transport", () => {
  const mock = transport => ({ apiKey: "test-key-never-sent", model: "fixture-model", transport });
  const response = content => Response.json({
    status: "completed", usage: { input_tokens: 12, output_tokens: 34 },
    output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(content) }] }],
  });

  it.each([
    ["multiple leads", d => d.highlights.push({ ...d.highlights[0], title: "发布会的其他安排" }), /one lead/],
    ["a second forecast", d => d.forecasts.push({ ...d.forecasts[0], claim: "可能会公布新增职业。" }), /one forecast/],
    ["a paraphrased appointment", d => { d.forecasts[0].claim = "《游戏e1》将于 12 月 17 日如期举办发布会。"; }, /announced event/],
    ["an unrelated forecast", d => {
      d.forecasts[0].refs = ["e2"];
      d.excerpts.push({ ref: "e2", quote: "公布主机版实机演示" });
    }, /unrelated/],
    ["an unrelated schedule", d => {
      d.forecasts = [];
      d.highlights = [{ title: "团队公布实机", body: "主机版实机演示已公开。", unknown: "", refs: ["e2"] }];
      d.excerpts.push({ ref: "e2", quote: "公布主机版实机演示" });
    }, /unrelated/],
  ])("rejects %s before accepting a newly generated outlook", async (_, edit, error) => {
    const content = draft();
    edit(content);
    const send = vi.fn(async () => response(content));
    await expect(generateWeeklyAI(await base(), mock(send))).rejects.toThrow(error);
    expect(send).toHaveBeenCalledOnce();
  });

  it("allows a known date and unresolved question without forcing an AI prediction", async () => {
    const content = { ...draft(), forecasts: [] };
    const { issue } = await generateWeeklyAI(await base(), mock(async () => response(content)));
    expect(issue.forecasts).toEqual([]);
    expect(issue.highlights[0].unknown).toBe("节目单尚未公布。");
    expect(issue.schedule[0].date).toBe("2026-12-17");
  });

  it("sends a single bounded request to a fixed endpoint and binds each excerpt to its cited story", async () => {
    const send = vi.fn(async () => response(draft()));
    const material = await base();
    const { issue, inputTokens, outputTokens } = await generateWeeklyAI(material, mock(send));
    expect(send).toHaveBeenCalledOnce();
    const [url, options] = send.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/responses");
    expect(options.redirect).toBe("error");
    expect(options.signal).toBeDefined();
    const request = JSON.parse(options.body);
    expect(request).toMatchObject({ model: "fixture-model", store: false, max_output_tokens: 4800 });
    expect(request.tools).toBeUndefined();
    expect(request.text.format).toMatchObject({ type: "json_schema", strict: true });
    expect(request.input).toBe(JSON.stringify(modelPacket(material)));
    expect(options.body).not.toContain("test-key-never-sent");
    expect(JSON.stringify(issue)).not.toMatch(/test-key|fixture-model|Bearer /);
    expect(issue.sources.e1.excerpt).toBe(draft().excerpts[0].quote);
    expect([inputTokens, outputTokens]).toEqual([12, 34]);
  });

  it("fails before transport for missing credentials or a missing model", async () => {
    const send = vi.fn();
    const material = await base();
    await expect(generateWeeklyAI(material, { ...mock(send), apiKey: "" })).rejects.toThrow("OPENAI_API_KEY");
    await expect(generateWeeklyAI(material, { ...mock(send), model: "" })).rejects.toThrow("WEEKLY_OPENAI_MODEL");
    expect(send).not.toHaveBeenCalled();
  });

  it("accepts an entire issue with a forecast, review and exact excerpts in a simulated response", async () => {
    const material = await base(prior);
    const send = vi.fn(async (_, options) => {
      const packet = JSON.parse(JSON.parse(options.body).input);
      const excerpts = ["e1", "e2"].map(ref => ({ ref, quote: packet.reports.find(r => r.ref === ref).summary }));
      return response({ ...draft(), excerpts, reviews: [answer()] });
    });
    const { issue } = await generateWeeklyAI(material, mock(send));
    expect(send).toHaveBeenCalledOnce();
    expect(issue.forecasts[0]).toMatchObject(draft().forecasts[0]);
    expect(issue.highlights).toEqual(draft().highlights);
    expect(issue.schedule).toEqual(draft().schedule);
    expect(issue.reviews[0]).toMatchObject(answer());
    for (const [ref, source] of Object.entries(issue.sources)) expect(source.excerpt).toEqual(material.rows.get(ref).summary);
  });

  it.each([
    ["timeout", () => { throw new Error("test-key-never-sent"); }, "timed out"],
    ["service error", () => new Response("secret details", { status: 429 }), "HTTP 429"],
    ["bad JSON", () => new Response("broken"), "malformed"],
    ["truncation", () => Response.json({ status: "incomplete", output: [] }), "Incomplete"],
    ["refusal", () => Response.json({ status: "completed", output: [{ type: "message", content: [{ type: "refusal" }] }] }), "refused"],
    ["fabricated excerpt", () => response({ ...draft(), excerpts: [{ ref: "e1", quote: "跟原报道无关的文字" }] }), "excerpt"],
    ["missing excerpt", () => response({ ...draft(), excerpts: [] }), "excerpts"],
    ["wrong source", () => response({ ...draft(), excerpts: [{ ref: "e4", quote: draft().excerpts[0].quote }] }), "excerpt"],
  ])("fails closed on %s without automatic retries or leaking request secrets", async (_, factory, error) => {
    const send = vi.fn(factory);
    const material = await base();
    const outcome = await generateWeeklyAI(material, mock(send)).catch(e => e.message);
    expect(outcome).toContain(error);
    expect(outcome).not.toMatch(/test-key-never-sent|secret details/);
    expect(send).toHaveBeenCalledOnce();
  });
});
