import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { parseQRScanInput } from "../../src/shared/qrcode";
import { calculateMonthlyDepreciation } from "../../src/shared/depreciation";
import { sanitizeAssetForRole } from "../../src/shared/permissions";
import { sanitizeExcelCell } from "../../src/shared/format";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  PASS: ${name}`);
}

console.log("Running unit tests for dhimas-intern bug fixes...");

test("parseQRScanInput rejects Prisma filter objects in JSON payload", () => {
  const malicious = JSON.stringify({
    id: { not: "" },
    tag: { startsWith: "GMD" },
    tok: ["a", "b"],
  });
  const parsed = parseQRScanInput(malicious);
  assert.strictEqual(parsed.assetId, undefined);
  assert.strictEqual(parsed.assetTag, undefined);
  assert.strictEqual(parsed.qrCodeToken, undefined);
});

test("parseQRScanInput recognizes ast_ IDs and valid JSON string fields", () => {
  const raw = parseQRScanInput("ast_1735600000_ab12");
  assert.strictEqual(raw.assetId, "ast_1735600000_ab12");

  const validJson = parseQRScanInput(
    JSON.stringify({ id: "ast_12345678", tag: "GMD-LPT-001", tok: "QR-123" })
  );
  assert.strictEqual(validJson.assetId, "ast_12345678");
  assert.strictEqual(validJson.assetTag, "GMD-LPT-001");
  assert.strictEqual(validJson.qrCodeToken, "QR-123");
});

test("calculateMonthlyDepreciation returns 0 when usefulLifeMonths is 0", () => {
  const monthly = calculateMonthlyDepreciation({
    purchaseCost: 36_000_000,
    usefulLifeMonths: 0,
    depreciationMethod: "STRAIGHT_LINE",
    status: "IN_USE",
    netBookValue: 36_000_000,
  });
  assert.strictEqual(monthly, 0);
});

test("sanitizeAssetForRole strips historyLogs for EMPLOYEE and masks financial diffs for IT_ADMIN", () => {
  const sample = {
    id: "ast_1",
    assetTag: "GMD-LPT-001",
    purchaseCost: 25000000,
    netBookValue: 15000000,
    historyLogs: [
      {
        id: "h1",
        action: "UPDATED",
        changes: {
          location: { from: "HQ", to: "Branch" },
          purchaseCost: { from: 20000000, to: 25000000 },
          net_book_value: { from: 10000000, to: 15000000 },
        },
      },
    ],
  };

  const empView = sanitizeAssetForRole(sample, "EMPLOYEE") as any;
  assert.strictEqual(empView.historyLogs, undefined);
  assert.strictEqual(empView.purchaseCost, undefined);

  const itView = sanitizeAssetForRole(sample, "IT_ADMIN") as any;
  assert.ok(Array.isArray(itView.historyLogs));
  assert.deepStrictEqual(itView.historyLogs[0].changes, {
    location: { from: "HQ", to: "Branch" },
  });
});

test("sanitizeExcelCell neutralizes formula triggers and leading control chars", () => {
  assert.strictEqual(sanitizeExcelCell("=SUM(A1:A2)"), "'=SUM(A1:A2)");
  assert.strictEqual(sanitizeExcelCell("+1+1"), "'+1+1");
  assert.strictEqual(sanitizeExcelCell("-100"), "'-100");
  assert.strictEqual(sanitizeExcelCell("@cmd"), "'@cmd");
  assert.strictEqual(sanitizeExcelCell("\tfoo"), "'\tfoo");
  assert.strictEqual(sanitizeExcelCell("\rfoo"), "'\rfoo");
  assert.strictEqual(sanitizeExcelCell("Normal Text"), "Normal Text");
});

test("stockOpnameService computeSessionStats excludes isUnexpected from verifiedCount", () => {
  const svc = fs.readFileSync(
    path.resolve("src/frontend/services/stockOpnameService.ts"),
    "utf-8"
  );
  assert.ok(
    svc.includes('!item.isUnexpected && item.verificationStatus === "VERIFIED"'),
    "computeSessionStats must exclude unexpected items from verifiedCount"
  );
});

console.log(`All ${passed} unit assertions passed.`);
