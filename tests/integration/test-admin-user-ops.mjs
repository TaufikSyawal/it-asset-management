#!/usr/bin/env node
// =============================================================================
// Integration test for the admin-user-ops edge function.
// Calls the REAL function on a LOCAL Supabase stack and checks the results in
// the database. It replaces the hand-written logic copies that used to be in
// scripts/test-final-security-corrections.mjs (Suite 3).
//
// Prerequisites:
//   supabase start                                   (local stack, migrations applied)
//   supabase functions serve admin-user-ops          (function served locally)
//
// Run:
//   SUPABASE_URL=http://127.0.0.1:54321 \
//   SUPABASE_ANON_KEY=<anon key> SUPABASE_SERVICE_ROLE_KEY=<service role key> \
//   node scripts/test-admin-user-ops.mjs
//   (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY are read as fallbacks.)
//
// Safety: refuses any URL that is not localhost / 127.0.0.1, because it creates
// and deletes users. Every user it creates is deleted at the end.
// =============================================================================

const URL_BASE = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
const ANON = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

if (!URL_BASE || !ANON || !SERVICE) {
  console.error("Set SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(2);
}
const host = new URL(URL_BASE).hostname;
if (!["localhost", "127.0.0.1", "::1"].includes(host)) {
  console.error(`Refusing to run against ${host}: this test creates and deletes users. Use a local stack.`);
  process.exit(2);
}

const RUN = `ops${Date.now()}`;
const mail = (name) => `${RUN}-${name}@itam-test.local`;
const PW = `Test-${Math.random().toString(36).slice(2, 10)}A1`;
const FN = `${URL_BASE}/functions/v1/admin-user-ops`;
const createdAuthIds = new Set();

let passed = 0;
let failed = 0;
let skipped = 0;
function check(cond, msg, detail) {
  if (cond) {
    passed++;
    console.log(`  PASS  ${msg}`);
  } else {
    failed++;
    console.log(`  FAIL  ${msg}${detail !== undefined ? `\n        got: ${JSON.stringify(detail)}` : ""}`);
  }
}
function skip(msg) {
  skipped++;
  console.log(`  SKIP  ${msg}`);
}

// --- HTTP helpers -------------------------------------------------------------
async function http(method, url, { token, body, headers = {} } = {}) {
  const res = await fetch(url, {
    method,
    headers: {
      apikey: token === SERVICE ? SERVICE : ANON,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "Content-Type": "application/json",
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, body: json };
}

const fn = (token, body) => http("POST", FN, { token, body });
const rest = (path) => http("GET", `${URL_BASE}/rest/v1/${path}`, { token: SERVICE });
const patchProfile = (id, values) =>
  http("PATCH", `${URL_BASE}/rest/v1/user_profiles?id=eq.${id}`, { token: SERVICE, body: values });

async function adminCreateUser(email) {
  const r = await http("POST", `${URL_BASE}/auth/v1/admin/users`, {
    token: SERVICE,
    body: { email, password: PW, email_confirm: true },
  });
  if (r.status !== 200) throw new Error(`setup: create ${email} failed: ${JSON.stringify(r.body)}`);
  createdAuthIds.add(r.body.id);
  return r.body.id;
}

async function login(email, password = PW) {
  const r = await http("POST", `${URL_BASE}/auth/v1/token?grant_type=password`, { body: { email, password } });
  return { ok: r.status === 200 && !!r.body?.access_token, token: r.body?.access_token, body: r.body };
}

async function profile(email) {
  const r = await rest(`user_profiles?email=eq.${encodeURIComponent(email)}&select=*`);
  return Array.isArray(r.body) ? r.body[0] || null : null;
}

async function history(email) {
  const r = await rest(
    `user_role_history?user_email=eq.${encodeURIComponent(email)}&select=action,changed_by,old_role,new_role&order=created_at.asc`
  );
  return Array.isArray(r.body) ? r.body : [];
}

async function authUserExists(id) {
  const r = await http("GET", `${URL_BASE}/auth/v1/admin/users/${id}`, { token: SERVICE });
  return r.status === 200;
}

// --- Tests --------------------------------------------------------------------
async function main() {
  console.log(`admin-user-ops integration test against ${URL_BASE} (run ${RUN})\n`);

  // Setup: one Super Admin (A) and one approved employee (E)
  const adminEmail = mail("admin");
  const adminId = await adminCreateUser(adminEmail);
  await patchProfile(adminId, { role: "SUPER_ADMIN", approval_status: "APPROVED", all_companies: true, is_active: true });
  const empEmail = mail("employee");
  const empId = await adminCreateUser(empEmail);
  await patchProfile(empId, { approval_status: "APPROVED" });

  const A = await login(adminEmail);
  const E = await login(empEmail);
  if (!A.ok || !E.ok) throw new Error("setup: login failed");

  console.log("Caller checks");
  check((await fn(null, { action: "create_user" })).status === 401, "no token gives 401");
  const eRes = await fn(E.token, { action: "create_user", email: mail("x"), password: PW });
  check(eRes.status === 403, "non-admin caller gives 403", eRes);
  const unsupported = await fn(A.token, { action: "reconcile_orphans" });
  check(unsupported.status === 400, "removed action reconcile_orphans gives 400", unsupported);

  console.log("create_user");
  const c1 = mail("created");
  const cr = await fn(A.token, { action: "create_user", email: `  ${c1.toUpperCase()} `, password: PW, name: "Created" });
  check(cr.status === 201, "create_user gives 201", cr);
  createdAuthIds.add(cr.body?.user?.id);
  const cp = await profile(c1);
  check(cp?.role === "EMPLOYEE" && cp?.approval_status === "PENDING" && cp?.all_companies === false, "new user is EMPLOYEE, PENDING, no companies", cp);
  const ch = await history(c1);
  check(ch.length === 1 && ch[0].action === "CREATE" && ch[0].changed_by === adminId, "one CREATE audit row with the admin as actor", ch);
  check((await fn(A.token, { action: "create_user", email: c1, password: PW })).status === 400, "duplicate email gives 400");
  const shortPw = await fn(A.token, { action: "create_user", email: mail("short"), password: "short" });
  check(shortPw.status === 400 && !(await profile(mail("short"))), "password under 8 characters gives 400 and creates nothing", shortPw);

  console.log("invite_user");
  const i1 = mail("invited");
  const ir = await fn(A.token, { action: "invite_user", email: i1, role: "SUPER_ADMIN", allCompanies: true });
  check(ir.status === 200, "invite_user gives 200", ir);
  createdAuthIds.add(ir.body?.user?.id);
  const ip = await profile(i1);
  check(ip?.role === "EMPLOYEE" && ip?.approval_status === "PENDING" && ip?.all_companies === false, "a requested SUPER_ADMIN role is ignored", ip);
  const ih = await history(i1);
  check(ih[0]?.action === "CREATE" && ih[0]?.changed_by === adminId, "CREATE audit row with the admin as actor", ih);

  console.log("reset_password");
  const rr = await fn(A.token, { action: "reset_password", email: c1 });
  check(rr.status === 200 && rr.body?.audit_logged === true, "known email gives 200 and audit_logged", rr);
  const rh = (await history(c1)).filter((h) => h.action === "PASSWORD_RESET");
  check(rh.length === 1 && rh[0].changed_by === adminId, "PASSWORD_RESET audit row with the admin as actor", rh);
  const ru = await fn(A.token, { action: "reset_password", email: mail("nobody") });
  check(ru.status === 404, "unknown email gives 404", ru);

  console.log("toggle_user_status");
  const cId = cp.id;
  for (const bad of [undefined, "false", "true", 0, null]) {
    const body = { action: "toggle_user_status", userId: cId };
    if (bad !== undefined) body.isActive = bad;
    const r = await fn(A.token, body);
    check(r.status === 400, `isActive=${JSON.stringify(bad) ?? "missing"} gives 400`, r);
  }
  check((await profile(c1))?.is_active === true, "user still active after the rejected calls");
  const off = await fn(A.token, { action: "toggle_user_status", userId: cId, isActive: false });
  check(off.status === 200 && (await profile(c1))?.is_active === false, "isActive=false deactivates", off);
  const banned = await login(c1);
  check(!banned.ok, "deactivated user cannot sign in", banned.body?.msg || banned.body?.error_code);
  const on = await fn(A.token, { action: "toggle_user_status", userId: cId, isActive: true });
  check(on.status === 200 && (await login(c1)).ok, "isActive=true reactivates and sign-in works", on);
  const ghost = "11111111-2222-4333-8444-555555555555";
  const tg = await fn(A.token, { action: "toggle_user_status", userId: ghost, isActive: false });
  check(tg.status === 404, "unknown user gives 404", tg);

  console.log("delete_user");
  const s2 = mail("admin2");
  const s2r = await fn(A.token, { action: "create_user", email: s2, password: PW });
  const s2Id = s2r.body?.user?.id;
  createdAuthIds.add(s2Id);
  await patchProfile(s2Id, { role: "SUPER_ADMIN", approval_status: "APPROVED", all_companies: true });
  const dr = await fn(A.token, { action: "delete_user", userId: s2Id });
  check(dr.status === 200, "deleting a second Super Admin gives 200", dr);
  check(!(await profile(s2)) && !(await authUserExists(s2Id)), "profile and auth user are both gone");
  const dh = (await history(s2)).filter((h) => h.action === "DELETE");
  check(dh.length === 1 && dh[0].old_role === "SUPER_ADMIN" && dh[0].changed_by === adminId, "DELETE audit row keeps the real role and the actor", dh);
  check((await fn(A.token, { action: "delete_user", userId: ghost })).status === 404, "unknown user gives 404");
  check((await fn(A.token, { action: "delete_user", userId: "abc" })).status === 400, "invalid UUID gives 400");

  const activeAdmins = await rest("user_profiles?role=eq.SUPER_ADMIN&is_active=eq.true&select=id");
  if (Array.isArray(activeAdmins.body) && activeAdmins.body.length === 1) {
    const last = await fn(A.token, { action: "delete_user", userId: adminId });
    check(last.status === 400, "the last active Super Admin cannot be deleted", last);
  } else {
    skip(`last Super Admin protection: ${activeAdmins.body?.length ?? "?"} active Super Admins in this database`);
  }
}

async function cleanup() {
  for (const id of createdAuthIds) {
    if (!id) continue;
    await http("DELETE", `${URL_BASE}/auth/v1/admin/users/${id}`, { token: SERVICE });
  }
  const left = await rest(`user_profiles?email=like.${RUN}*&select=email`);
  const count = Array.isArray(left.body) ? left.body.length : "?";
  console.log(`\nCleanup: deleted ${createdAuthIds.size} test users, ${count} test profiles left.`);
}

let crashed = false;
try {
  await main();
} catch (err) {
  crashed = true;
  console.error("\nERROR:", err.message);
} finally {
  await cleanup();
}
console.log(`Result: ${passed} passed, ${failed} failed, ${skipped} skipped.`);
process.exit(crashed || failed > 0 ? 1 : 0);
