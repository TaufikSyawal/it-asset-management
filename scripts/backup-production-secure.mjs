import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execFileSync } from "child_process";

// 1. Initialize backup destination outside git repository
const homeDir = process.env.HOME;
if (!homeDir) {
  console.error("ERROR: HOME environment variable is not set.");
  process.exit(1);
}
const backupRoot = path.join(homeDir, ".itams_backups");
const timestamp = new Date().toISOString().replace(/[-:T.]/g, "").slice(0, 14);
const tempBackupDir = path.join(backupRoot, `.tmp_itams_prod_backup_${timestamp}_${process.pid}`);
const backupDir = path.join(backupRoot, `itams_prod_backup_${timestamp}`);
const storageFilesDir = path.join(tempBackupDir, "storage_files");

fs.mkdirSync(storageFilesDir, { recursive: true, mode: 0o700 });
fs.chmodSync(backupRoot, 0o700);
fs.chmodSync(tempBackupDir, 0o700);
fs.chmodSync(storageFilesDir, 0o700);

console.log("=================================================================");
console.log("   SECURE REMOTE PRODUCTION BACKUP VIA SUPABASE MANAGEMENT API");
console.log(`   Destination: ${backupDir}`);
console.log("   Project: dhwtybzvkhcsqzrtgohn (it-asset-management, Tokyo)");
console.log("   Timestamp: " + new Date().toISOString());
console.log("=================================================================\n");

function runRemoteQuery(sql) {
  const output = execFileSync(
    "supabase",
    ["db", "query", "--remote", "--read-only", sql, "--output-format", "json"],
    { encoding: "utf-8", maxBuffer: 50 * 1024 * 1024 }
  );
  try {
    const parsed = JSON.parse(output);
    return parsed.rows || [];
  } catch (err) {
    throw new Error(`Failed to parse query output: ${err.message}\nOutput: ${output}`);
  }
}

async function main() {
  const manifest = {
    timestamp: new Date().toISOString(),
    project_ref: "dhwtybzvkhcsqzrtgohn",
    region: "ap-northeast-1 (Tokyo)",
    backup_directory: backupDir,
    tables: {},
    storage: {},
    checksums: {},
  };

  const tablesToBackup = [
    { name: "auth_users", query: "SELECT json_agg(t) FROM (SELECT id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, invited_at, confirmation_token, recovery_token, email_change_token_new, email_change, last_sign_in_at, raw_app_meta_data, raw_user_meta_data, is_super_admin, created_at, updated_at, phone, phone_confirmed_at, banned_until, is_sso_user, deleted_at, is_anonymous FROM auth.users) t;" },
    { name: "auth_identities", query: "SELECT json_agg(t) FROM (SELECT id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at FROM auth.identities) t;" },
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

  console.log("--- 1. Extracting Remote Database Tables ---");
  for (const item of tablesToBackup) {
    const rows = runRemoteQuery(item.query);
    const data = rows[0]?.json_agg || [];
    const count = Array.isArray(data) ? data.length : 0;
    manifest.tables[item.name] = count;

    const outFile = path.join(tempBackupDir, `${item.name}.json`);
    fs.writeFileSync(outFile, JSON.stringify(data, null, 2), { mode: 0o600 });
    const size = fs.statSync(outFile).size;
    const sha = crypto.createHash("sha256").update(fs.readFileSync(outFile)).digest("hex");
    manifest.checksums[`${item.name}.json`] = sha;

    console.log(`  ✓ ${item.name}: ${count} record(s) -> ${path.basename(outFile)} (${size} bytes)`);
  }

  // 2. Storage Inspection & Binary Backup
  console.log("\n--- 2. Inspecting & Downloading Remote Storage Objects ---");
  const buckets = runRemoteQuery("SELECT json_agg(t) FROM (SELECT id, name, public FROM storage.buckets) t;")[0]?.json_agg || [];
  const storageObjects = runRemoteQuery("SELECT json_agg(t) FROM (SELECT id, bucket_id, name, created_at FROM storage.objects) t;")[0]?.json_agg || [];

  let downloadedCount = 0;
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (Array.isArray(storageObjects) && storageObjects.length > 0) {
    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required to download storage binary objects.");
    }
    const { createClient } = await import("@supabase/supabase-js");
    const sb = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    for (const obj of storageObjects) {
      const { data: blob, error: dlErr } = await sb.storage.from(obj.bucket_id).download(obj.name);
      if (dlErr || !blob) {
        throw new Error(`Failed to download storage object ${obj.bucket_id}/${obj.name}: ${dlErr?.message || "empty"}`);
      }
      const destPath = path.join(storageFilesDir, obj.bucket_id, obj.name);
      fs.mkdirSync(path.dirname(destPath), { recursive: true, mode: 0o700 });
      fs.writeFileSync(destPath, Buffer.from(await blob.arrayBuffer()), { mode: 0o600 });
      downloadedCount++;
    }
  }

  manifest.storage = {
    buckets: buckets.map((b) => ({ id: b.id, name: b.name, public: b.public })),
    total_objects: Array.isArray(storageObjects) ? storageObjects.length : 0,
    downloaded_objects: downloadedCount,
  };

  console.log(`  ✓ Storage buckets found: ${buckets.length} (${buckets.map(b => b.name).join(", ")})`);
  console.log(`  ✓ Storage objects downloaded: ${downloadedCount}/${manifest.storage.total_objects}`);

  // 3. Compute SHA-256 Checksums file
  console.log("\n--- 3. Recording Checksums & Verification Manifest ---");
  let checksumFileContent = "";
  for (const [fileName, sha] of Object.entries(manifest.checksums)) {
    checksumFileContent += `${sha}  ${fileName}\n`;
  }
  const checksumFilePath = path.join(tempBackupDir, "CHECKSUMS.sha256");
  fs.writeFileSync(checksumFilePath, checksumFileContent, { mode: 0o600 });

  const manifestPath = path.join(tempBackupDir, "BACKUP_VERIFICATION.json");
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), { mode: 0o600 });
  fs.renameSync(tempBackupDir, backupDir);
  console.log(`  ✓ Manifest generated: ${path.basename(manifestPath)}`);
  console.log(`  ✓ Checksums saved: ${path.basename(checksumFilePath)}`);

  console.log("\n=================================================================");
  console.log("   REMOTE PRODUCTION BACKUP COMPLETED SUCCESSFULLY");
  console.log(`   Location: ${backupDir}`);
  console.log("   Permissions: 0700 (Directory), 0600 (Files - Owner Only)");
  console.log("=================================================================\n");
}

main().catch((err) => {
  console.error("Backup failed:", err);
  process.exit(1);
});
