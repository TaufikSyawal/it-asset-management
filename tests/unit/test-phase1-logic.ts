import assert from "node:assert/strict";
import {
  computeAuditIntegrityScore,
  computeEntityVerificationRate,
} from "../../src/shared/audit";

// Empty scope returns null instead of false 100%
assert.equal(
  computeAuditIntegrityScore({
    totalAssets: 0,
    missingSerials: 0,
    duplicateTags: 0,
    missingAssets: 0,
  }),
  null
);
assert.equal(computeEntityVerificationRate(0, 0), null);

// Clean fleet returns 100
assert.equal(
  computeAuditIntegrityScore({
    totalAssets: 100,
    missingSerials: 0,
    duplicateTags: 0,
    missingAssets: 0,
  }),
  100
);

// Penalties: missingSerials (1x) + duplicateTags (2x) + missingAssets (1x)
assert.equal(
  computeAuditIntegrityScore({
    totalAssets: 100,
    missingSerials: 5,
    duplicateTags: 2,
    missingAssets: 1,
  }),
  90
);

// Floor at 0
assert.equal(
  computeAuditIntegrityScore({
    totalAssets: 5,
    missingSerials: 4,
    duplicateTags: 3,
    missingAssets: 2,
  }),
  0
);

// Entity verification rate
assert.equal(computeEntityVerificationRate(84, 78), "92.9");
assert.equal(computeEntityVerificationRate(10, 10), "100.0");

console.log("All Fase 1 audit scoring assertions passed (7/7).");
