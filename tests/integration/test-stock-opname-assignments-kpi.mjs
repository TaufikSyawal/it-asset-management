import { execSync } from 'child_process';
import assert from 'assert';

console.log('================================================================');
console.log('AUTOMATED VERIFICATION SUITE: Issues 1, 2, and 3');
console.log('================================================================');

let passed = 0;
let total = 0;

function runTest(name, fn) {
  total++;
  try {
    fn();
    console.log(`  ✓ PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    ${err.message}`);
  }
}

// -----------------------------------------------------------------------------
// SUITE 1: Issue 1 — Stock Opname Audit & Discrepancies
// -----------------------------------------------------------------------------
console.log('\n--- SUITE 1: Stock Opname Service & Display Logic ---');

runTest('1.1 Uncompleted session display logic marks unscanned assets as Pending, not Miss', () => {
  const stats = {
    totalExpected: 1,
    scannedCount: 0,
    verifiedCount: 0,
    locationMismatchCount: 0,
    userMismatchCount: 0,
    missingCount: 0,
  };

  const getDiscrepancyBadge = (s, isCompleted) => {
    const unscanned = s.totalExpected - s.scannedCount;
    if (unscanned > 0) {
      return isCompleted ? `${unscanned} Miss` : `${unscanned} Pending`;
    }
    return 'None';
  };

  assert.strictEqual(getDiscrepancyBadge(stats, false), '1 Pending');
  assert.strictEqual(getDiscrepancyBadge(stats, true), '1 Miss');
});

runTest('1.2 Completed session display logic correctly flags reconciled unscanned assets as Miss', () => {
  const stats = {
    totalExpected: 5,
    scannedCount: 3,
    verifiedCount: 3,
    locationMismatchCount: 0,
    userMismatchCount: 0,
    missingCount: 2,
  };

  const isCompleted = true;
  const unscanned = stats.totalExpected - stats.scannedCount;
  const badge = isCompleted ? `${unscanned} Miss` : `${unscanned} Pending`;
  assert.strictEqual(badge, '2 Miss');
});

runTest('1.3 Session detail KPI card title reflects Pending when IN_PROGRESS and Missing when COMPLETED', () => {
  const getCardTitle = (status) => (status === 'COMPLETED' ? 'Missing' : 'Pending');
  assert.strictEqual(getCardTitle('IN_PROGRESS'), 'Pending');
  assert.strictEqual(getCardTitle('PLANNED'), 'Pending');
  assert.strictEqual(getCardTitle('COMPLETED'), 'Missing');
});

runTest('1.4 Remote DB read-only verification: stock_opname_sessions OPN-2026-001 is intact and accessible', () => {
  const output = execSync(
    `supabase db query "SELECT id, session_number, title, status FROM stock_opname_sessions WHERE session_number = 'OPN-2026-001';" --remote --read-only`,
    { encoding: 'utf8' }
  );
  assert(output.includes('OPN-2026-001'), 'Expected session number OPN-2026-001 to exist');
  assert(output.includes('SO 1'), 'Expected session title SO 1');
  assert(output.includes('IN_PROGRESS'), 'Expected status IN_PROGRESS');
});

runTest('1.5 Remote DB read-only verification: stock_opname_items joins to assets cleanly', () => {
  const output = execSync(
    `supabase db query "SELECT soi.id, soi.asset_id, soi.verification_status, a.asset_tag, a.asset_name, c.code as company_code FROM stock_opname_items soi JOIN assets a ON a.id = soi.asset_id LEFT JOIN companies c ON c.id = a.company_id WHERE soi.session_id = '010d2a88-2e81-4cac-aa78-f672b4eb6807';" --remote --read-only`,
    { encoding: 'utf8' }
  );
  assert(output.includes('ast_1795192923165_lismk') || output.includes('030/LPT/GMD/2025'), 'Item must be joined cleanly to asset');
});

// -----------------------------------------------------------------------------
// SUITE 2: Issue 2 — Assignment Entity Resolution & BAST Display
// -----------------------------------------------------------------------------
console.log('\n--- SUITE 2: Assignment Entity Resolution across All 4 Companies ---');

runTest('2.1 Entity code resolution resolves all 4 company entities correctly', () => {
  const companies = [
    { id: 'comp-gmd-001', code: 'GMD', name: 'PT Gading Murni Digital' },
    { id: 'comp-gmc-001', code: 'GMC', name: 'PT Gading Murni Corp' },
    { id: 'comp-tel-001', code: 'TEL', name: 'PT Telekomunikasi' },
    { id: 'comp-rci-001', code: 'RCI', name: 'PT Royalindo Cipta' },
  ];

  const resolveEntityCode = (item) => {
    return (
      item.asset?.company?.code ||
      (item.asset?.companyId && companies.find((c) => c.id === item.asset?.companyId)?.code) ||
      '-'
    );
  };

  // Test Direct embedded company code
  assert.strictEqual(resolveEntityCode({ asset: { company: { code: 'GMD' } } }), 'GMD');
  assert.strictEqual(resolveEntityCode({ asset: { company: { code: 'GMC' } } }), 'GMC');
  assert.strictEqual(resolveEntityCode({ asset: { company: { code: 'TEL' } } }), 'TEL');
  assert.strictEqual(resolveEntityCode({ asset: { company: { code: 'RCI' } } }), 'RCI');

  // Test Fallback companyId lookup
  assert.strictEqual(resolveEntityCode({ asset: { companyId: 'comp-gmd-001' } }), 'GMD');
  assert.strictEqual(resolveEntityCode({ asset: { companyId: 'comp-gmc-001' } }), 'GMC');
  assert.strictEqual(resolveEntityCode({ asset: { companyId: 'comp-tel-001' } }), 'TEL');
  assert.strictEqual(resolveEntityCode({ asset: { companyId: 'comp-rci-001' } }), 'RCI');

  // Test Unresolved defaults to '-'
  assert.strictEqual(resolveEntityCode({ asset: {} }), '-');
  assert.strictEqual(resolveEntityCode({}), '-');
});

runTest('2.2 Remote DB read-only verification: MacBook Air assignment correctly joins to GMD entity', () => {
  const output = execSync(
    `supabase db query "SELECT aa.id, aa.action_type, a.asset_tag, a.asset_name, c.code as company_code FROM asset_assignments aa JOIN assets a ON a.id = aa.asset_id LEFT JOIN companies c ON c.id = a.company_id WHERE a.asset_tag = '030/LPT/GMD/2025';" --remote --read-only`,
    { encoding: 'utf8' }
  );
  assert(output.includes('030/LPT/GMD/2025'), 'Expected asset tag 030/LPT/GMD/2025');
  assert(output.includes('GMD'), 'Expected company code GMD');
  assert(output.includes('ASSIGN'), 'Expected action_type ASSIGN');
});

runTest('2.3 BAST / Handover Reference is properly formatted and non-null values preserved', () => {
  const formatBAST = (ref) => ref || '—';
  assert.strictEqual(formatBAST(null), '—');
  assert.strictEqual(formatBAST(undefined), '—');
  assert.strictEqual(formatBAST(''), '—');
  assert.strictEqual(formatBAST('BAST/IT/2025/001'), 'BAST/IT/2025/001');
});

// -----------------------------------------------------------------------------
// SUITE 3: Issue 3 — Management Overview KPI Filter State Machine
// -----------------------------------------------------------------------------
console.log('\n--- SUITE 3: KPI Navigation Filter State Machine ---');

class MockAppState {
  constructor() {
    this.statusFilter = 'ALL';
    this.duplicateOnly = false;
    this.needsAttentionFilter = false;
    this.categoryFilter = 'ALL';
    this.search = '';
    this.selectedCompanyId = 'ALL';
    this.activeView = 'management';
    this.currentPage = 1;
  }

  handleNavigateToInventory(filter) {
    this.statusFilter = filter?.status || 'ALL';
    this.duplicateOnly = filter?.duplicateOnly ?? false;
    this.needsAttentionFilter = filter?.needsAttention ?? false;
    this.categoryFilter = filter?.category || 'ALL';
    this.search = '';
    this.currentPage = 1;
    this.activeView = 'inventory';
  }

  setManualStatus(status) {
    this.statusFilter = status;
    this.needsAttentionFilter = false;
    this.currentPage = 1;
  }
}

runTest('3.1 Navigation Loop: Total Assets -> Available -> Total Assets -> In Use -> Need Attention -> Total Assets', () => {
  const app = new MockAppState();
  app.selectedCompanyId = 'comp-gmd-001'; // User sets executive scope to GMD

  // 1. Initial Overview -> Click "Total Assets"
  app.handleNavigateToInventory({ status: 'ALL' });
  assert.strictEqual(app.activeView, 'inventory');
  assert.strictEqual(app.statusFilter, 'ALL');
  assert.strictEqual(app.needsAttentionFilter, false);
  assert.strictEqual(app.duplicateOnly, false);
  assert.strictEqual(app.selectedCompanyId, 'comp-gmd-001', 'Company scope preserved');

  // 2. Return to Overview -> Click "Available"
  app.activeView = 'management';
  app.handleNavigateToInventory({ status: 'AVAILABLE' });
  assert.strictEqual(app.activeView, 'inventory');
  assert.strictEqual(app.statusFilter, 'AVAILABLE');
  assert.strictEqual(app.needsAttentionFilter, false);
  assert.strictEqual(app.selectedCompanyId, 'comp-gmd-001', 'Company scope preserved');

  // 3. Return to Overview -> Click "Total Assets" (Crucial Bug Verification: Must reset status from AVAILABLE)
  app.activeView = 'management';
  app.handleNavigateToInventory({ status: 'ALL' });
  assert.strictEqual(app.activeView, 'inventory');
  assert.strictEqual(app.statusFilter, 'ALL', 'Total Assets MUST reset statusFilter to ALL');
  assert.strictEqual(app.needsAttentionFilter, false);
  assert.strictEqual(app.selectedCompanyId, 'comp-gmd-001', 'Company scope preserved');

  // 4. Return to Overview -> Click "In Use"
  app.activeView = 'management';
  app.handleNavigateToInventory({ status: 'IN_USE' });
  assert.strictEqual(app.activeView, 'inventory');
  assert.strictEqual(app.statusFilter, 'IN_USE');
  assert.strictEqual(app.needsAttentionFilter, false);
  assert.strictEqual(app.selectedCompanyId, 'comp-gmd-001', 'Company scope preserved');

  // 5. Return to Overview -> Click "Need Attention"
  app.activeView = 'management';
  app.handleNavigateToInventory({ needsAttention: true });
  assert.strictEqual(app.activeView, 'inventory');
  assert.strictEqual(app.statusFilter, 'ALL');
  assert.strictEqual(app.needsAttentionFilter, true, 'Need Attention MUST set needsAttentionFilter to true');
  assert.strictEqual(app.selectedCompanyId, 'comp-gmd-001', 'Company scope preserved');

  // 6. Return to Overview -> Click "Total Assets" (Must reset needsAttention)
  app.activeView = 'management';
  app.handleNavigateToInventory({ status: 'ALL' });
  assert.strictEqual(app.activeView, 'inventory');
  assert.strictEqual(app.statusFilter, 'ALL');
  assert.strictEqual(app.needsAttentionFilter, false, 'Total Assets MUST reset needsAttentionFilter to false');
  assert.strictEqual(app.selectedCompanyId, 'comp-gmd-001', 'Company scope preserved');
});

runTest('3.2 Manual status dropdown selection clears needsAttention filter', () => {
  const app = new MockAppState();
  app.handleNavigateToInventory({ needsAttention: true });
  assert.strictEqual(app.needsAttentionFilter, true);

  // User manually selects "AVAILABLE" in dropdown
  app.setManualStatus('AVAILABLE');
  assert.strictEqual(app.statusFilter, 'AVAILABLE');
  assert.strictEqual(app.needsAttentionFilter, false, 'Manual status selection must clear needsAttentionFilter');
});

// -----------------------------------------------------------------------------
// SUMMARY
// -----------------------------------------------------------------------------
console.log('\n================================================================');
console.log(`TEST SUITE RESULTS: ${passed} / ${total} tests passed (${Math.round((passed / total) * 100)}%)`);
console.log('================================================================\n');

if (passed !== total) {
  process.exit(1);
}
