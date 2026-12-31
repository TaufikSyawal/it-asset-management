import fs from "fs";
import path from "path";

const homeDir = process.env.HOME;
if (!homeDir) {
  console.error("ERROR: HOME environment variable is not set.");
  process.exit(1);
}

const backupDir =
  process.env.BACKUP_DIR ||
  path.join(homeDir, ".itams_backups", "itams_prod_backup_complete_verified");
const schemaPath = path.join(backupDir, "production_schema_objects.json");
const migrationPath = path.resolve(
  "supabase/migrations/20261119_user_management_hardening_v3.sql"
);

if (!fs.existsSync(schemaPath)) {
  console.error(`ERROR: Missing schema snapshot at ${schemaPath}`);
  process.exit(1);
}
if (!fs.existsSync(migrationPath)) {
  console.error(`ERROR: Missing migration SQL at ${migrationPath}`);
  process.exit(1);
}

const schemaObjects = JSON.parse(fs.readFileSync(schemaPath, "utf-8"));
const migrationSql = fs.readFileSync(migrationPath, "utf-8");

let failures = 0;
function check(cond, label) {
  if (cond) {
    console.log(`  ✓ PASS: ${label}`);
  } else {
    console.error(`  ✗ FAIL: ${label}`);
    failures++;
  }
}

console.log("=================================================================");
console.log("   RECONCILIATION: PRODUCTION SCHEMA vs HARDENING MIGRATION");
console.log("=================================================================\n");

const requiredTables = ["user_profiles", "companies", "employees", "assets", "asset_histories"];
for (const tbl of requiredTables) {
  check(
    schemaObjects.columns.some((c) => c.table_name === tbl),
    `Production schema includes base table public.${tbl}`
  );
}

const requiredSqlTokens = [
  "is_active",
  "approval_status",
  "user_role_history",
  "trg_prevent_unauthorized_profile_updates",
  "trg_protect_last_super_admin",
  "trg_log_user_profile_changes",
  "on_auth_user_created",
];
for (const token of requiredSqlTokens) {
  check(
    migrationSql.includes(token),
    `Migration SQL defines required object/column: ${token}`
  );
}

if (failures > 0) {
  console.error(`\nRECONCILIATION FAILED: ${failures} check(s) failed.`);
  process.exit(1);
}

console.log("\nRECONCILIATION PASSED: All schema & migration checks succeeded.");
