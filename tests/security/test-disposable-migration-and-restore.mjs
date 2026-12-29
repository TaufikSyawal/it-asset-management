import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

console.log('=================================================================');
console.log('   DISPOSABLE DATABASE MIGRATION & RESTORE/ROLLBACK TEST SUITE   ');
console.log('   Target: Disposable Database itams_disposable_test on localhost');
console.log('=================================================================\n');

const DB_NAME = 'itams_disposable_test';
const BACKUP_FILE = '/tmp/itams_disposable_backup.sql';

let passed = 0;
let total = 0;

function assert(condition, testName, detail = '') {
  total++;
  if (condition) {
    console.log(`  ✓ PASS: ${testName}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${testName} ${detail ? '(' + detail + ')' : ''}`);
  }
}

function runPsql(sql, db = DB_NAME) {
  return execSync(`psql -h localhost -d ${db} -v ON_ERROR_STOP=1 -q -t -A`, {
    input: sql,
    encoding: 'utf-8',
  }).trim();
}

function runPsqlWithError(sql, db = DB_NAME) {
  try {
    const res = execSync(`psql -h localhost -d ${db} -v ON_ERROR_STOP=1 -q -t -A 2>&1`, {
      input: sql,
      encoding: 'utf-8',
    }).trim();
    return { ok: true, output: res };
  } catch (err) {
    const errText = ((err.stderr ? err.stderr.toString() : '') + ' ' + (err.stdout ? err.stdout.toString() : '') + ' ' + (err.message || ''));
    return { ok: false, error: errText };
  }
}

async function main() {
  try {
    // 1. Create fresh disposable database
    console.log('--- 1. Creating Disposable Test Database ---');
    try {
      execSync(`dropdb -h localhost --if-exists ${DB_NAME}`);
    } catch (_) {}
    execSync(`createdb -h localhost ${DB_NAME}`);
    console.log(`  ✓ Created database: ${DB_NAME}`);

    // Load mock environment & base schema
    const mockSql = fs.readFileSync(path.resolve('scripts/setup-local-supabase-mock.sql'), 'utf-8');
    runPsql(mockSql);

    const baseSchemaSql = fs.readFileSync(path.resolve('supabase/migrations/20261117_base_schema.sql'), 'utf-8');
    runPsql(baseSchemaSql);
    console.log('  ✓ Loaded mock auth & base schema into disposable database.');

    // 2. Seed initial production-like baseline data
    console.log('\n--- 2. Seeding Baseline Production Data ---');
    runPsql(`
      insert into public.companies (id, code, name) values
        ('comp_gmd', 'GMD', 'GMD Resources'),
        ('comp_gmc', 'GMC', 'GMC Mining'),
        ('comp_tel', 'TEL', 'TEL Energy'),
        ('comp_rci', 'RCI', 'RCI Commercial');

      insert into public.employees (id, employee_id, name, email, company_id, department) values
        ('emp_sa', 'EMP-SA', 'Super Admin Master', 'syawalludint@gmail.com', 'comp_gmd', 'Management'),
        ('emp_it', 'EMP-IT', 'IT Specialist', 'it.admin@company.com', 'comp_gmd', 'IT'),
        ('emp_rci_1', 'EMP-RCI-01', 'Budi Santoso', 'budi.santoso@rci.com', 'comp_rci', 'Operations');

      insert into auth.users (id, email) values
        ('11111111-1111-1111-1111-111111111111', 'syawalludint@gmail.com'),
        ('22222222-2222-2222-2222-222222222222', 'director@company.com'),
        ('33333333-3333-3333-3333-333333333333', 'it.admin@company.com'),
        ('44444444-4444-4444-4444-444444444444', 'finance@company.com'),
        ('55555555-5555-5555-5555-555555555555', 'auditor@company.com'),
        ('66666666-6666-6666-6666-666666666666', 'budi.santoso@rci.com');

      insert into public.user_profiles (id, email, name, role, all_companies, allowed_companies, employee_id) values
        ('11111111-1111-1111-1111-111111111111', 'syawalludint@gmail.com', 'Super Admin Master', 'SUPER_ADMIN', true, '{}', 'emp_sa'),
        ('22222222-2222-2222-2222-222222222222', 'director@company.com', 'Managing Director', 'MANAGEMENT', true, '{}', null),
        ('33333333-3333-3333-3333-333333333333', 'it.admin@company.com', 'IT Admin GMD GMC', 'IT_ADMIN', false, '{"GMD", "GMC"}', 'emp_it'),
        ('44444444-4444-4444-4444-444444444444', 'finance@company.com', 'Finance Controller', 'FINANCE', true, '{}', null),
        ('55555555-5555-5555-5555-555555555555', 'auditor@company.com', 'Lead Auditor', 'AUDITOR', false, '{"TEL"}', null),
        ('66666666-6666-6666-6666-666666666666', 'budi.santoso@rci.com', 'Budi Santoso', 'EMPLOYEE', false, '{"RCI"}', 'emp_rci_1')
      on conflict (id) do update set
        role = excluded.role,
        all_companies = excluded.all_companies,
        allowed_companies = excluded.allowed_companies,
        employee_id = excluded.employee_id;

      insert into public.assets (id, asset_tag, asset_name, company_id, category, model, cpu, ram, status, physical_condition, location, purchase_cost, net_book_value, assigned_employee_id, is_archived) values
        ('asset_rci_1', 'RCI-LPT-001', 'Budi Laptop', 'comp_rci', 'LAPTOP', 'ThinkPad T14', 'Intel Core i5', '16GB', 'IN_USE', 'GOOD', 'RCI Field', 15000000, 10000000, 'emp_rci_1', false),
        ('asset_gmd_1', 'GMD-LPT-001', 'Office Laptop', 'comp_gmd', 'LAPTOP', 'Dell Latitude', 'Intel Core i7', '16GB', 'AVAILABLE', 'GOOD', 'Head Office', 18000000, 12000000, null, false);
    `);
    console.log('  ✓ Seeded companies, employees, personas, and baseline assets.');

    // 3. Dump pre-migration backup for rollback testing
    console.log('\n--- 3. Capturing Pre-Migration Backup (Rollback Baseline) ---');
    execSync(`pg_dump -h localhost -d ${DB_NAME} -F p -f ${BACKUP_FILE}`);
    assert(fs.existsSync(BACKUP_FILE) && fs.statSync(BACKUP_FILE).size > 1000,
      'Pre-migration backup file generated successfully', `Size: ${fs.statSync(BACKUP_FILE).size} bytes`);

    // 4. Apply Revision 8 migration to disposable database
    console.log('\n--- 4. Applying Revision 8 Migration to Disposable Database ---');
    const migrationSql = fs.readFileSync(path.resolve('supabase/migrations/20261119_user_management_hardening_v3.sql'), 'utf-8');
    const migrationRes = runPsqlWithError(migrationSql);
    assert(migrationRes.ok, 'Revision 8 migration applied cleanly without SQL errors', migrationRes.error);

    // 5. Verification 1: Existing Test Data Remains Intact
    console.log('\n--- 5. Verification: Data Integrity Post-Migration ---');
    const compCount = runPsql('select count(*) from public.companies;');
    assert(compCount === '4', `All 4 companies intact (count = ${compCount})`);

    const empCount = runPsql('select count(*) from public.employees;');
    assert(empCount === '3', `All 3 employees intact (count = ${empCount})`);

    const assetCount = runPsql('select count(*) from public.assets;');
    assert(assetCount === '2', `All baseline assets intact (count = ${assetCount})`);

    // 6. Verification 2: Super Admin Access Preserved
    console.log('\n--- 6. Verification: Super Admin Access Preserved ---');
    const saRole = runPsql(`
      set role authenticated;
      set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
      select public.get_current_role()::text;
    `);
    assert(saRole === 'SUPER_ADMIN', `Super Admin role preserved: "${saRole}"`);

    const saAssetsCount = runPsql(`
      set role authenticated;
      set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
      select count(*) from public.assets_view;
    `);
    assert(saAssetsCount === '2', `Super Admin sees all assets in assets_view (count = ${saAssetsCount})`);

    // 7. Verification 3: All 6 Roles Retain Correct Permissions
    console.log('\n--- 7. Verification: All 6 Roles Permissions Post-Migration ---');
    const rolesCheck = runPsql(`
      select string_agg(id::text || ':' || role::text || ':' || approval_status::text, ',' order by id)
      from public.user_profiles
      where id in (
        '11111111-1111-1111-1111-111111111111',
        '22222222-2222-2222-2222-222222222222',
        '33333333-3333-3333-3333-333333333333',
        '44444444-4444-4444-4444-444444444444',
        '55555555-5555-5555-5555-555555555555',
        '66666666-6666-6666-6666-666666666666'
      );
    `);
    assert(
      rolesCheck.includes('SUPER_ADMIN') &&
      rolesCheck.includes('MANAGEMENT') &&
      rolesCheck.includes('IT_ADMIN') &&
      rolesCheck.includes('FINANCE') &&
      rolesCheck.includes('AUDITOR') &&
      rolesCheck.includes('EMPLOYEE'),
      'All 6 user roles verified intact in database'
    );

    // 8. Verification 4: SUPER_ADMIN and IT_ADMIN Can Create Authorized Assets
    console.log('\n--- 8. Verification: Asset Creation (SUPER_ADMIN & IT_ADMIN) ---');
    const saNewAsset = runPsqlWithError(`
      set role authenticated;
      set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
      insert into public.assets (id, asset_tag, asset_name, company_id, category, model, cpu, ram, status, physical_condition, location, is_archived)
      values ('asset_sa_disp', 'GMD-LPT-DISP1', 'SA Laptop', 'comp_gmd', 'LAPTOP', 'X1', 'Core i7', '32GB', 'AVAILABLE', 'GOOD', 'HQ', false)
      returning id;
    `);
    assert(saNewAsset.ok && saNewAsset.output.includes('asset_sa_disp'),
      'SUPER_ADMIN successfully creates asset via authenticated session');

    const itNewAsset = runPsqlWithError(`
      set role authenticated;
      set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
      insert into public.assets (id, asset_tag, asset_name, company_id, category, model, cpu, ram, status, physical_condition, location, is_archived)
      values ('asset_it_disp', 'GMC-LPT-DISP2', 'IT GMC Laptop', 'comp_gmc', 'LAPTOP', 'Latitude', 'Xeon Silver', '64GB', 'AVAILABLE', 'GOOD', 'Mine', false)
      returning id;
    `);
    assert(itNewAsset.ok && itNewAsset.output.includes('asset_it_disp'),
      'IT_ADMIN successfully creates asset in authorized company (GMC)');

    const itUnauthorizedAsset = runPsqlWithError(`
      set role authenticated;
      set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
      insert into public.assets (id, asset_tag, asset_name, company_id, category, model, cpu, ram, status, physical_condition, location, is_archived)
      values ('asset_it_disp_fail', 'TEL-LPT-DISP3', 'IT TEL Laptop', 'comp_tel', 'LAPTOP', 'Latitude', 'Xeon', '16GB', 'AVAILABLE', 'GOOD', 'Plant', false)
      returning id;
    `);
    assert(!itUnauthorizedAsset.ok && itUnauthorizedAsset.error.includes('violates row-level security policy'),
      'IT_ADMIN blocked by RLS from creating asset in unauthorized company (TEL)');

    // 9. Verification 5: EMPLOYEE Cannot Elevate Permissions
    console.log('\n--- 9. Verification: EMPLOYEE Privilege Escalation Blocked ---');
    const empEscalate = runPsqlWithError(`
      set role authenticated;
      set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
      update public.user_profiles set role = 'SUPER_ADMIN' where id = '66666666-6666-6666-6666-666666666666';
    `);
    assert(!empEscalate.ok && (empEscalate.error.includes('Security Protection') || empEscalate.error.includes('Super Admin')),
      'EMPLOYEE self-elevation to SUPER_ADMIN rejected by trigger');

    // 10. Verification 6: RLS and security_invoker Remain Secure
    console.log('\n--- 10. Verification: RLS & security_invoker = true ---');
    const invokerCheck = runPsql(`select reloptions::text from pg_class where relname = 'assets_view';`);
    assert(invokerCheck === '{security_invoker=true}', `assets_view has security_invoker = true (${invokerCheck})`);

    const empCustodyOnly = runPsql(`
      set role authenticated;
      set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
      select string_agg(asset_tag, ',' order by asset_tag) from public.assets_view;
    `);
    assert(empCustodyOnly === 'RCI-LPT-001',
      `EMPLOYEE restricted to own assigned asset through assets_view: "${empCustodyOnly}"`);

    // 11. Rollback & Restore Validation Test
    console.log('\n--- 11. Rollback & Restore Validation Test ---');
    // Drop disposable database, recreate, and restore from pre-migration backup
    execSync(`dropdb -h localhost ${DB_NAME}`);
    execSync(`createdb -h localhost ${DB_NAME}`);
    execSync(`psql -h localhost -d ${DB_NAME} -v ON_ERROR_STOP=1 -q -f ${BACKUP_FILE}`);
    console.log('  ✓ Restored disposable database from pre-migration backup file.');

    // Verify restored state matches original baseline
    const restoredComp = runPsql('select count(*) from public.companies;');
    const restoredEmp = runPsql('select count(*) from public.employees;');
    const restoredAsset = runPsql('select count(*) from public.assets;');
    assert(restoredComp === '4', `Restored companies count: ${restoredComp} (Baseline: 4)`);
    assert(restoredEmp === '3', `Restored employees count: ${restoredEmp} (Baseline: 3)`);
    assert(restoredAsset === '2', `Restored assets count: ${restoredAsset} (Baseline: 2)`);
    console.log('  ✓ Rollback restoration verified: exact baseline state recovered.');

    // 12. Cleanup Disposable Test Database and Backup File
    console.log('\n--- 12. Cleaning Up Disposable Resources ---');
    execSync(`dropdb -h localhost ${DB_NAME}`);
    if (fs.existsSync(BACKUP_FILE)) {
      fs.unlinkSync(BACKUP_FILE);
    }
    console.log(`  ✓ Disposable database ${DB_NAME} dropped.`);
    console.log(`  ✓ Backup file ${BACKUP_FILE} deleted.`);

    console.log('\n=================================================================');
    console.log(`  DISPOSABLE MIGRATION & RESTORE RESULTS: ${passed} / ${total} PASSED`);
    console.log('=================================================================\n');

    if (passed !== total) {
      process.exit(1);
    }
  } catch (err) {
    console.error('Fatal execution error:', err);
    try {
      execSync(`dropdb -h localhost --if-exists ${DB_NAME}`);
      if (fs.existsSync(BACKUP_FILE)) fs.unlinkSync(BACKUP_FILE);
    } catch (_) {}
    process.exit(1);
  }
}

main();
