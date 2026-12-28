import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

process.env.TS_NODE_COMPILER_OPTIONS = JSON.stringify({
  module: "CommonJS",
  moduleResolution: "Node",
});

const require = createRequire(import.meta.url);
require("ts-node/register/transpile-only");

const validationPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "src",
  "lib",
  "assetFinancialValidation.ts"
);
const { getAssetFinancialValidationError } = require(validationPath);

test("accepts empty optional purchase cost and valid amounts and useful life", () => {
  assert.equal(getAssetFinancialValidationError("", "36"), null);
  assert.equal(getAssetFinancialValidationError("0", "1"), null);
  assert.equal(getAssetFinancialValidationError("24500000.50", "48"), null);
  assert.equal(getAssetFinancialValidationError("  ", "  "), null);
});

test("rejects negative or non-numeric purchase costs", () => {
  assert.equal(
    getAssetFinancialValidationError("-1", "36"),
    "Purchase cost must be a non-negative number."
  );
  assert.equal(
    getAssetFinancialValidationError("not-a-number", "36"),
    "Purchase cost must be a non-negative number."
  );
});

test("rejects zero, negative, fractional, or non-numeric useful life", () => {
  for (const value of ["0", "-1", "36.5", "not-a-number"]) {
    assert.equal(
      getAssetFinancialValidationError("100", value),
      "Useful life must be a positive whole number of months."
    );
  }
});
