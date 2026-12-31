import {
  ROLE_PERMISSIONS,
  ROLE_ALLOWED_VIEWS,
  ROLE_METADATA,
  NavView,
  ActionKey,
  isViewAllowed,
  getDefaultLandingView,
  canPerformAction,
  sanitizeAssetForRole,
} from "../../src/shared/permissions";
import { UserRole, AssetDTO } from "../../src/shared/types";
import fs from "fs";
import path from "path";

let passed = 0;
let total = 0;

function assert(condition: boolean, msg: string) {
  total++;
  if (condition) {
    console.log(`  ✓ PASS: ${msg}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${msg}`);
  }
}

console.log("=================================================================");
console.log("   COMPREHENSIVE ROLE-BASED UI/UX & SECURITY VERIFICATION        ");
console.log("   Testing All 6 Roles Across Workspaces, Views & Guards         ");
console.log("=================================================================\n");

// -------------------------------------------------------------
// 1. WORKSPACE VERIFICATION: SUPER_ADMIN
// -------------------------------------------------------------
console.log("--- 1. SUPER_ADMIN Workspace Verification ---");
assert(getDefaultLandingView("SUPER_ADMIN") === "management", "SUPER_ADMIN default landing is 'management'");
const superAdminViews = ROLE_ALLOWED_VIEWS["SUPER_ADMIN"];
assert(superAdminViews.length === 16, `SUPER_ADMIN has full access to 16 views (count = ${superAdminViews.length})`);
assert(canPerformAction("SUPER_ADMIN", "canManageUsers"), "SUPER_ADMIN can manage users");
assert(canPerformAction("SUPER_ADMIN", "canCreateAssets"), "SUPER_ADMIN can create assets");
assert(canPerformAction("SUPER_ADMIN", "canEditAssets"), "SUPER_ADMIN can edit assets");
assert(canPerformAction("SUPER_ADMIN", "canEditFinancials"), "SUPER_ADMIN can edit financial data");
assert(canPerformAction("SUPER_ADMIN", "canArchiveAssets"), "SUPER_ADMIN can archive assets");
assert(canPerformAction("SUPER_ADMIN", "canViewFinancials"), "SUPER_ADMIN can view financial figures");
assert(canPerformAction("SUPER_ADMIN", "canExportAssets"), "SUPER_ADMIN can export assets");
assert(canPerformAction("SUPER_ADMIN", "canManageCompanies"), "SUPER_ADMIN can manage companies");
assert(canPerformAction("SUPER_ADMIN", "canAccessSettings"), "SUPER_ADMIN can access settings");

// -------------------------------------------------------------
// 2. WORKSPACE VERIFICATION: MANAGEMENT
// -------------------------------------------------------------
console.log("\n--- 2. MANAGEMENT Workspace Verification ---");
assert(getDefaultLandingView("MANAGEMENT") === "management", "MANAGEMENT default landing is 'management'");
assert(isViewAllowed("MANAGEMENT", "management"), "MANAGEMENT allowed view: management");
assert(isViewAllowed("MANAGEMENT", "operations"), "MANAGEMENT allowed view: operations");
assert(isViewAllowed("MANAGEMENT", "financials"), "MANAGEMENT allowed view: financials");
assert(isViewAllowed("MANAGEMENT", "audit"), "MANAGEMENT allowed view: audit");
assert(isViewAllowed("MANAGEMENT", "inventory"), "MANAGEMENT allowed view: inventory");
assert(isViewAllowed("MANAGEMENT", "reports"), "MANAGEMENT allowed view: reports");
assert(!isViewAllowed("MANAGEMENT", "users"), "MANAGEMENT strictly denied view: users");
assert(!isViewAllowed("MANAGEMENT", "settings"), "MANAGEMENT strictly denied view: settings");
assert(!isViewAllowed("MANAGEMENT", "companies"), "MANAGEMENT strictly denied view: companies");
assert(!isViewAllowed("MANAGEMENT", "approvals"), "MANAGEMENT strictly denied view: approvals");
assert(!canPerformAction("MANAGEMENT", "canCreateAssets"), "MANAGEMENT cannot create assets");
assert(!canPerformAction("MANAGEMENT", "canEditAssets"), "MANAGEMENT cannot edit hardware");
assert(!canPerformAction("MANAGEMENT", "canEditFinancials"), "MANAGEMENT cannot edit financials (read-only)");
assert(!canPerformAction("MANAGEMENT", "canArchiveAssets"), "MANAGEMENT cannot archive assets");
assert(canPerformAction("MANAGEMENT", "canViewFinancials"), "MANAGEMENT can view financial data");

// -------------------------------------------------------------
// 3. WORKSPACE VERIFICATION: IT_ADMIN
// -------------------------------------------------------------
console.log("\n--- 3. IT_ADMIN Workspace Verification ---");
assert(getDefaultLandingView("IT_ADMIN") === "operations", "IT_ADMIN default landing is 'operations'");
assert(isViewAllowed("IT_ADMIN", "operations"), "IT_ADMIN allowed view: operations");
assert(isViewAllowed("IT_ADMIN", "inventory"), "IT_ADMIN allowed view: inventory");
assert(isViewAllowed("IT_ADMIN", "employees"), "IT_ADMIN allowed view: employees");
assert(isViewAllowed("IT_ADMIN", "assignments"), "IT_ADMIN allowed view: assignments");
assert(isViewAllowed("IT_ADMIN", "maintenance"), "IT_ADMIN allowed view: maintenance");
assert(isViewAllowed("IT_ADMIN", "stock_opname"), "IT_ADMIN allowed view: stock_opname");
assert(!isViewAllowed("IT_ADMIN", "financials"), "IT_ADMIN strictly denied view: financials");
assert(!isViewAllowed("IT_ADMIN", "users"), "IT_ADMIN strictly denied view: users");
assert(!isViewAllowed("IT_ADMIN", "companies"), "IT_ADMIN strictly denied view: companies");
assert(canPerformAction("IT_ADMIN", "canCreateAssets"), "IT_ADMIN can create assets");
assert(canPerformAction("IT_ADMIN", "canEditAssets"), "IT_ADMIN can edit assets");
assert(!canPerformAction("IT_ADMIN", "canEditFinancials"), "IT_ADMIN cannot edit financial data");
assert(!canPerformAction("IT_ADMIN", "canViewFinancials"), "IT_ADMIN cannot view financial data (masked)");
assert(!canPerformAction("IT_ADMIN", "canManageUsers"), "IT_ADMIN cannot manage users");

// -------------------------------------------------------------
// 4. WORKSPACE VERIFICATION: FINANCE
// -------------------------------------------------------------
console.log("\n--- 4. FINANCE Workspace Verification ---");
assert(getDefaultLandingView("FINANCE") === "financials", "FINANCE default landing is 'financials'");
assert(isViewAllowed("FINANCE", "financials"), "FINANCE allowed view: financials");
assert(isViewAllowed("FINANCE", "inventory"), "FINANCE allowed view: inventory");
assert(isViewAllowed("FINANCE", "reports"), "FINANCE allowed view: reports");
assert(!isViewAllowed("FINANCE", "operations"), "FINANCE denied view: operations");
assert(!isViewAllowed("FINANCE", "assignments"), "FINANCE denied view: assignments");
assert(isViewAllowed("FINANCE", "maintenance"), "FINANCE allowed view: maintenance (cost tracking)");
assert(!isViewAllowed("FINANCE", "users"), "FINANCE denied view: users");
assert(canPerformAction("FINANCE", "canViewFinancials"), "FINANCE can view financials");
assert(canPerformAction("FINANCE", "canEditFinancials"), "FINANCE can edit financials");
assert(!canPerformAction("FINANCE", "canCreateAssets"), "FINANCE cannot create hardware assets");
assert(!canPerformAction("FINANCE", "canEditAssets"), "FINANCE cannot edit hardware specs");
assert(!canPerformAction("FINANCE", "canArchiveAssets"), "FINANCE cannot archive assets");

// -------------------------------------------------------------
// 5. WORKSPACE VERIFICATION: AUDITOR
// -------------------------------------------------------------
console.log("\n--- 5. AUDITOR Workspace Verification ---");
assert(getDefaultLandingView("AUDITOR") === "audit", "AUDITOR default landing is 'audit'");
assert(isViewAllowed("AUDITOR", "audit"), "AUDITOR allowed view: audit");
assert(isViewAllowed("AUDITOR", "stock_opname"), "AUDITOR allowed view: stock_opname");
assert(isViewAllowed("AUDITOR", "audit_history"), "AUDITOR allowed view: audit_history");
assert(isViewAllowed("AUDITOR", "reports"), "AUDITOR allowed view: reports");
assert(!isViewAllowed("AUDITOR", "financials"), "AUDITOR denied view: financials");
assert(!isViewAllowed("AUDITOR", "users"), "AUDITOR denied view: users");
assert(!isViewAllowed("AUDITOR", "inventory"), "AUDITOR strictly denied view: inventory");
assert(!canPerformAction("AUDITOR", "canViewAssets"), "AUDITOR cannot view general asset inventory (canViewAssets = false)");
assert(!canPerformAction("AUDITOR", "canCreateAssets"), "AUDITOR cannot create assets");
assert(!canPerformAction("AUDITOR", "canEditAssets"), "AUDITOR cannot edit hardware");
assert(!canPerformAction("AUDITOR", "canArchiveAssets"), "AUDITOR cannot delete assets");
assert(!canPerformAction("AUDITOR", "canViewFinancials"), "AUDITOR cannot view financials");
assert(canPerformAction("AUDITOR", "canReconcileStockOpname"), "AUDITOR can perform reconciliation");

// -------------------------------------------------------------
// 6. WORKSPACE VERIFICATION: EMPLOYEE
// -------------------------------------------------------------
console.log("\n--- 6. EMPLOYEE Workspace Verification ---");
assert(getDefaultLandingView("EMPLOYEE") === "my_dashboard", "EMPLOYEE default landing is 'my_dashboard'");
assert(isViewAllowed("EMPLOYEE", "my_dashboard"), "EMPLOYEE allowed view: my_dashboard");
assert(isViewAllowed("EMPLOYEE", "my_assets"), "EMPLOYEE allowed view: my_assets");
assert(isViewAllowed("EMPLOYEE", "my_asset_history"), "EMPLOYEE allowed view: my_asset_history");
assert(isViewAllowed("EMPLOYEE", "profile"), "EMPLOYEE allowed view: profile");
assert(!isViewAllowed("EMPLOYEE", "management"), "EMPLOYEE strictly blocked: management");
assert(!isViewAllowed("EMPLOYEE", "operations"), "EMPLOYEE strictly blocked: operations");
assert(!isViewAllowed("EMPLOYEE", "financials"), "EMPLOYEE strictly blocked: financials");
assert(!isViewAllowed("EMPLOYEE", "audit"), "EMPLOYEE strictly blocked: audit");
assert(!isViewAllowed("EMPLOYEE", "inventory"), "EMPLOYEE strictly blocked: inventory");
assert(!isViewAllowed("EMPLOYEE", "users"), "EMPLOYEE strictly blocked: users");
assert(!isViewAllowed("EMPLOYEE", "settings"), "EMPLOYEE strictly blocked: settings");
assert(!isViewAllowed("EMPLOYEE", "companies"), "EMPLOYEE strictly blocked: companies");
assert(!canPerformAction("EMPLOYEE", "canCreateAssets"), "EMPLOYEE cannot create assets");
assert(!canPerformAction("EMPLOYEE", "canEditAssets"), "EMPLOYEE cannot edit hardware");
assert(!canPerformAction("EMPLOYEE", "canViewFinancials"), "EMPLOYEE cannot view financials");
assert(canPerformAction("EMPLOYEE", "restrictedToOwnAssets"), "EMPLOYEE is strictly restricted to own assets");

// -------------------------------------------------------------
// 7. COMPONENT GUARD STATIC AUDIT
// -------------------------------------------------------------
console.log("\n--- 7. Component Guard Static Verification ---");

const sidebarSource = fs.readFileSync(path.resolve("src/frontend/components/Sidebar.tsx"), "utf-8");
assert(sidebarSource.includes("switch (currentRole)"), "Sidebar.tsx filters navigation items dynamically via switch (currentRole)");
assert(sidebarSource.includes("case \"SUPER_ADMIN\":"), "Sidebar.tsx has explicit SUPER_ADMIN workspace definition");
assert(sidebarSource.includes("case \"EMPLOYEE\":"), "Sidebar.tsx has explicit EMPLOYEE isolated self-service workspace");

const userMgmtSource = fs.readFileSync(path.resolve("src/frontend/components/UserManagement.tsx"), "utf-8");
assert(userMgmtSource.includes("currentUser?.role !== \"SUPER_ADMIN\""), "UserManagement.tsx immediately halts non-Super Admins");
assert(userMgmtSource.includes("<AccessDeniedView"), "UserManagement.tsx renders AccessDeniedView for non-Super Admins");

const settingsSource = fs.readFileSync(path.resolve("src/frontend/components/views/SettingsView.tsx"), "utf-8");
assert(settingsSource.includes("currentRole !== \"SUPER_ADMIN\""), "SettingsView.tsx immediately halts non-Super Admins");
assert(settingsSource.includes("<AccessDeniedView"), "SettingsView.tsx renders AccessDeniedView for non-Super Admins");

const assetModalSource = fs.readFileSync(path.resolve("src/frontend/components/AssetModal.tsx"), "utf-8");
assert(assetModalSource.includes("const permissions = ROLE_PERMISSIONS[currentRole];"), "AssetModal.tsx reads permissions from ROLE_PERMISSIONS[currentRole]");
assert(assetModalSource.includes("const canEditHardware = isEditing ? permissions.canEditAssets : permissions.canCreateAssets;"), "AssetModal.tsx guards hardware inputs with canEditAssets/canCreateAssets");
assert(assetModalSource.includes("const canEditFinancials = permissions.canEditFinancials;"), "AssetModal.tsx guards financial inputs with canEditFinancials");

const pageSource = fs.readFileSync(path.resolve("src/app/page.tsx"), "utf-8");
assert(pageSource.includes("isViewAllowed(currentRole, activeView)"), "page.tsx validates activeView using isViewAllowed()");
assert(pageSource.includes("<AccessDeniedView"), "page.tsx renders AccessDeniedView when route is unauthorized");

// -------------------------------------------------------------
// 8. DATA SANITIZATION VERIFICATION
// -------------------------------------------------------------
console.log("\n--- 8. Financial Data Sanitization Verification ---");
const rawAsset: AssetDTO = {
  id: "asset_test_1",
  assetTag: "GMD-LPT-001",
  isDuplicateTag: false,
  assetName: "Dell Latitude 5420",
  companyId: "comp_gmd",
  category: "LAPTOP",
  model: "Latitude 5420",
  cpu: "Intel Core i7",
  ram: "16GB",
  serialNumber: "SN-12345",
  status: "IN_USE",
  physicalCondition: "GOOD",
  location: "Jakarta Office",
  purchaseCost: 18500000,
  netBookValue: 12000000,
  accumulatedDepreciation: 6500000,
  usefulLifeMonths: 36,
  depreciationMethod: "STRAIGHT_LINE",
  depreciationStartDate: "2024-01-01",
  company: { id: "comp_gmd", code: "GMD", name: "GMD Resources" },
  createdAt: "2024-01-01T00:00:00Z",
  updatedAt: "2024-01-01T00:00:00Z",
  isArchived: false,
};

const itMasked = sanitizeAssetForRole(rawAsset, "IT_ADMIN");
assert(itMasked.purchaseCost === undefined, "IT_ADMIN: purchaseCost is stripped/undefined");
assert(itMasked.netBookValue === undefined, "IT_ADMIN: netBookValue is stripped/undefined");
assert(itMasked.serialNumber === "SN-12345", "IT_ADMIN: serialNumber is preserved");

const empMasked = sanitizeAssetForRole(rawAsset, "EMPLOYEE");
assert(empMasked.purchaseCost === undefined, "EMPLOYEE: purchaseCost is stripped/undefined");
assert(empMasked.netBookValue === undefined, "EMPLOYEE: netBookValue is stripped/undefined");

const finAsset = sanitizeAssetForRole(rawAsset, "FINANCE");
assert(finAsset.purchaseCost === 18500000, "FINANCE: purchaseCost is preserved");
assert(finAsset.netBookValue === 12000000, "FINANCE: netBookValue is preserved");

console.log("\n=================================================================");
console.log(`  ROLE-BASED UI VERIFICATION: ${passed} / ${total} PASSED`);
console.log("=================================================================\n");

if (passed !== total) {
  process.exit(1);
}
