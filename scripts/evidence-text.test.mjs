import { describe, expect, it } from "vitest";
import { evidenceText } from "./lib/evidence-text.mjs";

const source = "https://automaton-media.com/articles/interviewsjp/example/";
const candidate = { subjectKey: "sample game" };
const paragraphs = '<p>Sample Game is a tactical game. This is an interview about its design and development.</p>';
const render = (html, url = source) => evidenceText(html, candidate, { description: "Sample Game interview" }, url);
const disclosure = "Source disclosure (AUTOMATON): Sponsored Content";

describe("source-specific explicit sponsorship disclosure in bounded article evidence", () => {
  it("retains the short visible badge immediately after the article heading", () => {
    const result = render('<div><h1 class="headline">Sample Game interview</h1>\n\n<h2 class="badge">Sponsored Content</h2></div>' + paragraphs);
    expect(result.split("\n")[0]).toBe(disclosure);
    expect(result).toContain("tactical game");
  });
  it("does not make a disclosure-only page into opened factual evidence", () => {
    expect(evidenceText('<h1>Short</h1><h2>Sponsored Content</h2>', candidate, { description: "" }, source)).toBe("");
  });
  it("does not invent sponsorship in an ordinary interview or quoted body phrase", () => {
    expect(render('<h1>Sample Game interview</h1><p>Sponsored Content</p>' + paragraphs)).not.toContain(disclosure);
    expect(render('<h1>Sample Game interview</h1>' + paragraphs + '<h2>Sponsored Content</h2>')).not.toContain(disclosure);
  });
  it("does not treat removed footer, script, nav or another publisher badge as this source disclosure", () => {
    expect(render('<h1>Sample Game interview</h1><footer><h2>Sponsored Content</h2></footer>' + paragraphs)).not.toContain(disclosure);
    expect(render('<script>let a="<h1>Sample Game</h1><h2>Sponsored Content</h2>"</script><h1>Sample Game interview</h1>' + paragraphs)).not.toContain(disclosure);
    expect(render('<nav><h1>Sample Game</h1><h2>Sponsored Content</h2></nav><h1>Sample Game interview</h1>' + paragraphs)).not.toContain(disclosure);
    expect(render('<h1>Sample Game</h1><h2>Sponsored Content</h2>' + paragraphs, "https://publisher.example/release")).not.toContain(disclosure);
  });
});
