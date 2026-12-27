import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { planCurrentTitleCorrection } from "./apply-current-title-correction.mjs";
import { generatedEditorialAlt } from "./lib/media-alt.mjs";
import { factsDigest } from "./lib/locale-digest.mjs";
import { validateEnglishOverlay } from "./lib/locale-overlay.mjs";

const json = path => JSON.parse(readFileSync("public/data/" + path, "utf8"));
function fixture() {
  const canonical = json("archive/2026/10/2026-10-18-daily.json");
  const overlay = json("locales/en/archive/2026/10/2026-10-18-daily.json");
  const entry = canonical.entries.find(e => e.id === canonical.leadEntryId);
  const old = "旧示例译名", next = "新示例译名";
  entry.title.title_zh_cn = old;
  entry.title.title_zh_status = "common_translation";
  entry.headline = `《${old}》：《${next}》公布新消息`;
  entry.summary = `《${old}》公布新消息。`;
  // Include a real generated caption and a human-authored one.
  const asset = entry.images.find(a => a.kind === "editorial");
  asset.alt = generatedEditorialAlt(entry);
  entry.images.push({ ...asset, alt: "不应修改的手写说明" });
  canonical.archiveTitle = `日报｜《${old}》：《${next}》公布新消息`;
  const manifest = json("manifest.json");
  manifest.latest = canonical.id;
  manifest.editions.find(e => e.id === canonical.id).archiveTitle = canonical.archiveTitle;
  const registry = { updatedAt: "2026-10-01", translations: { "example": {
    titleZhCn: old, titleZhStatus: "common_translation", titleEnAliases: [entry.title.title_en], evidence: { kind: "user_provided" }
  }, "unrelated": { titleZhCn: "其他" } } };
  const request = { schemaVersion: 1, kind: "title_correction", editionId: canonical.id, issueNumber: canonical.issueNumber,
    entryId: entry.id, registryKey:"example", expectedArchiveBlobSha:"a".repeat(40), expectedRegistryBlobSha:"b".repeat(40),
    expectedTitleZhCn:old, titleZhCn:next, sourceUrl:"https://publisher.example/game", sourceExcerpt:"官方简中新示例译名", approvalNote:"用户批准当前期及后续", updatedAt:"2026-12-27T14:00:00Z" };
  return { request, canonical, latest:structuredClone(canonical), manifest, registry, overlay, archiveBlobSha:"a".repeat(40), registryBlobSha:"b".repeat(40) };
}
describe("explicit latest-issue-only title correction", () => {
  it("updates only the bound name, generated alt and archive heading; preserves all facts, older manifest rows and English", () => {
    const input=fixture(), before=structuredClone(input), output=planCurrentTitleCorrection(input);
    const corrected=output.canonical.entries.find(e=>e.id===input.request.entryId);
    expect(corrected.headline).toBe("《新示例译名》公布新消息");
    expect(corrected.summary).toBe("《新示例译名》公布新消息。");
    expect(corrected.title.title_zh_cn).toBe("新示例译名");
    expect(corrected.title.title_zh_status).toBe("official_simplified");
    expect(corrected.images[0].alt).toBe(generatedEditorialAlt(corrected));
    expect(corrected.images.at(-1).alt).toBe("不应修改的手写说明");
    expect(output.canonical.archiveTitle).toBe("日报｜《新示例译名》公布新消息");
    expect(output.manifest.editions.filter(e=>e.id!==input.canonical.id)).toEqual(input.manifest.editions.filter(e=>e.id!==input.canonical.id));
    expect(output.canonical.entries.filter(e=>e.id!==corrected.id)).toEqual(input.canonical.entries.filter(e=>e.id!==corrected.id));
    expect(output.canonical.upcoming).toEqual(input.canonical.upcoming);
    expect(output.registry.translations["example"].evidence.kind).toBe("user_provided");
    expect(output.registry.translations["unrelated"]).toEqual(input.registry.translations["unrelated"]);
    expect(factsDigest(output.canonical)).toBe(factsDigest(input.canonical));
    expect(validateEnglishOverlay(output.canonical,input.overlay).valid).toBe(true);
    expect(input).toEqual(before);
  });
  it.each([
    ["non-current edition", x=>x.manifest.latest="2026-10-19-daily"],
    ["stale archive hash", x=>x.request.expectedArchiveBlobSha="c".repeat(40)],
    ["stale registry hash", x=>x.request.expectedRegistryBlobSha="c".repeat(40)],
    ["wrong subject", x=>x.registry.translations.example.titleEnAliases=["Different game"]],
    ["wrong issue", x=>x.request.issueNumber+=1],
    ["missing approval", x=>x.request.approvalNote=""],
    ["additional rewrite fields", x=>x.request.replaceAll=true],
    ["unbound earlier source text", x=>{x.canonical.sourceReport.note="旧示例译名"; x.latest=structuredClone(x.canonical)}],
    ["latest divergence", x=>x.latest.archiveTitle="different"],
  ])("rejects %s", (_name, mutate) => {
    const input=fixture(); mutate(input); const before=structuredClone(input);
    expect(()=>planCurrentTitleCorrection(input)).toThrow();
    expect(input).toEqual(before);
  });
});
