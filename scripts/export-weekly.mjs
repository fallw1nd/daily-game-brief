import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "vite";

// Portable review copy. Use the reader itself and its verified local images.
// Only deliberate source/daily links should ever leave the file.
async function issues(directory) {
  try {
    return (await readdir(directory)).filter(name => /^\d{4}-\d{2}-\d{2}\.json$/.test(name))
      .sort().map(name => resolve(directory, name));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}
const files = await issues("src/generated/weekly/editions");
if (!files.length) throw new Error("No weekly issues to export");
const covers = Object.create(null);
for (const file of files) {
  const issue = JSON.parse(await readFile(file, "utf8"));
  for (const image of [issue.image, ...issue.highlights.map(h => h.image)]) {
    if (!image || covers[image.url]) continue;
    const match = image.url.match(/^media\/briefs\/[\w/-]+\.(jpe?g|webp|png)$/i);
    if (!match) throw new Error("Expected a verified local weekly image");
    const mime = match[1].toLowerCase().replace(/^jpg$/, "jpeg");
    const data = await readFile(resolve("public", image.url), "base64");
    covers[image.url] = "data:image/" + mime + ";base64," + data;
  }
}

const entry = resolve("weekly/portable-reader.jsx");
const result = await build({
  configFile: false, publicDir: false, envFile: false, logLevel: "error",
  base: "https://fallw1nd.github.io/daily-game-brief/",
  esbuild: { jsx: "automatic" },
  plugins: [{
    name: "weekly-portable-entry",
    resolveId(id) { if (id === entry) return entry; },
    load(id) {
      if (id === entry) return [
        'import { createRoot } from "react-dom/client";',
        'import "../src/reading.css";',
        'import WeeklyApp from "../src/weekly/WeeklyApp";',
        'export default function renderWeekly(offlineCovers) {',
        '  createRoot(document.getElementById("root")).render(<WeeklyApp offlineCovers={offlineCovers} />);',
        '}',
      ].join("\n");
    },
  }],
  build: {
    write: false, modulePreload: false, cssCodeSplit: false,
    rollupOptions: {
      input: entry, preserveEntrySignatures: "strict",
      output: { name: "renderWeekly", format: "iife", exports: "default", inlineDynamicImports: true },
    },
  },
});
// Keep base64 out of the JSX parser, bundler and minifier. Only the validated
// local paths and their encoded bytes are added to the finished reader.
const js = result.output.find(item => item.type === "chunk").code.replace(/<\/(script)/gi, "<\\/$1");
const css = result.output.find(item => item.fileName.endsWith(".css")).source.replace(/<\/(style)/gi, "<\\/$1");
const html = [
  '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; base-uri \'none\'">',
  '<title>游戏圈周刊</title><style>' + css + '</style></head>',
  '<body class="reading-page"><div id="root"></div><noscript>请启用 JavaScript 阅读周刊。</noscript>',
  '<script>' + js + '\nrenderWeekly(' + JSON.stringify(covers) + ');</script></body></html>',
].join("\n");
await mkdir("artifacts/weekly", { recursive: true });
await writeFile("artifacts/weekly/weekly.html", html);
console.log(files.length + " issues, " + Buffer.byteLength(html) + " bytes → artifacts/weekly/weekly.html");
