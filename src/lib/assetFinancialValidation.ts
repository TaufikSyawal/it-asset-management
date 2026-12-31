export function getAssetFinancialValidationError(
  purchaseCostInput: string,
  usefulLifeMonthsInput: string
): string | null {
  const purchaseCostValue = purchaseCostInput.trim();
  if (purchaseCostValue !== "") {
    const purchaseCost = Number(purchaseCostValue);
    if (!Number.isFinite(purchaseCost) || purchaseCost < 0) {
      return "Purchase cost must be a non-negative number.";
    }
  }

  const usefulLifeValue = usefulLifeMonthsInput.trim();
  if (usefulLifeValue !== "") {
    const usefulLifeMonths = Number(usefulLifeValue);
    if (!Number.isInteger(usefulLifeMonths) || usefulLifeMonths < 1) {
      return "Useful life must be a positive whole number of months.";
    }
  }

  return null;
}
