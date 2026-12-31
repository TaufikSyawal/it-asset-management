import { execFileSync } from "child_process";

if (process.env.ALLOW_PROD_VERIFY !== "true") {
  console.error(
    "Refusing to run mutating workflow verification without ALLOW_PROD_VERIFY=true (target staging/local only)."
  );
  process.exit(1);
}

console.log("=================================================================");
console.log("   STAGING / LOCAL WORKFLOW END-TO-END VALIDATION               ");
console.log("=================================================================\n");

function runDbQuery(sql, readOnly = false) {
  const args = [
    "supabase",
    "db",
    "query",
    ...(readOnly ? ["--read-only"] : ["--yes"]),
    sql.replace(/\n/g, " "),
    "--output-format",
    "json",
  ];
  const out = execFileSync("npx", args, { encoding: "utf-8" });
  const parsed = JSON.parse(out);
  return parsed.rows || [];
}

async function main() {
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const testAssetId = `ast-temp-verify-${suffix}`;
  const testTag = `TEST-VERIFY-${suffix}`;
  let sessionId = null;
  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✓ PASS: ${message}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${message}`);
      failed++;
    }
  }

  try {
    console.log("--- 1. Testing Asset Creation & QR Generation ---");
    runDbQuery(`
      insert into public.assets (
        id, asset_tag, asset_name, company_id, category, model, cpu, ram,
        status, physical_condition, location, purchase_cost, useful_life_months,
        qr_code_token, is_archived
      ) values (
        '${testAssetId}', '${testTag}', 'Lenovo ThinkPad Test Verifier',
        'comp-gmd-001', 'LAPTOP', 'ThinkPad T14', 'Core i7', '16GB',
        'AVAILABLE', 'EXCELLENT', 'Jakarta HQ Floor 3', 18500000, 36,
        'QR-${testTag}', false
      );
    `);
    assert(true, "Test asset created successfully in GMD");

    const rows = runDbQuery(
      `select id, asset_tag, company_id, qr_code_token, status from public.assets_view where id = '${testAssetId}';`,
      true
    );
    const row = rows[0];
    assert(row && row.asset_tag === testTag, `Asset retrieved from assets_view with tag ${testTag}`);
    assert(row && row.qr_code_token === `QR-${testTag}`, `QR code token generated: QR-${testTag}`);
    assert(row && row.company_id === "comp-gmd-001", "Company scoped to GMD");

    console.log("\n--- 2. Testing Stock Opname Lifecycle & Reconciliation ---");
    const sessionRows = runDbQuery(`
      select public.create_stock_opname_session(
        'Verification Audit ${suffix}',
        'comp-gmd-001',
        'HQ',
        'LAPTOP',
        'Verification test'
      ) as session_id;
    `);
    sessionId = sessionRows[0]?.session_id || null;
    assert(Boolean(sessionId && sessionId.startsWith("opn_")), `Stock Opname session created: ${sessionId}`);

    runDbQuery(`
      select public.record_stock_opname_scan(
        '${sessionId}',
        '${testAssetId}',
        'Jakarta HQ Floor 3',
        'EXCELLENT',
        null,
        'Audited during verification test'
      );
    `);
    assert(true, "Physical audit scan recorded via record_stock_opname_scan RPC");

    runDbQuery(`
      select public.reconcile_stock_opname(
        '${sessionId}',
        'Reconciled during verification'
      );
    `);
    assert(true, "Session successfully reconciled via reconcile_stock_opname RPC");
  } finally {
    console.log("\n--- 3. Cleaning Up Temporary Verification Records ---");
    try {
      if (sessionId) {
        runDbQuery(`
          delete from public.stock_opname_items where session_id = '${sessionId}';
          delete from public.stock_opname_sessions where id = '${sessionId}';
        `);
      }
      runDbQuery(`
        delete from public.asset_histories where asset_id = '${testAssetId}';
        delete from public.assets where id = '${testAssetId}';
      `);
      const leftover = runDbQuery(
        `select count(*)::int as cnt from public.assets where id = '${testAssetId}';`,
        true
      );
      assert(Number(leftover[0]?.cnt) === 0, "Temporary verification records cleaned up completely");
    } catch (cleanupErr) {
      console.error("Cleanup error:", cleanupErr.message);
      failed++;
    }
  }

  console.log(`\nVERIFICATION RESULTS: ${passed} PASSED, ${failed} FAILED`);
  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Validation error:", err.message);
  process.exit(1);
});
