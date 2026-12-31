#!/usr/bin/env node

import readline from "readline";
import { createClient } from "@supabase/supabase-js";

function askHidden(query) {
  return new Promise((resolve) => {
    process.stdout.write(query);
    const stdin = process.stdin;
    const oldMode = stdin.isRaw;
    if (stdin.isTTY) stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");

    let password = "";
    const onData = (ch) => {
      ch = String(ch);
      switch (ch) {
        case "\n":
        case "\r":
        case "\u0004":
          if (stdin.isTTY) stdin.setRawMode(oldMode);
          stdin.pause();
          stdin.removeListener("data", onData);
          process.stdout.write("\n");
          resolve(password);
          break;
        case "\u0003":
          if (stdin.isTTY) stdin.setRawMode(oldMode);
          process.exit(1);
          break;
        case "\u007f":
        case "\b":
          if (password.length > 0) {
            password = password.slice(0, -1);
            process.stdout.write("\b \b");
          }
          break;
        default:
          password += ch;
          process.stdout.write("*");
          break;
      }
    };
    stdin.on("data", onData);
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

async function main() {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      "Error: SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY must be set in the environment."
    );
    process.exit(1);
  }

  console.log("================================================================");
  console.log("  IT Asset Management System - Admin Password Reset Tool        ");
  console.log("================================================================");
  console.log("Updates user credentials safely via Supabase Auth Admin API.\n");

  const emailInput = await ask("Enter Admin Email: ");
  const email = emailInput.toLowerCase().trim();
  if (!email || !email.includes("@")) {
    console.error("\nError: Valid email address is required.");
    process.exit(1);
  }

  const newPassword = await askHidden("Enter New Password (min 8 chars): ");
  if (!newPassword || newPassword.length < 8) {
    console.error("\nError: Password must be at least 8 characters.");
    process.exit(1);
  }

  const confirmPassword = await askHidden("Confirm New Password: ");
  if (newPassword !== confirmPassword) {
    console.error("\nError: Passwords do not match.");
    process.exit(1);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Locate target user via paginated Admin API (no SQL string interpolation)
  let targetUser = null;
  let page = 1;
  while (!targetUser) {
    const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage: 200 });
    if (error) {
      console.error("Failed to list users:", error.message);
      process.exit(1);
    }
    targetUser = (data?.users || []).find((u) => (u.email || "").toLowerCase() === email) || null;
    if (targetUser || !data?.users || data.users.length < 200) break;
    page++;
  }

  if (!targetUser) {
    console.error(`\nError: No Auth user found for ${email}.`);
    process.exit(1);
  }

  const { error: updateErr } = await adminClient.auth.admin.updateUserById(targetUser.id, {
    password: newPassword,
    email_confirm: true,
  });

  if (updateErr) {
    console.error("Password update failed:", updateErr.message);
    process.exit(1);
  }

  console.log(`Password updated successfully for ${email}.`);

  if (anonKey) {
    const verifyClient = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await verifyClient.auth.signInWithPassword({
      email,
      password: newPassword,
    });
    if (error || !data.user) {
      console.error("Verification failed:", error?.message || "Could not verify sign-in.");
      process.exit(1);
    }
    console.log("Sign-in verification succeeded.");
  }
}

main().catch((err) => {
  console.error("Password reset failed:", err.message || err);
  process.exit(1);
});
