import { isViewAllowed, NavView, ActionKey, canPerformAction } from "../../src/shared/permissions";
import { UserRole } from "../../src/shared/types";
import { execSync } from "child_process";

console.log("=================================================================");
console.log("   DIRECT URL ACCESS & DIRECT API BYPASS VERIFICATION SUITE      ");
console.log("   Testing Client View Routing & Database Layer Tamper Resistance");
console.log("=================================================================\n");

let passed = 0;
let total = 0;

function assert(condition: boolean, msg: string, detail: string = "") {
  total++;
  if (condition) {
    console.log(`  ✓ PASS: ${msg}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${msg}`);
    if (detail) console.error(`    Detail: ${detail}`);
  }
}

function runPsqlWithError(sql: string): { ok: boolean; output?: string; error: string } {
  try {
    const res = execSync("psql -h localhost -d itams_test -v ON_ERROR_STOP=1 -q -t -A 2>&1", {
      input: sql,
      encoding: "utf-8",
    }).trim();
    return { ok: true, output: res, error: "" };
  } catch (err: any) {
    const errText = ((err.stderr ? err.stderr.toString() : "") + " " + (err.stdout ? err.stdout.toString() : "") + " " + (err.message || ""));
    return { ok: false, error: errText };
  }
}

// -------------------------------------------------------------
// 1. CLIENT ROUTING: DIRECT URL/VIEW TAMPERING ATTEMPTS
// -------------------------------------------------------------
console.log("--- 1. Client View Routing: Direct URL/View Tampering Attempts ---");

const restrictedAdminViews: NavView[] = ["users", "settings", "companies", "approvals"];
const nonAdminRoles: UserRole[] = ["MANAGEMENT", "IT_ADMIN", "FINANCE", "AUDITOR", "EMPLOYEE"];

for (const role of nonAdminRoles) {
  for (const view of restrictedAdminViews) {
    const allowed = isViewAllowed(role, view);
    assert(!allowed, `Direct view navigation by ${role} to "${view}" is strictly blocked (renders AccessDeniedView)`);
  }
}

// -------------------------------------------------------------
// 2. DIRECT API BYPASS: TAMPERING WITH USER PROFILES
// -------------------------------------------------------------
console.log("\n--- 2. Direct API Bypass: Tampering with user_profiles Table ---");

// 2.1 Employee attempting direct API PATCH to escalate own role
const empRoleTamper = runPsqlWithError(`
  set role authenticated;
  set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
  update public.user_profiles set role = 'SUPER_ADMIN' where id = '66666666-6666-6666-6666-666666666666';
`);
assert(!empRoleTamper.ok && (empRoleTamper.error.includes("Privilege Escalation Blocked") || empRoleTamper.error.includes("Super Admin")),
  "Direct API PATCH by Employee to escalate role is blocked by database trigger", empRoleTamper.error);

// 2.2 Employee attempting direct API PATCH to grant all companies
const empScopeTamper = runPsqlWithError(`
  set role authenticated;
  set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
  update public.user_profiles set all_companies = true where id = '66666666-6666-6666-6666-666666666666';
`);
assert(!empScopeTamper.ok && (empScopeTamper.error.includes("Privilege Escalation Blocked") || empScopeTamper.error.includes("Super Admin")),
  "Direct API PATCH by Employee to expand all_companies is blocked by database trigger", empScopeTamper.error);

// 2.3 IT Admin attempting direct API PATCH to grant themselves all_companies
const itScopeTamper = runPsqlWithError(`
  set role authenticated;
  set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
  update public.user_profiles set all_companies = true where id = '33333333-3333-3333-3333-333333333333';
`);
assert(!itScopeTamper.ok && (itScopeTamper.error.includes("Privilege Escalation Blocked") || itScopeTamper.error.includes("Super Admin")),
  "Direct API PATCH by IT Admin to expand company scope is blocked by database trigger", itScopeTamper.error);

// -------------------------------------------------------------
// 3. DIRECT API BYPASS: AUDIT TRAIL IMMUTABILITY
// -------------------------------------------------------------
console.log("\n--- 3. Direct API Bypass: Tampering with user_role_history ---");

const auditInsertTamper = runPsqlWithError(`
  set role authenticated;
  set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
  insert into public.user_role_history (user_id, user_email, action, notes)
  values ('11111111-1111-1111-1111-111111111111', 'fake@test.com', 'UPDATE', 'Forged audit record');
`);
assert(!auditInsertTamper.ok && (auditInsertTamper.error.includes("permission denied") || auditInsertTamper.error.includes("violates row-level security policy")),
  "Direct API INSERT into user_role_history is permanently blocked by permissions/RLS", auditInsertTamper.error);

const auditDeleteTamper = runPsqlWithError(`
  set role authenticated;
  set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
  delete from public.user_role_history;
`);
assert(!auditDeleteTamper.ok && (auditDeleteTamper.error.includes("permission denied") || auditDeleteTamper.error.includes("violates row-level security policy")),
  "Direct API DELETE on user_role_history is permanently blocked by permissions/RLS");

// -------------------------------------------------------------
// 4. DIRECT API BYPASS: COMPANY MANAGEMENT
// -------------------------------------------------------------
console.log("\n--- 4. Direct API Bypass: Tampering with companies Table ---");

const itCompanyCreateTamper = runPsqlWithError(`
  set role authenticated;
  set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
  insert into public.companies (id, code, name) values ('comp_hack', 'HACK', 'Hacked Entity');
`);
assert(!itCompanyCreateTamper.ok && itCompanyCreateTamper.error.includes("violates row-level security policy"),
  "Direct API INSERT on companies by non-Super Admin is blocked by RLS");

const empCompanyCreateTamper = runPsqlWithError(`
  set role authenticated;
  set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
  insert into public.companies (id, code, name) values ('comp_hack2', 'HACK2', 'Hacked Entity 2');
`);
assert(!empCompanyCreateTamper.ok && empCompanyCreateTamper.error.includes("violates row-level security policy"),
  "Direct API INSERT on companies by Employee is blocked by RLS");

console.log("\n=================================================================");
console.log(`  DIRECT ACCESS & BYPASS VERIFICATION: ${passed} / ${total} PASSED`);
console.log("=================================================================\n");

if (passed !== total) {
  process.exit(1);
}
