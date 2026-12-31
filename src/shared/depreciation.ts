import { AssetDTO } from "@/shared/types";

export type DepreciationInput = Pick<
  AssetDTO,
  "purchaseCost" | "usefulLifeMonths" | "depreciationMethod" | "status" | "netBookValue"
>;

/**
 * Computes monthly depreciation run-rate for an active depreciable asset.
 * Excludes DISPOSED, ARCHIVED, NONE-method, and fully depreciated (NBV <= 0) assets.
 */
export function calculateMonthlyDepreciation(asset: DepreciationInput): number {
  if (
    asset.status === "DISPOSED" ||
    asset.status === "ARCHIVED" ||
    asset.depreciationMethod === "NONE"
  ) {
    return 0;
  }

  const cost = Number(asset.purchaseCost) || 0;
  const months =
    asset.usefulLifeMonths === null || asset.usefulLifeMonths === undefined
      ? 36
      : Number(asset.usefulLifeMonths);
  if (cost <= 0 || Number.isNaN(months) || months <= 0) return 0;

  const hasNbv = asset.netBookValue !== undefined && asset.netBookValue !== null;
  const nbv = hasNbv ? Number(asset.netBookValue) || 0 : cost;
  if (hasNbv && nbv <= 0) return 0;

  if (asset.depreciationMethod === "REDUCING_BALANCE") {
    const monthly = nbv * (2 / months);
    return Math.min(nbv, monthly);
  }

  const monthly = cost / months;
  return hasNbv ? Math.min(nbv, monthly) : monthly;
}
