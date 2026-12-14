import { loadArchivedEdition, loadEnglishLocaleIndex, loadEnglishOverlay, loadPublishedEdition } from "../data/briefLoader";
import type { BriefEdition, EnglishLocaleIndex } from "../types";
import { validEditionId } from "./edition-order";
import { projectEnglishEdition } from "./english-render";
import { validateEnglishOverlayForRender } from "./locale";

export interface EnglishCatalogue {
  canonicalId: string;
  index: EnglishLocaleIndex;
}

// Do not expose a transport error, a path or a JSON validator trace as copy.
async function requireData<T>(request: Promise<T>, message: string): Promise<T> {
  try {
    return await request;
  } catch (cause) {
    throw new Error(message, { cause });
  }
}

export async function readEdition(
  requestedId: string | null,
  english: boolean,
  signal: AbortSignal,
  onCatalogue: (catalogue: EnglishCatalogue) => void
): Promise<BriefEdition> {
  if (requestedId !== null && !validEditionId(requestedId)) {
    throw new Error(english ? "The edition link is invalid." : "期次链接无效。");
  }
  if (!english) {
    return requestedId === null
      ? requireData(loadPublishedEdition(signal), "暂时无法读取最新一期。")
      : requireData(loadArchivedEdition(requestedId, signal), "无法核对该期归档，请稍后重试。");
  }

  // Only the unpinned English home follows the most recent readable issue.
  // For an explicit link we already know which canonical file we need.
  const [index, requested] = await Promise.all([
    requireData(loadEnglishLocaleIndex(signal), "The English edition list could not be loaded."),
    requestedId === null
      ? undefined
      : requireData(loadArchivedEdition(requestedId, signal), "The requested issue could not be loaded."),
  ]);
  signal.throwIfAborted();
  const target = requestedId ?? index.latestAvailableEditionId;
  const available = index.editions.some((item) => item.editionId === target && item.status === "available");
  if (requestedId === null && (!available || !validEditionId(target))) {
    throw new Error("No English edition is currently available.");
  }
  const canonical =
    requested ?? (await requireData(loadArchivedEdition(target!, signal), "The requested issue could not be loaded."));
  signal.throwIfAborted();
  onCatalogue({ canonicalId: canonical.id, index });
  if (!available) throw new Error("The " + canonical.date + " edition is unavailable in English.");

  const message = "English version is temporarily unavailable for this edition.";
  const overlay = await requireData(loadEnglishOverlay(canonical.id, signal), message);
  signal.throwIfAborted();
  const validation = await requireData(validateEnglishOverlayForRender(canonical, overlay), message);
  signal.throwIfAborted();
  if (validation.status !== "available") throw new Error(validation.message);
  const edition = projectEnglishEdition(canonical, overlay);
  if (!edition) throw new Error(message);
  return edition;
}
