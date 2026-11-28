export type SnapshotEstimate = { name: string; amount: number };

/** Return only estimate lines accepted into an incomplete frozen snapshot. */
export function mergeNewEstimateEntries(prior: SnapshotEstimate[], refreshed: SnapshotEstimate[], allowed: boolean) {
  const priorNames = new Set(prior.map((entry) => entry.name));
  const additions = allowed ? refreshed.filter((entry) => !priorNames.has(entry.name)) : [];
  return { additions, totalAmount: additions.reduce((sum, entry) => sum + entry.amount, 0) };
}
