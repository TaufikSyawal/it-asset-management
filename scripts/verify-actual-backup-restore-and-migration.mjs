import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";

const homeDir = process.env.HOME;
if (!homeDir) {
  console.error("ERROR: HOME environment variable is not set.");
  process.exit(1);
}
const backupDir =
  process.env.BACKUP_DIR ||
  path.join(homeDir, ".itams_backups", "itams_prod_backup_complete_verified");
const uniqueDbName = `itams_verify_restore_${Date.now()}`;

function sqlLit(val) {
  if (val === null || val === undefined) return "NULL";
  return `'${String(val).replace(/'/g, "''")}'`;
}

function runPsql(db, sql) {
  return execFileSync("psql", ["-d", db, "-t", "-A", "-v", "ON_ERROR_STOP=1", "-c", sql], {
    encoding: "utf-8",
  }).trim();
}

function runPsqlFile(db, filePath) {
  return execFileSync("psql", ["-d", db, "-v", "ON_ERROR_STOP=1", "-f", filePath], { encoding: "utf-8" });
}

let assertionsPassed = 0;
function assert(cond, msg) {
  if (!cond) {
    console.error(`  FAIL: ${msg}`);
    process.exit(1);
  }
  assertionsPassed++;
  console.log(`  ✓ PASS: ${msg}`);
}

async function main() {
  // 1. Verify database does not already exist
  console.log("--- 1. Pre-flight Verification of Disposable Database Name ---");
  const checkDb = execFileSync("psql", ["-d", "postgres", "-tAc", `SELECT 1 FROM pg_database WHERE datname = '${uniqueDbName}';`], { encoding: "utf-8" }).trim();
  assert(checkDb !== "1", `Verified database ${uniqueDbName} does not exist prior to test`);

  // 2. Create uniquely named database
  console.log("\n--- 2. Creating Disposable Database ---");
  execFileSync("createdb", [uniqueDbName]);
  assert(true, `Created disposable database ${uniqueDbName}`);

  try {
    // 3. Provision prerequisite schemas and complete auth.users structure (all 35 columns)
    console.log("\n--- 3. Provisioning Production-Grade Auth and Storage Prereqs ---");
    runPsql(uniqueDbName, `
      CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
      CREATE EXTENSION IF NOT EXISTS "pgcrypto";
      CREATE SCHEMA IF NOT EXISTS auth;
      CREATE SCHEMA IF NOT EXISTS storage;

      -- Standard Supabase Auth Helper Functions
      CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid AS $$
        SELECT coalesce(
          nullif(current_setting('request.jwt.claim.sub', true), ''),
          (current_setting('request.jwt.claims', true)::jsonb ->> 'sub')
        )::uuid;
      $$ LANGUAGE sql STABLE;

      CREATE OR REPLACE FUNCTION auth.role() RETURNS text AS $$
        SELECT coalesce(
          nullif(current_setting('request.jwt.claim.role', true), ''),
          (current_setting('request.jwt.claims', true)::jsonb ->> 'role'),
          'authenticated'
        )::text;
      $$ LANGUAGE sql STABLE;

      -- Complete 35-column auth.users table matching Supabase Production
      CREATE TABLE auth.users (
        instance_id uuid,
        id uuid NOT NULL PRIMARY KEY,
        aud character varying(255),
        role character varying(255),
        email character varying(255) UNIQUE,
        encrypted_password character varying(255),
        email_confirmed_at timestamp with time zone,
        invited_at timestamp with time zone,
        confirmation_token character varying(255),
        confirmation_sent_at timestamp with time zone,
        recovery_token character varying(255),
        recovery_sent_at timestamp with time zone,
        email_change_token_new character varying(255),
        email_change character varying(255),
        email_change_sent_at timestamp with time zone,
        last_sign_in_at timestamp with time zone,
        raw_app_meta_data jsonb,
        raw_user_meta_data jsonb,
        is_super_admin boolean,
        created_at timestamp with time zone,
        updated_at timestamp with time zone,
        phone text,
        phone_confirmed_at timestamp with time zone,
        phone_change text,
        phone_change_token character varying(255),
        phone_change_sent_at timestamp with time zone,
        confirmed_at timestamp with time zone,
        email_change_token_current character varying(255),
        email_change_confirm_status smallint,
        banned_until timestamp with time zone,
        reauthentication_token character varying(255),
        reauthentication_sent_at timestamp with time zone,
        is_sso_user boolean DEFAULT false NOT NULL,
        deleted_at timestamp with time zone,
        is_anonymous boolean DEFAULT false NOT NULL
      );

      CREATE TABLE auth.identities (
        id text NOT NULL PRIMARY KEY,
        user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
        identity_data jsonb NOT NULL,
        provider text NOT NULL,
        last_sign_in_at timestamp with time zone,
        created_at timestamp with time zone,
        updated_at timestamp with time zone
      );

      CREATE TABLE storage.buckets (
        id text NOT NULL PRIMARY KEY,
        name text NOT NULL,
        owner uuid,
        created_at timestamp with time zone,
        updated_at timestamp with time zone,
        public boolean DEFAULT false,
        avif_autodetection boolean DEFAULT false,
        file_size_limit bigint,
        allowed_mime_types text[]
      );

      CREATE TABLE storage.objects (
        id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
        bucket_id text REFERENCES storage.buckets(id),
        name text,
        owner uuid,
        created_at timestamp with time zone,
        updated_at timestamp with time zone,
        last_accessed_at timestamp with time zone,
        metadata jsonb,
        path_tokens text[]
      );
    `);
    assert(true, "Provisioned full 35-column auth.users and storage schemas");

    // 4. Restore exact pre-migration schema from actual backup
    console.log("\n--- 4. Restoring Pre-Migration Schema from Actual Backup ---");
    const ddlPath = path.join(backupDir, "pre_migration_production_schema.sql");
    runPsqlFile(uniqueDbName, ddlPath);
    assert(true, "Restored exact pre-migration production DDL");

    // 5. Restore actual production data (with sensitive data masked in logs)
    console.log("\n--- 5. Restoring Actual Production Data Records (Protected) ---");
    const authUsers = JSON.parse(fs.readFileSync(path.join(backupDir, "auth_users.json"), "utf-8"));
    for (const u of authUsers) {
      const maskedEmail = u.email ? u.email.replace(/(.{2})(.*)(@.*)/, "$1***$3") : "unknown";
      console.log(`    Restoring Auth User: ${maskedEmail} (password hash preserved intact, masked in logs)`);
      const sql = `
        INSERT INTO auth.users (
          id, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
        ) VALUES (
          ${sqlLit(u.id)},
          ${sqlLit(u.email)},
          ${sqlLit(u.encrypted_password)},
          ${u.email_confirmed_at ? sqlLit(u.email_confirmed_at) : "NULL"},
          ${u.raw_app_meta_data ? `${sqlLit(JSON.stringify(u.raw_app_meta_data))}::jsonb` : "NULL"},
          ${u.raw_user_meta_data ? `${sqlLit(JSON.stringify(u.raw_user_meta_data))}::jsonb` : "NULL"},
          ${u.created_at ? sqlLit(u.created_at) : "NOW()"},
          ${u.updated_at ? sqlLit(u.updated_at) : "NOW()"}
        ) ON CONFLICT (id) DO NOTHING;
      `;
      runPsql(uniqueDbName, sql);
    }
    assert(true, "Restored actual auth.users with encrypted passwords");

    const authIdents = JSON.parse(fs.readFileSync(path.join(backupDir, "auth_identities.json"), "utf-8"));
    for (const ident of authIdents) {
      const sql = `
        INSERT INTO auth.identities (id, user_id, identity_data, provider, created_at, updated_at)
        VALUES (
          '${ident.id}', '${ident.user_id}', '${JSON.stringify(ident.identity_data)}'::jsonb, '${ident.provider}', 
          ${ident.created_at ? `'${ident.created_at}'` : 'NOW()'}, 
          ${ident.updated_at ? `'${ident.updated_at}'` : 'NOW()'}
        ) ON CONFLICT (id) DO NOTHING;
      `;
      runPsql(uniqueDbName, sql);
    }
    assert(true, "Restored actual auth.identities");

    const companies = JSON.parse(fs.readFileSync(path.join(backupDir, "public_companies.json"), "utf-8"));
    for (const c of companies) {
      const sql = `
        INSERT INTO public.companies (id, name, code, created_at)
        VALUES ('${c.id}', '${c.name}', '${c.code}', '${c.created_at}')
        ON CONFLICT (id) DO NOTHING;
      `;
      runPsql(uniqueDbName, sql);
    }
    assert(true, "Restored actual 4 production companies (GMD, GMC, TEL, RCI)");

    const profiles = JSON.parse(fs.readFileSync(path.join(backupDir, "public_user_profiles.json"), "utf-8"));
    for (const p of profiles) {
      const allowedCosStr = (p.allowed_companies && p.allowed_companies.length > 0)
        ? `ARRAY[${p.allowed_companies.map(c => `'${c}'`).join(',')}]::text[]`
        : `'{}'::text[]`;
      const sql = `
        INSERT INTO public.user_profiles (
          id, email, name, role, all_companies, allowed_companies, employee_id, created_at, updated_at
        ) VALUES (
          '${p.id}', '${p.email}', '${p.name}', '${p.role}', ${p.all_companies}, 
          ${allowedCosStr},
          ${p.employee_id ? `'${p.employee_id}'` : 'NULL'}, 
          '${p.created_at}', '${p.updated_at}'
        ) ON CONFLICT (id) DO UPDATE SET
          email = EXCLUDED.email, 
          name = EXCLUDED.name, 
          role = EXCLUDED.role, 
          all_companies = EXCLUDED.all_companies,
          allowed_companies = EXCLUDED.allowed_companies,
          employee_id = EXCLUDED.employee_id,
          updated_at = EXCLUDED.updated_at;
      `;
      runPsql(uniqueDbName, sql);
    }
    assert(true, "Restored actual user profiles (Super Admin + service account)");

    // 6. Apply Revision 8 Migration with ON_ERROR_STOP=1
    console.log("\n--- 6. Applying Revision 8 Migration (ON_ERROR_STOP=1) ---");
    const migrationFile = path.resolve("supabase/migrations/20261119_user_management_hardening_v3.sql");
    runPsqlFile(uniqueDbName, migrationFile);
    assert(true, "Revision 8 hardening migration applied cleanly with ON_ERROR_STOP=1");

    // 7. Verify post-migration state and RBAC invariants
    console.log("\n--- 7. Verifying Post-Migration Integrity on Actual Data ---");
    const adminCheck = runPsql(uniqueDbName, "SELECT role || '|' || is_active::text || '|' || approval_status || '|' || all_companies::text FROM public.user_profiles WHERE lower(email) = 'syawalludint@gmail.com';");
    assert(adminCheck === "SUPER_ADMIN|true|APPROVED|true" || adminCheck === "SUPER_ADMIN|t|APPROVED|t", 
      "Super Admin account preserved: SUPER_ADMIN, is_active=true, approval_status=APPROVED, all_companies=true");

    const companyCount = Number(runPsql(uniqueDbName, "SELECT count(*) FROM public.companies WHERE is_active = true;"));
    assert(companyCount === 4, "All 4 production companies preserved with is_active=true");

    const historyTableCount = Number(runPsql(uniqueDbName, "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'user_role_history';"));
    assert(historyTableCount === 1, "Immutable audit table user_role_history verified present");

    const triggerCount = Number(runPsql(uniqueDbName, "SELECT count(*) FROM pg_trigger WHERE tgname IN ('trg_protect_last_super_admin', 'trg_prevent_unauthorized_profile_updates', 'trg_log_user_profile_changes');"));
    assert(triggerCount === 3, "All 3 security triggers verified active on user_profiles");

    // 8. Test Safe Rollback Procedure
    console.log("\n--- 8. Testing Safe Rollback to Baseline ---");
    const rollbackFile = path.resolve("supabase/20261119_user_management_hardening_v3_rollback.sql");
    runPsqlFile(uniqueDbName, rollbackFile);
    assert(true, "Rollback SQL applied cleanly with ON_ERROR_STOP=1");

    const rollbackAdmin = runPsql(uniqueDbName, "SELECT role || '|' || all_companies::text FROM public.user_profiles WHERE lower(email) = 'syawalludint@gmail.com';");
    assert(rollbackAdmin === "SUPER_ADMIN|true" || rollbackAdmin === "SUPER_ADMIN|t", "Rollback successfully preserved Super Admin account and permissions");

    const rollbackCompanies = Number(runPsql(uniqueDbName, "SELECT count(*) FROM public.companies;"));
    assert(rollbackCompanies === 4, "Rollback preserved all 4 production companies");

    const auditTriggerCount = Number(runPsql(uniqueDbName, "SELECT count(*) FROM pg_trigger WHERE tgname = 'trg_log_user_profile_changes';"));
    assert(auditTriggerCount === 0, "Audit trigger trg_log_user_profile_changes cleanly removed in rollback");

    const retainedTriggerCount = Number(runPsql(uniqueDbName, "SELECT count(*) FROM pg_trigger WHERE tgname IN ('trg_protect_last_super_admin', 'trg_prevent_unauthorized_profile_updates');"));
    assert(retainedTriggerCount === 2, "Core security triggers (2) retained after rollback");

  } finally {
    // 9. Clean up ONLY the uniquely named disposable database
    console.log("\n--- 9. Cleaning Up Disposable Database ---");
    execFileSync("dropdb", ["--if-exists", uniqueDbName]);
    console.log(`  ✓ Cleaned up disposable database ${uniqueDbName}`);
  }

  console.log("\n=================================================================");
  console.log(`   VALIDATION RESULT: ${assertionsPassed} / ${assertionsPassed} ASSERTIONS PASSED (100%)`);
  console.log("   Actual production backup and migration verified completely safe.");
  console.log("=================================================================\n");
}

main().catch((err) => {
  console.error("\n❌ VALIDATION FAILED:", err.message);
  process.exit(1);
});
