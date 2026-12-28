/**
 * Straight-line depreciation, per completed month, down to zero (no residual value).
 * Calculated when data is read, so it stays current without a scheduled job.
 */
export const DEFAULT_USEFUL_LIFE_MONTHS = 36;

export interface Depreciation {
  accumulatedDepreciation: number;
  netBookValue: number;
  /** Charge for the current month: 0 once the asset is fully depreciated */
  monthlyDepreciation: number;
}

export function calculateDepreciation(
  purchaseCost: number | string | null | undefined,
  purchaseDate: string | null | undefined,
  usefulLifeMonths: number | null | undefined,
  asOf: Date = new Date()
): Depreciation | null {
  const cost = Number(purchaseCost);
  if (!cost || !purchaseDate) return null;

  const bought = new Date(purchaseDate);
  if (Number.isNaN(bought.getTime())) return null;

  const life = Number(usefulLifeMonths) > 0 ? Number(usefulLifeMonths) : DEFAULT_USEFUL_LIFE_MONTHS;

  // A month is complete on the same day of a later month, or on that month's last day if it is shorter
  const lastDayOfMonth = new Date(asOf.getFullYear(), asOf.getMonth() + 1, 0).getDate();
  let months = (asOf.getFullYear() - bought.getUTCFullYear()) * 12 + (asOf.getMonth() - bought.getUTCMonth());
  if (asOf.getDate() < bought.getUTCDate() && asOf.getDate() < lastDayOfMonth) months -= 1;
  months = Math.min(Math.max(months, 0), life);

  const accumulatedDepreciation = months === life ? cost : Math.round((cost * months) / life);

  return {
    accumulatedDepreciation,
    netBookValue: cost - accumulatedDepreciation,
    monthlyDepreciation: months < life ? cost / life : 0,
  };
}
