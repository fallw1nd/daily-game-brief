import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { JSDOM } from "jsdom";
import { expect, it, vi } from "vitest";

it("mounts the built offline reader with one embedded copy of a shared image", async () => {
  const cwd = await mkdtemp(resolve(tmpdir(), "brief-weekly-export-"));
  const path = name => resolve(cwd, name);
  let dom;
  try {
    for (const dir of ["weekly", "src/weekly", "src/generated/weekly/editions", "public/media/briefs"]) {
      await mkdir(path(dir), { recursive: true });
    }
    await symlink(resolve("node_modules"), path("node_modules"), "dir");
    const image = { url: "media/briefs/lead.jpg" };
    const bytes = Buffer.from("weekly-cover");
    await writeFile(path("public/" + image.url), bytes);
    await writeFile(path("src/generated/weekly/editions/2026-12-13.json"), JSON.stringify({
      image, highlights: [{}, { image }],
    }));
    await writeFile(path("src/reading.css"), "body { color: black; }");
    await writeFile(path("src/weekly/WeeklyApp.jsx"), `
      export default function WeeklyApp({ offlineCovers }) {
        return <img alt="lead" src={offlineCovers["media/briefs/lead.jpg"]} />;
      }
    `);
    await promisify(execFile)(process.execPath, [resolve("scripts/export-weekly.mjs")], { cwd });
    const html = await readFile(path("artifacts/weekly/weekly.html"), "utf8");
    const src = "data:image/jpeg;base64," + bytes.toString("base64");
    expect(html.split(src)).toHaveLength(2);
    // Run only the local fixture above. No external resource loader is enabled.
    dom = new JSDOM(html, { url: "file:///weekly.html", runScripts: "dangerously" });
    await vi.waitFor(() => expect(dom.window.document.querySelector("#root img")?.src).toBe(src));
    expect(dom.window.document.querySelector("script[src],link[rel=stylesheet]")).toBeNull();
  } finally {
    dom?.window.close();
    await rm(cwd, { recursive: true, force: true });
  }
}, 15000);
