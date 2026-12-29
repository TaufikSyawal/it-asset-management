export interface AuditIntegrityInput {
  totalAssets: number;
  missingSerials: number;
  duplicateTags: number;
  missingAssets: number;
}

/**
 * Computes overall audit data integrity percentage across active scope.
 * Returns null when no assets exist in scope so empty scopes never show a false 100%.
 */
export function computeAuditIntegrityScore({
  totalAssets,
  missingSerials,
  duplicateTags,
  missingAssets,
}: AuditIntegrityInput): number | null {
  if (totalAssets <= 0) return null;
  const penalty = missingSerials + duplicateTags * 2 + missingAssets;
  return Math.max(0, Math.round(((totalAssets - penalty) / totalAssets) * 100));
}

/**
 * Computes entity serial verification rate formatted to 1 decimal place.
 * Returns null when an entity has zero assets.
 */
export function computeEntityVerificationRate(
  total: number,
  verifiedSerials: number
): string | null {
  if (total <= 0) return null;
  return ((verifiedSerials / total) * 100).toFixed(1);
}
