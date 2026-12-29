import assert from "assert";
import {
  ROLE_PERMISSIONS,
  ROLE_ALLOWED_VIEWS,
  ROLE_DEFAULT_LANDING,
  isViewAllowed,
  getDefaultLandingView,
  canPerformAction,
  sanitizeAssetForRole,
  NavView,
} from "../../src/shared/permissions";

console.log("=================================================================");
console.log("   RBAC MASTER PERMISSIONS & WORKSPACES VALIDATION SUITE        ");
console.log("   Verification: All 6 Roles, 19 Views, Action Governance       ");
console.log("=================================================================\n");

const ROLES = ["SUPER_ADMIN", "MANAGEMENT", "IT_ADMIN", "FINANCE", "AUDITOR", "EMPLOYEE"];

// 1. Verify Default Landing Pages
console.log("--- 1. Testing Default Landing Pages ---");
assert.strictEqual(getDefaultLandingView("SUPER_ADMIN"), "management", "SUPER_ADMIN must land on management");
assert.strictEqual(getDefaultLandingView("MANAGEMENT"), "management", "MANAGEMENT must land on management");
assert.strictEqual(getDefaultLandingView("IT_ADMIN"), "operations", "IT_ADMIN must land on operations");
assert.strictEqual(getDefaultLandingView("FINANCE"), "financials", "FINANCE must land on financials");
assert.strictEqual(getDefaultLandingView("AUDITOR"), "audit", "AUDITOR must land on audit");
assert.strictEqual(getDefaultLandingView("EMPLOYEE"), "my_dashboard", "EMPLOYEE must land on my_dashboard");
console.log("  ✓ All 6 roles have correct default landing pages.\n");

// 2. Verify View Access & Rejection for SUPER_ADMIN
console.log("--- 2. Testing SUPER_ADMIN View Access ---");
const superAdminViews: NavView[] = [
  "management", "operations", "financials", "audit", "inventory",
  "employees", "assignments", "maintenance", "stock_opname", "reports",
  "audit_history", "companies", "users", "approvals", "settings", "profile"
];
for (const v of superAdminViews) {
  assert.strictEqual(isViewAllowed("SUPER_ADMIN", v), true, `SUPER_ADMIN must access ${v}`);
}
assert.strictEqual(canPerformAction("SUPER_ADMIN", "canManageUsers"), true, "SUPER_ADMIN can manage users");
assert.strictEqual(canPerformAction("SUPER_ADMIN", "canManageCompanies"), true, "SUPER_ADMIN can manage companies");
assert.strictEqual(canPerformAction("SUPER_ADMIN", "canCreateAssets"), true, "SUPER_ADMIN can create assets");
assert.strictEqual(canPerformAction("SUPER_ADMIN", "canEditFinancials"), true, "SUPER_ADMIN can edit financials");
console.log("  ✓ SUPER_ADMIN has full access to all 16 enterprise modules.\n");

// 3. Verify View Access & Rejection for MANAGEMENT
console.log("--- 3. Testing MANAGEMENT View Access & Boundaries ---");
const managementAllowed: NavView[] = [
  "management", "operations", "inventory", "employees", "financials",
  "assignments", "maintenance", "stock_opname", "audit", "reports", "profile"
];
const managementForbidden: NavView[] = ["users", "approvals", "companies", "settings", "my_dashboard", "my_assets"];
for (const v of managementAllowed) {
  assert.strictEqual(isViewAllowed("MANAGEMENT", v), true, `MANAGEMENT must access ${v}`);
}
for (const v of managementForbidden) {
  assert.strictEqual(isViewAllowed("MANAGEMENT", v), false, `MANAGEMENT must NOT access ${v}`);
}
assert.strictEqual(canPerformAction("MANAGEMENT", "canCreateAssets"), false, "MANAGEMENT cannot create assets");
assert.strictEqual(canPerformAction("MANAGEMENT", "canEditAssets"), false, "MANAGEMENT cannot edit assets");
assert.strictEqual(canPerformAction("MANAGEMENT", "canEditFinancials"), false, "MANAGEMENT cannot edit financials");
assert.strictEqual(canPerformAction("MANAGEMENT", "canManageUsers"), false, "MANAGEMENT cannot manage users");
assert.strictEqual(canPerformAction("MANAGEMENT", "canViewFinancials"), true, "MANAGEMENT can view financials (executive oversight)");
console.log("  ✓ MANAGEMENT has executive read-only oversight; strictly blocked from modifications and admin.\n");

// 4. Verify View Access & Rejection for IT_ADMIN
console.log("--- 4. Testing IT_ADMIN View Access & Financial Masking ---");
const itAdminAllowed: NavView[] = [
  "operations", "inventory", "employees", "assignments", "maintenance", "stock_opname", "reports", "profile"
];
const itAdminForbidden: NavView[] = ["financials", "audit", "audit_history", "companies", "users", "approvals", "settings", "my_dashboard"];
for (const v of itAdminAllowed) {
  assert.strictEqual(isViewAllowed("IT_ADMIN", v), true, `IT_ADMIN must access ${v}`);
}
for (const v of itAdminForbidden) {
  assert.strictEqual(isViewAllowed("IT_ADMIN", v), false, `IT_ADMIN must NOT access ${v}`);
}
assert.strictEqual(canPerformAction("IT_ADMIN", "canCreateAssets"), true, "IT_ADMIN can create assets");
assert.strictEqual(canPerformAction("IT_ADMIN", "canEditAssets"), true, "IT_ADMIN can edit hardware specs");
assert.strictEqual(canPerformAction("IT_ADMIN", "canAssignAssets"), true, "IT_ADMIN can assign assets");
assert.strictEqual(canPerformAction("IT_ADMIN", "canViewFinancials"), false, "IT_ADMIN must have financials masked");
assert.strictEqual(canPerformAction("IT_ADMIN", "canEditFinancials"), false, "IT_ADMIN cannot edit financials");
assert.strictEqual(canPerformAction("IT_ADMIN", "canManageUsers"), false, "IT_ADMIN cannot manage users");
console.log("  ✓ IT_ADMIN has full operational access; financials masked; zero user administration.\n");

// 5. Verify View Access & Rejection for FINANCE
console.log("--- 5. Testing FINANCE View Access & Hardware Restrictions ---");
const financeAllowed: NavView[] = ["financials", "inventory", "maintenance", "reports", "profile"];
const financeForbidden: NavView[] = ["operations", "audit", "audit_history", "employees", "assignments", "stock_opname", "companies", "users", "approvals", "settings", "my_dashboard"];
for (const v of financeAllowed) {
  assert.strictEqual(isViewAllowed("FINANCE", v), true, `FINANCE must access ${v}`);
}
for (const v of financeForbidden) {
  assert.strictEqual(isViewAllowed("FINANCE", v), false, `FINANCE must NOT access ${v}`);
}
assert.strictEqual(canPerformAction("FINANCE", "canViewFinancials"), true, "FINANCE can view financials");
assert.strictEqual(canPerformAction("FINANCE", "canEditFinancials"), true, "FINANCE can edit financials");
assert.strictEqual(canPerformAction("FINANCE", "canCreateAssets"), false, "FINANCE cannot create assets");
assert.strictEqual(canPerformAction("FINANCE", "canEditAssets"), false, "FINANCE cannot edit hardware specifications");
assert.strictEqual(canPerformAction("FINANCE", "canAssignAssets"), false, "FINANCE cannot assign assets");
assert.strictEqual(canPerformAction("FINANCE", "canManageUsers"), false, "FINANCE cannot manage users");
console.log("  ✓ FINANCE can edit financial data only; hardware edits, assignments, and user admin denied.\n");

// 6. Verify View Access & Rejection for AUDITOR
console.log("--- 6. Testing AUDITOR View Access & Audit Scope ---");
const auditorAllowed: NavView[] = [
  "audit", "stock_opname", "audit_history", "reports", "profile"
];
const auditorForbidden: NavView[] = ["inventory", "financials", "operations", "employees", "assignments", "maintenance", "companies", "users", "approvals", "settings", "my_dashboard"];
for (const v of auditorAllowed) {
  assert.strictEqual(isViewAllowed("AUDITOR", v), true, `AUDITOR must access ${v}`);
}
for (const v of auditorForbidden) {
  assert.strictEqual(isViewAllowed("AUDITOR", v), false, `AUDITOR must NOT access ${v}`);
}
assert.strictEqual(canPerformAction("AUDITOR", "canViewAssets"), false, "AUDITOR cannot view general inventory (audits via stock opname/logs)");
assert.strictEqual(canPerformAction("AUDITOR", "canManageStockOpname"), true, "AUDITOR can perform stock audit");
assert.strictEqual(canPerformAction("AUDITOR", "canReconcileStockOpname"), true, "AUDITOR can reconcile stock audit");
assert.strictEqual(canPerformAction("AUDITOR", "canViewFinancials"), false, "AUDITOR has financials masked");
assert.strictEqual(canPerformAction("AUDITOR", "canCreateAssets"), false, "AUDITOR cannot create assets");
assert.strictEqual(canPerformAction("AUDITOR", "canEditAssets"), false, "AUDITOR cannot edit assets");
assert.strictEqual(canPerformAction("AUDITOR", "canManageUsers"), false, "AUDITOR cannot manage users");
console.log("  ✓ AUDITOR has stock audit and compliance oversight; modifications and financials blocked.\n");

// 7. Verify View Access & Rejection for EMPLOYEE
console.log("--- 7. Testing EMPLOYEE Self-Service Isolation ---");
const employeeAllowed: NavView[] = ["my_dashboard", "my_assets", "my_asset_history", "profile"];
const employeeForbidden: NavView[] = [
  "management", "operations", "financials", "audit", "inventory", "employees",
  "assignments", "maintenance", "stock_opname", "reports", "audit_history",
  "companies", "users", "approvals", "settings"
];
for (const v of employeeAllowed) {
  assert.strictEqual(isViewAllowed("EMPLOYEE", v), true, `EMPLOYEE must access ${v}`);
}
for (const v of employeeForbidden) {
  assert.strictEqual(isViewAllowed("EMPLOYEE", v), false, `EMPLOYEE must NOT access ${v}`);
}
assert.strictEqual(canPerformAction("EMPLOYEE", "restrictedToOwnAssets"), true, "EMPLOYEE is strictly restricted to own assets");
assert.strictEqual(canPerformAction("EMPLOYEE", "canViewAssets"), false, "EMPLOYEE cannot view company inventory");
assert.strictEqual(canPerformAction("EMPLOYEE", "canViewAllEmployees"), false, "EMPLOYEE cannot view employee directory");
assert.strictEqual(canPerformAction("EMPLOYEE", "canManageUsers"), false, "EMPLOYEE cannot manage users");
assert.strictEqual(canPerformAction("EMPLOYEE", "canAccessSettings"), false, "EMPLOYEE cannot access settings");
console.log("  ✓ EMPLOYEE is strictly restricted to self-service workspace and own assigned equipment.\n");

// 8. Verify Financial Sanitization for All Roles
console.log("--- 8. Testing Financial Data Sanitization ---");
const rawAsset = {
  id: "asset-1",
  assetTag: "GMD-001",
  assetName: "ThinkPad T14",
  purchaseCost: 24500000,
  netBookValue: 18000000,
  accumulatedDepreciation: 6500000,
  usefulLifeMonths: 36,
  depreciationMethod: "STRAIGHT_LINE",
};

const superAdminAsset = sanitizeAssetForRole(rawAsset, "SUPER_ADMIN");
assert.strictEqual(superAdminAsset.purchaseCost, 24500000, "SUPER_ADMIN sees purchaseCost");
assert.strictEqual(superAdminAsset.netBookValue, 18000000, "SUPER_ADMIN sees netBookValue");

const managementAsset = sanitizeAssetForRole(rawAsset, "MANAGEMENT");
assert.strictEqual(managementAsset.purchaseCost, 24500000, "MANAGEMENT sees purchaseCost");

const financeAsset = sanitizeAssetForRole(rawAsset, "FINANCE");
assert.strictEqual(financeAsset.purchaseCost, 24500000, "FINANCE sees purchaseCost");

const itAdminAsset = sanitizeAssetForRole(rawAsset, "IT_ADMIN");
assert.strictEqual(itAdminAsset.purchaseCost, undefined, "IT_ADMIN purchaseCost is masked");
assert.strictEqual(itAdminAsset.netBookValue, undefined, "IT_ADMIN netBookValue is masked");

const auditorAsset = sanitizeAssetForRole(rawAsset, "AUDITOR");
assert.strictEqual(auditorAsset.purchaseCost, undefined, "AUDITOR purchaseCost is masked");

const employeeAsset = sanitizeAssetForRole(rawAsset, "EMPLOYEE");
assert.strictEqual(employeeAsset.purchaseCost, undefined, "EMPLOYEE purchaseCost is masked");
console.log("  ✓ Financial masking is strictly enforced for IT_ADMIN, AUDITOR, and EMPLOYEE.\n");

console.log("=================================================================");
console.log("  RBAC PERMISSIONS MATRIX TEST: ALL 8 TEST SUITES PASSED!       ");
console.log("=================================================================");
