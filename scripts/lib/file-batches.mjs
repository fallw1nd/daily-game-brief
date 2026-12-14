// Preserve input order without opening an entire archive at once.
export async function mapFileBatches(files, read) {
  const batchSize = 16;
  const results = [];
  for (let start = 0; start < files.length; start += batchSize) {
    const batch = files.slice(start, start + batchSize);
    results.push(...await Promise.all(batch.map(read)));
  }
  return results;
}
