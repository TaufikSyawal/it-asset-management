import assert from "assert";
import path from "path";
import { register } from "tsconfig-paths";

register({
  baseUrl: path.resolve(__dirname, "../.."),
  paths: { "@/*": ["./src/*"] },
});

if (typeof (globalThis as any).WebSocket === "undefined") {
  (globalThis as any).WebSocket = class {};
}

import { ROLE_PERMISSIONS } from "../../src/shared/permissions";
import { parseQRScanInput } from "../../src/shared/qrcode";
import { StockOpnameItemDTO } from "../../src/shared/types";

const { sanitizePostgrestSearch } = require("../../src/frontend/services/assetService") as typeof import("../../src/frontend/services/assetService");
const { computeSessionStats } = require("../../src/frontend/services/stockOpnameService") as typeof import("../../src/frontend/services/stockOpnameService");

console.log("=== Audits & Maintenance Bug Fixes Verification ===");

// 1. RBAC invariants for Reports, Audit History, and Stock Opname
assert.strictEqual(ROLE_PERMISSIONS.AUDITOR.canExportAssets, false, "AUDITOR must not export assets");
assert.strictEqual(ROLE_PERMISSIONS.MANAGEMENT.canManageStockOpname, false, "MANAGEMENT must not manage stock opname");
console.log("  ✓ RBAC flags verified (AUDITOR export blocked, MANAGEMENT opname scan blocked).");

// 2. PostgREST .or() search sanitization
assert.strictEqual(
  sanitizePostgrestSearch("MacBook Pro (14), M3\\*"),
  "MacBook Pro 14 M3",
  "PostgREST control chars should be stripped"
);
assert.strictEqual(
  sanitizePostgrestSearch("GMD-LTP-001"),
  "GMD-LTP-001",
  "Normal asset tags should be preserved"
);

const qrParsed = parseQRScanInput('{"v":1,"id":"11111111-1111-1111-1111-111111111111","tag":"GMD-LTP-001","tok":"tok-abc"}');
assert.strictEqual(qrParsed.assetId, "11111111-1111-1111-1111-111111111111");
assert.strictEqual(qrParsed.assetTag, "GMD-LTP-001");
assert.strictEqual(qrParsed.qrCodeToken, "tok-abc");
console.log("  ✓ PostgREST search sanitization & JSON QR parsing verified.");

// 3. computeSessionStats: unexpected items must not inflate scannedCount or progress > 100%
const makeItem = (overrides: Partial<StockOpnameItemDTO>): StockOpnameItemDTO => ({
  id: "item-1",
  sessionId: "sess-1",
  assetId: "asset-1",
  asset: {} as any,
  expectedLocation: "HQ",
  expectedCondition: "GOOD",
  scannedAt: null,
  verificationStatus: "PENDING",
  isUnexpected: false,
  scanCount: 0,
  reconciled: false,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  ...overrides,
});

const stats = computeSessionStats([
  makeItem({ id: "1", verificationStatus: "PENDING", scannedAt: null, isUnexpected: false }),
  makeItem({ id: "2", verificationStatus: "VERIFIED", scannedAt: new Date().toISOString(), isUnexpected: true, scanCount: 1 }),
  makeItem({ id: "3", verificationStatus: "VERIFIED", scannedAt: new Date().toISOString(), isUnexpected: true, scanCount: 1 }),
]);

assert.strictEqual(stats.totalExpected, 1);
assert.strictEqual(stats.scannedCount, 0, "Unexpected scans must not count toward scannedCount of expected items");
assert.strictEqual(stats.unexpectedCount, 2);
assert.strictEqual(stats.progressPercentage, 0, "Progress must remain 0% when expected item is still pending");
assert.ok(stats.totalExpected - stats.scannedCount >= 0, "Remaining expected count must never be negative");
console.log("  ✓ computeSessionStats unexpected exclusion & non-negative remaining count verified.");

console.log("\nALL AUDITS & MAINTENANCE CHECKS PASSED.");
