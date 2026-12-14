import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { factsDigest } from "./locale-digest.mjs";
import { validateEnglishOverlay } from "./locale-overlay.mjs";
import { localeArchivePath, localeStatusPath } from "./locale-paths.mjs";

const dataRoot = resolve("public/data");

function unavailableReason(code, errors = []) {
  if (code === "overlay-missing") return "English version has not been prepared for this edition.";
  if (code === "overlay-stale") return "English version is temporarily unavailable because its verified fact boundary is stale.";
  return `English version is temporarily unavailable because locale validation failed${errors.length ? `: ${errors.join("; ")}` : "."}`;
}

async function persistedUnavailableStatus(item, digest) {
  const statusFile = resolve(dataRoot, localeStatusPath(item.id));
  try {
    const status = JSON.parse(await readFile(statusFile, "utf8"));
    if (
      status?.schemaVersion !== 1 ||
      status?.locale !== "en" ||
      status?.editionId !== item.id ||
      typeof status?.reasonCode !== "string" ||
      typeof status?.summary !== "string" ||
      typeof status?.observedAt !== "string"
    ) {
      return { invalid: true, reasonCode: "status-invalid", summary: "Persisted English availability status is invalid." };
    }
    if (status.factsDigest !== digest) {
      return { invalid: true, reasonCode: "status-stale", summary: "Persisted English availability status is stale for current canonical facts." };
    }
    return status;
  } catch (error) {
    if (error.code === "ENOENT") return null;
    return {
      invalid: true,
      reasonCode: "status-invalid-json",
      summary: `Persisted English availability status is unreadable: ${error instanceof Error ? error.message : "invalid JSON"}`,
    };
  }
}

// Return the exact copy that passed validation. Search can consume one edition
// at a time without reopening the archive or reading an unchecked replacement.
export async function readEnglishEdition(item, updatedAt) {
  const canonical = JSON.parse(await readFile(resolve(dataRoot, item.path), "utf8"));
  const digest = factsDigest(canonical);
  const relativePath = localeArchivePath(item.id);
  const unavailable = (reasonCode, summary, observedAt = updatedAt) => ({
    canonical,
    state: { editionId: item.id, status: "unavailable", reasonCode, summary, observedAt, factsDigest: digest },
  });
  let overlay;
  try {
    overlay = JSON.parse(await readFile(resolve(dataRoot, relativePath), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") {
      const persisted = await persistedUnavailableStatus(item, digest);
      if (!persisted) return unavailable("overlay-missing", unavailableReason("overlay-missing"));
      return unavailable(persisted.reasonCode, persisted.summary, persisted.invalid ? updatedAt : persisted.observedAt);
    }
    return unavailable("overlay-invalid-json", unavailableReason("overlay-invalid", [error.message]));
  }
  const validation = validateEnglishOverlay(canonical, overlay);
  if (!validation.valid) {
    const stale = validation.errors.some((message) => message.includes("factsDigest is stale"));
    const code = stale ? "overlay-stale" : "overlay-invalid";
    return unavailable(code, unavailableReason(code, validation.errors));
  }
  return {
    canonical,
    overlay,
    state: {
      editionId: item.id,
      path: relativePath,
      archiveTitle: overlay.archiveTitle,
      factsDigest: digest,
      status: "available",
    },
  };
}

export async function buildEnglishLocaleIndex({ write = true } = {}) {
  const manifest = JSON.parse(await readFile(resolve(dataRoot, "manifest.json"), "utf8"));
  const editions = [];
  let latestAvailableEditionId = null;
  for (const item of manifest.editions ?? []) {
    const { state } = await readEnglishEdition(item, manifest.updatedAt);
    editions.push(state);
    if (state.status === "available" && (!latestAvailableEditionId || item.id > latestAvailableEditionId)) {
      latestAvailableEditionId = item.id;
    }
  }
  const index = {
    schemaVersion: 1,
    locale: "en",
    updatedAt: manifest.updatedAt,
    latestCanonicalEditionId: manifest.latest,
    latestAvailableEditionId,
    editions,
  };
  if (write) {
    const target = resolve(dataRoot, "locales/en/index.json");
    await mkdir(resolve(dataRoot, "locales/en"), { recursive: true });
    await writeFile(target, JSON.stringify(index, null, 2) + "\n", "utf8");
  }
  return index;
}
