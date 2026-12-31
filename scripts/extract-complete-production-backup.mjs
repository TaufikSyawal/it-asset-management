import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execFileSync } from "child_process";

const homeDir = process.env.HOME;
if (!homeDir) {
  console.error("ERROR: HOME environment variable is not set.");
  process.exit(1);
}
const backupRoot = path.join(homeDir, ".itams_backups");
const timestamp = new Date().toISOString().replace(/[-:T.]/g, "").slice(0, 14);
const finalBackupDir = process.env.BACKUP_DIR || path.join(backupRoot, `itams_prod_backup_${timestamp}`);
const backupDir = path.join(backupRoot, `.tmp_extract_${timestamp}_${process.pid}`);
const storageFilesDir = path.join(backupDir, "storage_files");

fs.mkdirSync(storageFilesDir, { recursive: true, mode: 0o700 });
fs.chmodSync(backupRoot, 0o700);
fs.chmodSync(backupDir, 0o700);
fs.chmodSync(storageFilesDir, 0o700);

console.log("=================================================================");
console.log("   COMPLETE PRODUCTION SCHEMA & DATA EXTRACTION (READ-ONLY)");
console.log(`   Destination: ${backupDir}`);
console.log("   Project: dhwtybzvkhcsqzrtgohn (Tokyo)");
console.log("   Timestamp: " + new Date().toISOString());
console.log("=================================================================\n");

function runRemoteQuery(sql) {
  const output = execFileSync(
    "supabase",
    ["db", "query", "--remote", "--read-only", sql, "--output-format", "json"],
    { encoding: "utf-8", maxBuffer: 256 * 1024 * 1024 }
  );
  try {
    const parsed = JSON.parse(output);
    return parsed.rows || [];
  } catch (err) {
    throw new Error(`Failed to parse query output: ${err.message}\nOutput: ${output.slice(0, 500)}`);
  }
}

async function main() {
  const manifest = {
    timestamp: new Date().toISOString(),
    project_ref: "dhwtybzvkhcsqzrtgohn",
    region: "ap-northeast-1 (Tokyo)",
    backup_directory: backupDir,
    schema: {},
    tables: {},
    storage: {},
    checksums: {},
  };

  // --- 1. EXTRACT SCHEMA DEFINITIONS ---
  console.log("--- 1. Extracting Complete PostgreSQL Schema Definitions ---");

  // 1a. Enum Types
  const enumSql = `
    SELECT 
      t.typname, 
      json_agg(e.enumlabel ORDER BY e.enumsortorder) AS labels
    FROM pg_type t 
    JOIN pg_enum e ON t.oid = e.enumtypid 
    JOIN pg_namespace n ON t.typnamespace = n.oid
    WHERE n.nspname = 'public'
    GROUP BY t.typname
    ORDER BY t.typname;
  `;
  const enumTypes = runRemoteQuery(enumSql);
  manifest.schema.enums_count = enumTypes.length;
  console.log(`  ✓ Extracted ${enumTypes.length} custom enum types`);

  // 1b. Table columns (Base tables only, excluding views, with exact formatted types)
  const colsSql = `
    SELECT c.table_name, c.column_name, c.ordinal_position, c.data_type, c.udt_name,
           c.is_nullable, c.column_default,
           format_type(a.atttypid, a.atttypmod) AS formatted_type
    FROM information_schema.columns c
    JOIN information_schema.tables t ON c.table_schema = t.table_schema AND c.table_name = t.table_name
    JOIN pg_class cl ON cl.relname = c.table_name
    JOIN pg_namespace n ON n.oid = cl.relnamespace AND n.nspname = c.table_schema
    JOIN pg_attribute a ON a.attrelid = cl.oid AND a.attname = c.column_name
    WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
    ORDER BY c.table_name, c.ordinal_position;
  `;
  const columns = runRemoteQuery(colsSql);
  manifest.schema.columns_count = columns.length;
  console.log(`  ✓ Extracted ${columns.length} columns across public tables`);

  // 1b. Constraints (PK, FK, Unique, Check)
  const constrSql = `
    SELECT 
      cl.relname AS table_name,
      c.conname AS constraint_name,
      c.contype AS constraint_type,
      pg_get_constraintdef(c.oid) AS definition
    FROM pg_constraint c
    JOIN pg_class cl ON c.conrelid = cl.oid
    JOIN pg_namespace n ON cl.relnamespace = n.oid
    WHERE n.nspname = 'public'
    ORDER BY cl.relname, c.conname;
  `;
  const constraints = runRemoteQuery(constrSql);
  manifest.schema.constraints_count = constraints.length;
  console.log(`  ✓ Extracted ${constraints.length} table constraints`);

  // 1c. Indexes
  const idxSql = `
    SELECT tablename, indexname, indexdef
    FROM pg_indexes
    WHERE schemaname = 'public'
    ORDER BY tablename, indexname;
  `;
  const indexes = runRemoteQuery(idxSql);
  manifest.schema.indexes_count = indexes.length;
  console.log(`  ✓ Extracted ${indexes.length} indexes`);

  // 1d. Functions
  const funcSql = `
    SELECT 
      p.proname AS function_name,
      pg_get_functiondef(p.oid) AS definition
    FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'public'
    ORDER BY p.proname;
  `;
  const functions = runRemoteQuery(funcSql);
  manifest.schema.functions_count = functions.length;
  console.log(`  ✓ Extracted ${functions.length} function definitions`);

  // 1e. Triggers (public and auth)
  const trigSql = `
    SELECT 
      n.nspname AS schema_name,
      c.relname AS table_name,
      t.tgname AS trigger_name,
      pg_get_triggerdef(t.oid) AS definition
    FROM pg_trigger t
    JOIN pg_class c ON t.tgrelid = c.oid
    JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE n.nspname IN ('public', 'auth') AND NOT t.tgisinternal
    ORDER BY n.nspname, c.relname, t.tgname;
  `;
  const triggers = runRemoteQuery(trigSql);
  manifest.schema.triggers_count = triggers.length;
  console.log(`  ✓ Extracted ${triggers.length} triggers (public & auth)`);

  // 1f. Policies (RLS for public & storage.objects)
  const polSql = `
    SELECT 
      schemaname,
      tablename,
      policyname,
      permissive,
      roles,
      cmd,
      qual,
      with_check
    FROM pg_policies
    WHERE schemaname IN ('public', 'storage')
    ORDER BY schemaname, tablename, policyname;
  `;
  const policies = runRemoteQuery(polSql);
  manifest.schema.policies_count = policies.length;
  console.log(`  ✓ Extracted ${policies.length} RLS policies`);

  // 1g. Views
  const viewSql = `
    SELECT 
      c.relname AS table_name,
      c.reloptions AS reloptions,
      pg_get_viewdef(c.oid, true) AS view_definition
    FROM pg_class c
    JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE n.nspname = 'public' AND c.relkind = 'v'
    ORDER BY c.relname;
  `;
  const views = runRemoteQuery(viewSql);
  manifest.schema.views_count = views.length;
  console.log(`  ✓ Extracted ${views.length} views`);

  // 1h. Table grants
  const grantsSql = `
    SELECT grantee, table_name, privilege_type
    FROM information_schema.role_table_grants
    WHERE table_schema = 'public' AND grantee IN ('anon', 'authenticated', 'service_role')
    ORDER BY table_name, grantee, privilege_type;
  `;
  const grants = runRemoteQuery(grantsSql);
  manifest.schema.grants_count = grants.length;
  console.log(`  ✓ Extracted ${grants.length} table role grants`);

  // Save schema JSON objects
  const schemaObjects = {
    enumTypes,
    columns,
    constraints,
    indexes,
    functions,
    triggers,
    policies,
    views,
    grants
  };
  const schemaJsonFile = path.join(backupDir, "production_schema_objects.json");
  fs.writeFileSync(schemaJsonFile, JSON.stringify(schemaObjects, null, 2), { mode: 0o600 });

  // Generate standalone DDL SQL script from actual production schema
  let ddlSql = `-- =============================================================================\n`;
  ddlSql += `-- EXACT REMOTE PRODUCTION PRE-MIGRATION SCHEMA DDL\n`;
  ddlSql += `-- Extracted via Supabase Management API: ${new Date().toISOString()}\n`;
  ddlSql += `-- Project: dhwtybzvkhcsqzrtgohn (ap-northeast-1)\n`;
  ddlSql += `-- =============================================================================\n\n`;

  // Enum types
  ddlSql += `-- 1. Enum Types\n`;
  for (const en of enumTypes) {
    const labelsStr = en.labels.map(l => `'${l}'`).join(', ');
    ddlSql += `DO $$ BEGIN\n  CREATE TYPE public.${en.typname} AS ENUM (${labelsStr});\nEXCEPTION WHEN duplicate_object THEN null; END $$;\n\n`;
  }

  // Tables
  ddlSql += `-- 2. Public Tables\n`;
  const tableNames = [...new Set(columns.map(c => c.table_name))];
  for (const tName of tableNames) {
    const tCols = columns.filter(c => c.table_name === tName);
    ddlSql += `CREATE TABLE IF NOT EXISTS public.${tName} (\n`;
    const colDefs = tCols.map(c => {
      const typeStr = c.formatted_type || c.udt_name.toUpperCase();
      let def = `  ${c.column_name} ${typeStr}`;
      if (c.is_nullable === 'NO') def += ' NOT NULL';
      if (c.column_default) def += ` DEFAULT ${c.column_default}`;
      return def;
    });
    ddlSql += colDefs.join(',\n') + '\n);\n\n';
  }

  // Constraints: Separate PK/Unique/Check from Foreign Keys
  ddlSql += `-- 3. Primary Key, Unique, and Check Constraints\n`;
  const pkUniqueConstraints = constraints.filter(c => ['p', 'u', 'c'].includes(c.constraint_type));
  for (const c of pkUniqueConstraints) {
    ddlSql += `ALTER TABLE public.${c.table_name} DROP CONSTRAINT IF EXISTS ${c.constraint_name};\n`;
    ddlSql += `ALTER TABLE public.${c.table_name} ADD CONSTRAINT ${c.constraint_name} ${c.definition};\n`;
  }
  ddlSql += '\n';

  // Functions (Defined BEFORE Foreign Keys, Views, and Policies that reference them)
  ddlSql += `-- 4. PostgreSQL Functions\n`;
  for (const fn of functions) {
    ddlSql += `${fn.definition};\n\n`;
  }

  // Foreign Key Constraints
  ddlSql += `-- 5. Foreign Key Constraints\n`;
  const fkConstraints = constraints.filter(c => c.constraint_type === 'f');
  for (const c of fkConstraints) {
    ddlSql += `ALTER TABLE public.${c.table_name} DROP CONSTRAINT IF EXISTS ${c.constraint_name};\n`;
    ddlSql += `ALTER TABLE public.${c.table_name} ADD CONSTRAINT ${c.constraint_name} ${c.definition};\n`;
  }
  ddlSql += '\n';

  // Indexes (non-constraint)
  ddlSql += `-- 6. Indexes\n`;
  for (const idx of indexes) {
    if (!constraints.some(c => c.constraint_name === idx.indexname)) {
      ddlSql += `${idx.indexdef};\n`;
    }
  }
  ddlSql += '\n';

  // Views
  ddlSql += `-- 7. Views\n`;
  for (const v of views) {
    const opts = Array.isArray(v.reloptions) && v.reloptions.length > 0
      ? ` WITH (${v.reloptions.join(', ')})`
      : '';
    ddlSql += `CREATE OR REPLACE VIEW public.${v.table_name}${opts} AS\n${v.view_definition};\n\n`;
  }

  // RLS enablement
  ddlSql += `-- 8. Row Level Security Enablement\n`;
  for (const tName of tableNames) {
    ddlSql += `ALTER TABLE public.${tName} ENABLE ROW LEVEL SECURITY;\n`;
  }
  ddlSql += '\n';

  // Policies
  ddlSql += `-- 9. Row Level Security Policies\n`;
  for (const pol of policies) {
    let rolesStr = 'public';
    if (Array.isArray(pol.roles)) {
      rolesStr = pol.roles.join(', ');
    } else if (typeof pol.roles === 'string') {
      rolesStr = pol.roles.replace(/[{}]/g, '').trim() || 'public';
    }
    const schemaPrefix = pol.schemaname || 'public';
    ddlSql += `DROP POLICY IF EXISTS "${pol.policyname}" ON ${schemaPrefix}.${pol.tablename};\n`;
    ddlSql += `CREATE POLICY "${pol.policyname}" ON ${schemaPrefix}.${pol.tablename}\n`;
    ddlSql += `  AS ${pol.permissive}\n`;
    ddlSql += `  FOR ${pol.cmd}\n`;
    ddlSql += `  TO ${rolesStr}\n`;
    if (pol.qual) ddlSql += `  USING (${pol.qual})\n`;
    if (pol.with_check) ddlSql += `  WITH CHECK (${pol.with_check})\n`;
    ddlSql += `;\n\n`;
  }

  // Triggers
  ddlSql += `-- 10. Triggers\n`;
  for (const trg of triggers) {
    ddlSql += `${trg.definition};\n\n`;
  }

  // Grants
  ddlSql += `-- 11. Table Grants\n`;
  for (const g of grants) {
    ddlSql += `GRANT ${g.privilege_type} ON public.${g.table_name} TO ${g.grantee};\n`;
  }

  const ddlFile = path.join(backupDir, "pre_migration_production_schema.sql");
  fs.writeFileSync(ddlFile, ddlSql, { mode: 0o600 });
  console.log(`  ✓ Generated standalone production DDL: ${path.basename(ddlFile)} (${fs.statSync(ddlFile).size} bytes)`);

  // --- 2. EXTRACT ACTUAL PRODUCTION DATA ---
  console.log("\n--- 2. Extracting Actual Production Data Records ---");
  const tablesToBackup = [
    { 
      name: "auth_users", 
      query: `SELECT json_agg(t) FROM (
        SELECT id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
               invited_at, confirmation_token, recovery_token, email_change_token_new,
               email_change, last_sign_in_at, raw_app_meta_data, raw_user_meta_data,
               is_super_admin, created_at, updated_at, phone, phone_confirmed_at,
               phone_change, confirmed_at, banned_until, is_sso_user, deleted_at, is_anonymous
        FROM auth.users
      ) t;` 
    },
    { 
      name: "auth_identities", 
      query: `SELECT json_agg(t) FROM (
        SELECT id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at
        FROM auth.identities
      ) t;` 
    },
    { name: "public_user_profiles", query: "SELECT json_agg(t) FROM (SELECT * FROM public.user_profiles) t;" },
    { name: "public_user_role_history", query: "SELECT json_agg(t) FROM (SELECT * FROM public.user_role_history) t;" },
    { name: "public_companies", query: "SELECT json_agg(t) FROM (SELECT * FROM public.companies) t;" },
    { name: "public_employees", query: "SELECT json_agg(t) FROM (SELECT * FROM public.employees) t;" },
    { name: "public_assets", query: "SELECT json_agg(t) FROM (SELECT * FROM public.assets) t;" },
    { name: "public_asset_assignments", query: "SELECT json_agg(t) FROM (SELECT * FROM public.asset_assignments) t;" },
    { name: "public_asset_photos", query: "SELECT json_agg(t) FROM (SELECT * FROM public.asset_photos) t;" },
    { name: "public_asset_histories", query: "SELECT json_agg(t) FROM (SELECT * FROM public.asset_histories) t;" },
    { name: "public_stock_opname_sessions", query: "SELECT json_agg(t) FROM (SELECT * FROM public.stock_opname_sessions) t;" },
    { name: "public_stock_opname_items", query: "SELECT json_agg(t) FROM (SELECT * FROM public.stock_opname_items) t;" },
    { name: "storage_buckets", query: "SELECT json_agg(t) FROM (SELECT * FROM storage.buckets) t;" },
    { name: "storage_objects", query: "SELECT json_agg(t) FROM (SELECT * FROM storage.objects) t;" },
  ];

  for (const item of tablesToBackup) {
    const rows = runRemoteQuery(item.query);
    const data = rows[0]?.json_agg || [];
    const count = Array.isArray(data) ? data.length : 0;
    manifest.tables[item.name] = count;

    const outFile = path.join(backupDir, `${item.name}.json`);
    fs.writeFileSync(outFile, JSON.stringify(data, null, 2), { mode: 0o600 });
    const size = fs.statSync(outFile).size;
    const sha = crypto.createHash("sha256").update(fs.readFileSync(outFile)).digest("hex");
    manifest.checksums[`${item.name}.json`] = sha;

    console.log(`  ✓ ${item.name}: ${count} record(s) -> ${path.basename(outFile)} (${size} bytes)`);
  }

  // --- 3. STORAGE INSPECTION ---
  console.log("\n--- 3. Inspecting Storage Buckets & Objects ---");
  const buckets = runRemoteQuery("SELECT json_agg(t) FROM (SELECT id, name, public, created_at, updated_at FROM storage.buckets) t;")[0]?.json_agg || [];
  const storageObjects = runRemoteQuery("SELECT json_agg(t) FROM (SELECT id, bucket_id, name, created_at, updated_at, metadata FROM storage.objects) t;")[0]?.json_agg || [];

  manifest.storage = {
    buckets: buckets.map((b) => ({ id: b.id, name: b.name, public: b.public })),
    total_objects: Array.isArray(storageObjects) ? storageObjects.length : 0,
  };
  console.log(`  ✓ Storage buckets found: ${buckets.length} (${buckets.map(b => b.name).join(", ")})`);
  console.log(`  ✓ Storage objects found: ${manifest.storage.total_objects}`);

  // --- 4. RECORD CHECKSUMS & VERIFICATION MANIFEST ---
  console.log("\n--- 4. Computing SHA-256 Checksums Manifest ---");
  manifest.checksums["production_schema_objects.json"] = crypto.createHash("sha256").update(fs.readFileSync(schemaJsonFile)).digest("hex");
  manifest.checksums["pre_migration_production_schema.sql"] = crypto.createHash("sha256").update(fs.readFileSync(ddlFile)).digest("hex");

  let checksumFileContent = "";
  for (const [fileName, sha] of Object.entries(manifest.checksums)) {
    checksumFileContent += `${sha}  ${fileName}\n`;
  }
  const checksumFilePath = path.join(backupDir, "CHECKSUMS.sha256");
  fs.writeFileSync(checksumFilePath, checksumFileContent, { mode: 0o600 });

  const manifestPath = path.join(backupDir, "BACKUP_VERIFICATION.json");
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), { mode: 0o600 });
  if (fs.existsSync(finalBackupDir)) {
    fs.rmSync(finalBackupDir, { recursive: true, force: true });
  }
  fs.renameSync(backupDir, finalBackupDir);
  console.log(`  ✓ Verification manifest saved: ${path.basename(manifestPath)}`);
  console.log(`  ✓ SHA-256 Checksums file saved: ${path.basename(checksumFilePath)}`);

  console.log("\n=================================================================");
  console.log("   COMPLETE PRODUCTION BACKUP FINISHED SUCCESSFULLY");
  console.log(`   Location: ${finalBackupDir}`);
  console.log("   Permissions: 0700 (Directory), 0600 (Files)");
  console.log("=================================================================\n");
}

main().catch((err) => {
  console.error("Extraction failed:", err);
  process.exit(1);
});
