import assert from "node:assert/strict";
import {
  formatCompactIDR,
  formatFullIDR,
  sanitizeExcelCell,
  sanitizeExcelRows,
} from "../../src/shared/format";
import { calculateMonthlyDepreciation } from "../../src/shared/depreciation";

// 1. Formatting helpers
assert.equal(formatFullIDR(null), "Rp 0");
assert.equal(formatFullIDR(undefined), "Rp 0");
assert.match(formatFullIDR(24_500_000), /^Rp\s?24\.500\.000$/);
assert.equal(formatCompactIDR(2_845_000_000), "Rp 2.8B");
assert.equal(formatCompactIDR(59_270_000), "Rp 59.3M");
assert.equal(formatCompactIDR(450_000), "Rp 450K");
assert.equal(formatCompactIDR(500), "Rp 500");

// 2. Excel formula injection sanitization (CWE-1236)
assert.equal(sanitizeExcelCell("=CMD('calc')"), "'=CMD('calc')");
assert.equal(sanitizeExcelCell("+1+1"), "'+1+1");
assert.equal(sanitizeExcelCell("-2+3"), "'-2+3");
assert.equal(sanitizeExcelCell("@SUM(A1:A2)"), "'@SUM(A1:A2)");
assert.equal(sanitizeExcelCell("\t=1"), "'\t=1");
assert.equal(sanitizeExcelCell("ThinkPad T14"), "ThinkPad T14");
assert.equal(sanitizeExcelCell(12345), 12345);
assert.equal(sanitizeExcelCell(null), null);

const rows = sanitizeExcelRows([
  { Tag: "GMD-001", Note: "=HYPERLINK(\"http://evil\")", Cost: 1000 },
]);
assert.equal(rows[0].Tag, "GMD-001");
assert.equal(rows[0].Note, "'=HYPERLINK(\"http://evil\")");
assert.equal(rows[0].Cost, 1000);

// 3. Monthly depreciation calculations
assert.equal(
  calculateMonthlyDepreciation({
    purchaseCost: 36_000_000,
    usefulLifeMonths: 36,
    depreciationMethod: "STRAIGHT_LINE",
    status: "IN_USE",
    netBookValue: 20_000_000,
  }),
  1_000_000
);

// Capped by remaining NBV
assert.equal(
  calculateMonthlyDepreciation({
    purchaseCost: 36_000_000,
    usefulLifeMonths: 36,
    depreciationMethod: "STRAIGHT_LINE",
    status: "IN_USE",
    netBookValue: 400_000,
  }),
  400_000
);

// Excludes NONE, DISPOSED, ARCHIVED, and NBV <= 0
assert.equal(
  calculateMonthlyDepreciation({
    purchaseCost: 36_000_000,
    usefulLifeMonths: 36,
    depreciationMethod: "NONE",
    status: "IN_USE",
    netBookValue: 20_000_000,
  }),
  0
);
assert.equal(
  calculateMonthlyDepreciation({
    purchaseCost: 36_000_000,
    usefulLifeMonths: 36,
    depreciationMethod: "STRAIGHT_LINE",
    status: "DISPOSED",
    netBookValue: 20_000_000,
  }),
  0
);
assert.equal(
  calculateMonthlyDepreciation({
    purchaseCost: 36_000_000,
    usefulLifeMonths: 36,
    depreciationMethod: "STRAIGHT_LINE",
    status: "ARCHIVED",
    netBookValue: 20_000_000,
  }),
  0
);
assert.equal(
  calculateMonthlyDepreciation({
    purchaseCost: 36_000_000,
    usefulLifeMonths: 36,
    depreciationMethod: "STRAIGHT_LINE",
    status: "IN_USE",
    netBookValue: 0,
  }),
  0
);

// Reducing balance
assert.equal(
  calculateMonthlyDepreciation({
    purchaseCost: 36_000_000,
    usefulLifeMonths: 20,
    depreciationMethod: "REDUCING_BALANCE",
    status: "IN_USE",
    netBookValue: 10_000_000,
  }),
  1_000_000
);

console.log("All Fase 0 helper assertions passed (18/18).");
