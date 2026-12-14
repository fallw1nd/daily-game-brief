// Optional archive v2 fields use the existing data-validation boundary.
export function validateShowcaseData(edition) {
  const errors = [];
  const groups = edition.showcases;
  const entries = Array.isArray(edition.entries) ? edition.entries : [];
  if (groups !== undefined && !Array.isArray(groups)) return ["showcases must be an array"];
  const groupLinks = new Map();
  const byEntry = new Map();
  for (const entry of entries) {
    if (entry && !byEntry.has(entry.id)) byEntry.set(entry.id, entry);
  }
  for (const group of groups || []) {
    if (!group || typeof group.id !== "string" || !group.id || groupLinks.has(group.id)) {
      errors.push("showcase IDs must be nonempty and unique"); continue;
    }
    const links = new Set(Array.isArray(group.entryIds) ? group.entryIds : []);
    groupLinks.set(group.id, links);
    if (!["complete", "partial"].includes(group.status)) errors.push(`${group.id}: invalid status`);
    if (![group.title, group.titleEn].every(value => typeof value === "string" && value.trim())) errors.push(`${group.id}: bilingual titles required`);
    if (![group.total, group.covered].every(value => Number.isInteger(value) && value >= 0) || group.covered > group.total) errors.push(`${group.id}: invalid coverage counts`);
    const excluded = group.nonSubstantive || 0;
    if (!Number.isInteger(excluded) || excluded < 0 || excluded + group.covered > group.total) errors.push(`${group.id}: invalid exclusion count`);
    if (group.status === "complete" && (group.total === 0 || group.covered + excluded !== group.total || group.missing?.length)) errors.push(`${group.id}: complete status contradicts coverage`);
    if (!Array.isArray(group.entryIds) || links.size !== group.entryIds.length || group.entryIds.some(id => !byEntry.has(id))) errors.push(`${group.id}: invalid entry links`);
  }
  for (const entry of entries) {
    if (!entry) continue; // The parent validator reports missing entry IDs.
    if (entry.showcaseRefs !== undefined && !Array.isArray(entry.showcaseRefs)) { errors.push(`${entry.id}: showcaseRefs must be an array`); continue; }
    if (entry.showcaseBrief !== undefined && typeof entry.showcaseBrief !== "boolean") errors.push(`${entry.id}: showcaseBrief must be boolean`);
    if (entry.showcaseBrief === true && !entry.showcaseRefs?.length) errors.push(`${entry.id}: showcase brief needs references`);
    const seen = new Set();
    for (const ref of entry.showcaseRefs || []) {
      const key = `${ref?.showcaseId}:${ref?.announcementId}`;
      if (!ref || !groupLinks.has(ref.showcaseId) || typeof ref.announcementId !== "string" || !ref.announcementId || seen.has(key)) errors.push(`${entry.id}: invalid or duplicate showcase reference`);
      seen.add(key);
      if (ref?.factIds !== undefined && (!Array.isArray(ref.factIds) || new Set(ref.factIds).size !== ref.factIds.length || ref.factIds.some(id => typeof id !== "string" || !id))) errors.push(`${entry.id}: invalid fact identities`);
      if (!groupLinks.get(ref?.showcaseId)?.has(entry.id)) errors.push(`${entry.id}: missing showcase backlink`);
    }
  }
  for (const [groupId, links] of groupLinks) for (const id of links) {
    const refs = byEntry.get(id)?.showcaseRefs;
    if (!Array.isArray(refs) || !refs.some(ref => ref?.showcaseId === groupId)) errors.push(`${groupId}: entry link lacks reference`);
  }
  return errors;
}
