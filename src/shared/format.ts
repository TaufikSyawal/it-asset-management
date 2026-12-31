export function formatCompactIDR(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 1_000_000_000) return `Rp ${(val / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000) return `Rp ${(val / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `Rp ${Math.round(val / 1_000)}K`;
  return `Rp ${Math.round(val)}`;
}

export function formatFullIDR(val?: number | null): string {
  if (val === undefined || val === null) return "Rp 0";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(val);
}

/**
 * Neutralizes spreadsheet formula injection (CWE-1236) by prefixing strings
 * starting with =, +, -, or @ (even after leading control/whitespace) with a single quote.
 */
export function sanitizeExcelCell<T>(value: T): T | string {
  if (typeof value !== "string") return value;
  if (/^[\t\r]|^[\t\r\n ]*[=+\-@]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

export function sanitizeExcelRows<T extends Record<string, any>>(rows: T[]): T[] {
  return rows.map((row) => {
    const clean: Record<string, any> = {};
    for (const key of Object.keys(row)) {
      clean[key] = sanitizeExcelCell(row[key]);
    }
    return clean as T;
  });
}

export const ENTITY_ORDER = ["RCI", "GMD", "GMC", "TEL"] as const;

export function getEntitySortRank(code?: string | null): number {
  if (!code) return ENTITY_ORDER.length;
  const idx = ENTITY_ORDER.indexOf(code.trim().toUpperCase() as (typeof ENTITY_ORDER)[number]);
  return idx === -1 ? ENTITY_ORDER.length : idx;
}

export function sortByEntityOrder<T>(
  items: readonly T[],
  getCode: (item: T) => string | null | undefined = (item: any) => item?.code
): T[] {
  return [...items].sort((a, b) => {
    const codeA = (getCode(a) || "").trim().toUpperCase();
    const codeB = (getCode(b) || "").trim().toUpperCase();
    const rankDiff = getEntitySortRank(codeA) - getEntitySortRank(codeB);
    if (rankDiff !== 0) return rankDiff;
    return codeA.localeCompare(codeB);
  });
}
