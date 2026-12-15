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

const translationError = "English version is temporarily unavailable for this edition.";

async function englishFiles(
  requestedId: string | null,
  signal: AbortSignal,
  onCatalogue: (catalogue: EnglishCatalogue) => void
) {
  // A failed file should also stop its unfinished sibling, without cancelling
  // the reader's own signal (which still needs to surface the error).
  signal.throwIfAborted();
  const requests = new AbortController();
  const stop = () => requests.abort(signal.reason);
  signal.addEventListener("abort", stop, { once: true });
  try {
    const catalogue = requireData(loadEnglishLocaleIndex(requests.signal), "The English edition list could not be loaded.")
      .then((index) => {
        requests.signal.throwIfAborted();
        const id = requestedId ?? index.latestAvailableEditionId;
        const available = index.editions.some((item) => item.editionId === id && item.status === "available");
        if (!validEditionId(id) || (requestedId === null && !available)) {
          throw new Error("No English edition is currently available.");
        }
        return { id, available, index };
      });

    // A pinned issue can start before the catalogue. The English home needs
    // the catalogue's ID, but neither file depends on the other's response.
    const source = (id: string) => requireData(loadArchivedEdition(id, requests.signal), "The requested issue could not be loaded.");
    const canonical = requestedId === null ? catalogue.then(({ id }) => source(id)) : source(requestedId);
    return await Promise.all([
      // Offer a pinned Chinese recovery link only after the original loaded.
      // A catalogue entry alone does not prove the archive file is readable.
      Promise.all([canonical, catalogue]).then(([edition, { index }]) => {
        requests.signal.throwIfAborted();
        onCatalogue({ canonicalId: edition.id, index });
        return edition;
      }),
      catalogue.then(({ id, available }) =>
        available ? requireData(loadEnglishOverlay(id, requests.signal), translationError) : undefined
      ),
    ]);
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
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

  const [canonical, overlay] = await englishFiles(requestedId, signal, onCatalogue);
  signal.throwIfAborted();
  if (!overlay) throw new Error("The " + canonical.date + " edition is unavailable in English.");
  const validation = await requireData(validateEnglishOverlayForRender(canonical, overlay), translationError);
  signal.throwIfAborted();
  if (validation.status !== "available") throw new Error(validation.message);
  const edition = projectEnglishEdition(canonical, overlay);
  if (!edition) throw new Error(translationError);
  return edition;
}
