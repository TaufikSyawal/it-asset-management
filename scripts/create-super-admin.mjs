#!/usr/bin/env node

import readline from 'readline';
import { execFileSync } from 'child_process';

function askHidden(query) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    const stdin = process.openStdin();
    process.stdin.on('data', (char) => {
      char = char + '';
      switch (char) {
        case '\n':
        case '\r':
        case '\u0004':
          stdin.pause();
          break;
        default:
          process.stdout.clearLine(0);
          readline.cursorTo(process.stdout, 0);
          process.stdout.write(query + '*'.repeat(rl.line.length));
          break;
      }
    });

    rl.question(query, (value) => {
      rl.history = rl.history.slice(1);
      rl.close();
      resolve(value);
    });
  });
}

function ask(query) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(query, (ans) => {
      rl.close();
      resolve(ans.trim());
    });
  });
}

// Usage:
//   node scripts/create-super-admin.mjs [--local | --remote] [--email <email>] [--name <name>]
// --local (default) targets the local Supabase stack; --remote targets the linked project
// and asks for confirmation. Missing --email / --name are asked interactively.
function argValue(name) {
  const i = process.argv.indexOf(name);
  return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : '';
}

const sqlText = (v) => "'" + String(v).replace(/'/g, "''") + "'";

function runQuery(sql, remote) {
  // execFileSync: no shell, so "$" and quotes in the SQL reach the CLI unchanged
  const args = ['supabase', 'db', 'query', ...(remote ? ['--remote', '--yes'] : []), sql];
  return execFileSync('npx', args, { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] });
}

async function main() {
  const remote = process.argv.includes('--remote');

  console.log('================================================================');
  console.log('  IT Asset Management System - Secure Super Admin Provisioning   ');
  console.log('================================================================');
  console.log(`Target: ${remote ? 'REMOTE (linked Supabase project)' : 'LOCAL Supabase stack'}\n`);

  const email = (argValue('--email') || (await ask('Enter Super Admin Email: '))).trim().toLowerCase();
  if (!email || !email.includes('@')) {
    console.error('Invalid email address.');
    process.exit(1);
  }
  const name = (argValue('--name') || (await ask('Enter Admin Full Name (e.g. IT Administrator): '))).trim() || 'Super Admin';

  if (remote) {
    const confirm = await ask(`Promote ${email} to SUPER_ADMIN on the REMOTE project? Type "yes": `);
    if (confirm !== 'yes') {
      console.log('Cancelled.');
      process.exit(1);
    }
  }

  // The user must exist in Supabase Auth first (Dashboard -> Authentication -> Users,
  // or an invite). The profile is created or promoted to an active, APPROVED Super Admin:
  // sign-in rejects PENDING accounts.
  const sql = `
    with target as (select id from auth.users where lower(email) = ${sqlText(email)})
    insert into public.user_profiles (id, email, name, role, all_companies, allowed_companies, is_active, approval_status)
    select id, ${sqlText(email)}, ${sqlText(name)}, 'SUPER_ADMIN', true, '{}', true, 'APPROVED' from target
    on conflict (id) do update
    set role = 'SUPER_ADMIN',
        email = excluded.email,
        all_companies = true,
        is_active = true,
        approval_status = 'APPROVED',
        name = excluded.name
    returning email, role, approval_status, is_active;`;

  let output;
  try {
    output = runQuery(sql, remote);
  } catch (err) {
    console.error('Error:', (err.stderr || err.message || '').toString().trim());
    process.exit(1);
  }

  if (output.toLowerCase().includes(email)) {
    console.log(`Promoted ${email} to SUPER_ADMIN (APPROVED, active, all companies).`);
    console.log(output.trim());
  } else {
    console.error(`User ${email} was not found in auth.users. Create it under Authentication -> Users first.`);
    process.exit(1);
  }
}

main().catch(console.error);

