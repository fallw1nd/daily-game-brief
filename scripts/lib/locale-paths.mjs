export function localeArchivePath(editionId) {
  const [year, month] = editionId.split("-");
  return `locales/en/archive/${year}/${month}/${editionId}.json`;
}

export function localeStatusPath(editionId) {
  const [year, month] = editionId.split("-");
  return `locales/en/status/${year}/${month}/${editionId}.json`;
}
