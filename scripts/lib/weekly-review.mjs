import { isDeepStrictEqual } from "node:util";
import { compileWithExcerpts } from "./weekly-ai.mjs";
import { compileWeekly, extractWeekly } from "./weekly-edition.mjs";

// A review hash detects accidental edits. Rebuilding independently also checks
// the citation links, excerpts, image, counts and reviews against the archive.
export function verifyWeekly(material, issue) {
  const { mode } = issue;
  let rebuilt;
  if (mode === "extract") {
    rebuilt = compileWeekly(material, extractWeekly(material), { mode });
  } else if (mode === "pilot") {
    rebuilt = compileWeekly(material, {
      ...issue,
      forecasts: issue.forecasts.map(p => p.measure ? { ...p, direction: p.measure.direction } : p),
      reviews: issue.reviews.filter(r => !material.previous?.forecasts.find(p => p.id === r.id)?.measure),
    }, { mode });
  } else {
    const excerpts = Object.entries(issue.sources).map(([ref, s]) => ({ ref, quote: s.excerpt }));
    rebuilt = compileWithExcerpts(material, { ...issue, excerpts }, mode);
  }
  if (!isDeepStrictEqual(JSON.parse(JSON.stringify(rebuilt)), issue)) {
    throw new Error("Weekly issue does not match its archive evidence.");
  }
  return rebuilt;
}
