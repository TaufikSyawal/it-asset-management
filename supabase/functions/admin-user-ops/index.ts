import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

    if (!supabaseUrl || !supabaseServiceKey) {
      return new Response(
        JSON.stringify({ error: "Edge function configuration error: Missing server credentials." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 1. Verify Caller JWT
    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return new Response(
        JSON.stringify({ error: "Unauthorized: Missing or invalid Authorization header." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const token = authHeader.replace("Bearer ", "").trim();
    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });

    const { data: { user: callerUser }, error: userError } = await callerClient.auth.getUser();
    if (userError || !callerUser) {
      return new Response(
        JSON.stringify({ error: "Unauthorized: Invalid or expired session token." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 2. Verify Caller Role in user_profiles
    const adminClient = createClient(supabaseUrl, supabaseServiceKey);
    const { data: callerProfile, error: profileError } = await adminClient
      .from("user_profiles")
      .select("id, role, is_active, approval_status, name")
      .eq("id", callerUser.id)
      .single();

    if (
      profileError ||
      !callerProfile ||
      callerProfile.role !== "SUPER_ADMIN" ||
      callerProfile.is_active !== true ||
      callerProfile.approval_status !== "APPROVED"
    ) {
      return new Response(
        JSON.stringify({
          error: "Forbidden: Super Admin authorization is strictly required to execute administrative user operations.",
        }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 3. Process Requested Action
    const body = await req.json().catch(() => ({}));
    const { action } = body;

    switch (action) {
      case "create_user": {
        const { email, name, password } = body;

        if (!email || typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
          return new Response(
            JSON.stringify({ error: "Validation Error: A valid email address is required for direct user creation." }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        if (!password || typeof password !== "string" || password.length < 8) {
          return new Response(
            JSON.stringify({ error: "Validation Error: A secure password with at least 8 characters is strictly required for direct user creation. Never switching silently to invitation." }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const cleanEmail = email.trim().toLowerCase();
        const cleanName = (name && typeof name === "string" ? name.trim() : cleanEmail.split("@")[0]);

        // Check if user already exists
        const { data: existingProfiles, error: checkError } = await adminClient
          .from("user_profiles")
          .select("id, email")
          .eq("email", cleanEmail);

        if (checkError) {
          return new Response(
            JSON.stringify({ error: "Database error during user existence check: " + checkError.message }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        if (existingProfiles && existingProfiles.length > 0) {
          return new Response(
            JSON.stringify({ error: `User with email ${cleanEmail} already exists in the system.` }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        // Direct Auth creation with provided password
        const { data: createData, error: createError } = await adminClient.auth.admin.createUser({
          email: cleanEmail,
          password: password,
          email_confirm: true,
          user_metadata: { name: cleanName },
        });

        if (createError || !createData?.user) {
          return new Response(
            JSON.stringify({ error: createError?.message || "Failed to create user credentials in Auth service." }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const newUserId = createData.user.id;

        // MANDATORY SECURITY RULE: Strict deny-by-default initial profile
        // Role: EMPLOYEE, all_companies: false, allowed_companies: [], approval_status: PENDING
        const { error: profileUpsertError } = await adminClient
          .from("user_profiles")
          .upsert({
            id: newUserId,
            email: cleanEmail,
            name: cleanName,
            role: "EMPLOYEE",
            all_companies: false,
            allowed_companies: [],
            is_active: true,
            approval_status: "PENDING",
            updated_at: new Date().toISOString(),
          });

        if (profileUpsertError) {
          // Rollback created auth user if profile initialization fails
          const { error: rollbackError } = await adminClient.auth.admin.deleteUser(newUserId);
          if (rollbackError) {
            console.error("CRITICAL: Failed to clean up orphaned Auth user after database profile creation failure:", rollbackError.message);
          }
          return new Response(
            JSON.stringify({
              error: "Failed to initialize user database profile: " + profileUpsertError.message,
              rollback_performed: !rollbackError,
            }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        return new Response(
          JSON.stringify({
            success: true,
            message: `User ${cleanEmail} successfully created with initial EMPLOYEE role and PENDING approval status.`,
            user: { id: newUserId, email: cleanEmail, name: cleanName, role: "EMPLOYEE", approval_status: "PENDING" },
          }),
          { status: 201, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      case "invite_user": {
        const { email, name } = body;

        if (!email || typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
          return new Response(
            JSON.stringify({ error: "Validation Error: A valid email address is required for user invitation." }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const cleanEmail = email.trim().toLowerCase();
        const cleanName = (name && typeof name === "string" ? name.trim() : cleanEmail.split("@")[0]);

        // Check if user already exists
        const { data: existingProfiles, error: checkError } = await adminClient
          .from("user_profiles")
          .select("id, email")
          .eq("email", cleanEmail);

        if (checkError) {
          return new Response(
            JSON.stringify({ error: "Database error during user existence check: " + checkError.message }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        if (existingProfiles && existingProfiles.length > 0) {
          return new Response(
            JSON.stringify({ error: `User with email ${cleanEmail} already exists in the system.` }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        // Invite via Supabase Auth Admin API (dispatches email magic link)
        const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(
          cleanEmail,
          {
            data: { name: cleanName },
          }
        );

        if (inviteError || !inviteData?.user) {
          return new Response(
            JSON.stringify({ error: inviteError?.message || "Failed to dispatch invitation from Auth service." }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const newUserId = inviteData.user.id;

        // MANDATORY SECURITY RULE: Strict deny-by-default initial profile
        // Role: EMPLOYEE, all_companies: false, allowed_companies: [], approval_status: PENDING
        const { error: profileUpsertError } = await adminClient
          .from("user_profiles")
          .upsert({
            id: newUserId,
            email: cleanEmail,
            name: cleanName,
            role: "EMPLOYEE",
            all_companies: false,
            allowed_companies: [],
            is_active: true,
            approval_status: "PENDING",
            updated_at: new Date().toISOString(),
          });

        if (profileUpsertError) {
          // Rollback created auth user if profile initialization fails
          const { error: rollbackError } = await adminClient.auth.admin.deleteUser(newUserId);
          if (rollbackError) {
            console.error("CRITICAL: Failed to clean up orphaned Auth user after database profile creation failure:", rollbackError.message);
          }
          return new Response(
            JSON.stringify({
              error: "Failed to initialize user database profile: " + profileUpsertError.message,
              rollback_performed: !rollbackError,
            }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        return new Response(
          JSON.stringify({
            success: true,
            message: `Invitation successfully sent to ${cleanEmail}. Assigned baseline role: EMPLOYEE with PENDING approval status.`,
            user: { id: newUserId, email: cleanEmail, name: cleanName, role: "EMPLOYEE", approval_status: "PENDING" },
          }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      case "reset_password": {
        const { email } = body;
        if (!email || typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
          return new Response(
            JSON.stringify({ error: "A valid email address is required for password recovery." }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const cleanEmail = email.trim().toLowerCase();

        // MANDATORY SECURITY RULE: Dispatch recovery email directly to user's registered inbox.
        // Never generate or expose recovery tokens, action links, or credentials in API responses or server logs.
        const { error: resetError } = await adminClient.auth.resetPasswordForEmail(cleanEmail);

        if (resetError) {
          return new Response(
            JSON.stringify({ error: resetError.message }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        return new Response(
          JSON.stringify({
            success: true,
            message: `A secure password recovery email has been dispatched directly to ${cleanEmail}.`,
          }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      case "toggle_user_status": {
        const { userId, isActive } = body;
        if (!userId || typeof userId !== "string" || !UUID_REGEX.test(userId)) {
          return new Response(
            JSON.stringify({ error: "A valid user UUID is required." }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const targetActive = Boolean(isActive);

        // Safety: Protect last active Super Admin from deactivation
        if (!targetActive) {
          const { data: targetProfile } = await adminClient
            .from("user_profiles")
            .select("role, is_active")
            .eq("id", userId)
            .single();

          if (targetProfile?.role === "SUPER_ADMIN" && targetProfile.is_active) {
            const { count: activeAdminCount } = await adminClient
              .from("user_profiles")
              .select("id", { count: "exact", head: true })
              .eq("role", "SUPER_ADMIN")
              .eq("is_active", true)
              .neq("id", userId);

            if ((activeAdminCount || 0) === 0) {
              return new Response(
                JSON.stringify({
                  error: "Security Protection: Cannot deactivate the last remaining active Super Admin account.",
                }),
                { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
              );
            }
          }
        }

        // Transactional consistency: Update database profile as authenticated Super Admin caller
        const { error: updateError } = await callerClient
          .from("user_profiles")
          .update({ is_active: targetActive, updated_at: new Date().toISOString() })
          .eq("id", userId);

        if (updateError) {
          return new Response(
            JSON.stringify({ error: "Failed to update user profile status: " + updateError.message }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        // Update Auth ban duration only after database profile update succeeds
        const banDuration = targetActive ? "none" : "876000h"; // ~100 years
        const { error: banError } = await adminClient.auth.admin.updateUserById(userId, {
          ban_duration: banDuration,
        });

        if (banError) {
          // Revert profile status if Auth ban update fails to prevent inconsistent state
          await callerClient.from("user_profiles").update({ is_active: !targetActive }).eq("id", userId);
          return new Response(
            JSON.stringify({ error: "Failed to update authentication account ban status: " + banError.message }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        return new Response(
          JSON.stringify({
            success: true,
            message: `User account has been ${targetActive ? "activated" : "deactivated"} successfully.`,
          }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      case "delete_user": {
        const { userId } = body;
        if (!userId || typeof userId !== "string" || !UUID_REGEX.test(userId)) {
          return new Response(
            JSON.stringify({ error: "A valid user UUID is required for deletion." }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        // 1. Fetch target profile
        const { data: targetProfile, error: targetError } = await adminClient
          .from("user_profiles")
          .select("id, email, name, role, is_active, approval_status, all_companies, allowed_companies, employee_id")
          .eq("id", userId)
          .single();

        if (targetError || !targetProfile) {
          return new Response(
            JSON.stringify({ error: "User profile not found in database: " + (targetError?.message || "User does not exist") }),
            { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        // 2. Safety: Protect last active Super Admin from deletion
        if (targetProfile.role === "SUPER_ADMIN" && targetProfile.is_active) {
          const { count: activeAdminCount } = await adminClient
            .from("user_profiles")
            .select("id", { count: "exact", head: true })
            .eq("role", "SUPER_ADMIN")
            .eq("is_active", true)
            .neq("id", userId);

          if ((activeAdminCount || 0) === 0) {
            return new Response(
              JSON.stringify({
                error: "Security Protection: Cannot delete the last remaining active Super Admin account.",
              }),
              { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }
        }

        // PHASE 1: PRE-DELETION REVOCATION (Tombstone & Privilege Strip)
        // Before contacting the external Auth service, immediately deactivate and strip all permissions
        // from the database profile. If anything fails subsequently, the user account has ZERO permissions.
        const { error: prepError } = await adminClient
          .from("user_profiles")
          .update({
            is_active: false,
            approval_status: "REJECTED",
            all_companies: false,
            allowed_companies: [],
            role: "EMPLOYEE",
            employee_id: null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", userId);

        if (prepError) {
          return new Response(
            JSON.stringify({
              error: "Failed to initiate safe deletion lock: " + prepError.message,
              phase: "pre_deletion_lock",
              status: "aborted_cleanly",
            }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        // PHASE 2: AUTH SERVICE DELETION
        const { error: deleteAuthError } = await adminClient.auth.admin.deleteUser(userId);

        // FAILURE SCENARIO 1: Auth Deletion Fails
        // Recovery / Compensation: Restore the original database profile state so no partial deletion occurs
        if (deleteAuthError) {
          console.error("Auth deletion failed; executing compensation to restore profile state:", deleteAuthError.message);
          const { error: rollbackProfileError } = await adminClient
            .from("user_profiles")
            .update({
              is_active: targetProfile.is_active,
              approval_status: targetProfile.approval_status,
              all_companies: targetProfile.all_companies,
              allowed_companies: targetProfile.allowed_companies,
              role: targetProfile.role,
              employee_id: targetProfile.employee_id,
              updated_at: new Date().toISOString(),
            })
            .eq("id", userId);

          if (rollbackProfileError) {
            console.error("CRITICAL: Compensation profile restoration failed. User remains safely quarantined in locked state:", rollbackProfileError.message);
            await adminClient.from("user_role_history").insert({
              user_id: userId,
              user_email: targetProfile.email,
              action: "DELETE_COMPENSATION_FAILED",
              changed_by: callerUser.id,
              changed_by_name: callerProfile.name || "Super Admin",
              old_role: targetProfile.role,
              new_role: "EMPLOYEE",
              old_all_companies: targetProfile.all_companies,
              new_all_companies: false,
              old_is_active: targetProfile.is_active,
              new_is_active: false,
              notes: `Auth deletion failed (${deleteAuthError.message}) AND compensation failed (${rollbackProfileError.message}). Profile remains safely quarantined/locked.`,
            });
            return new Response(
              JSON.stringify({
                error: "Auth deletion failed, and compensation profile rollback also failed. Account remains securely quarantined with zero privileges.",
                phase: "auth_deletion_and_compensation",
                auth_deleted: false,
                compensation_performed: false,
                profile_restored: false,
                quarantined: true,
                auth_error: deleteAuthError.message,
                compensation_error: rollbackProfileError.message,
              }),
              { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }

          return new Response(
            JSON.stringify({
              error: "Failed to delete user credentials from Auth service: " + deleteAuthError.message,
              phase: "auth_deletion",
              compensation_performed: true,
              profile_restored: true,
            }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        // PHASE 3: DATABASE PROFILE DELETION (with Retries and Reconciliation Tombstone)
        // Auth deletion succeeded; now permanently delete the database profile
        let dbDeleted = false;
        let lastDbError: any = null;

        for (let attempt = 1; attempt <= 3; attempt++) {
          const { error: delError } = await adminClient
            .from("user_profiles")
            .delete()
            .eq("id", userId);

          if (!delError) {
            dbDeleted = true;
            break;
          }
          lastDbError = delError;
          await new Promise((r) => setTimeout(r, 100 * attempt));
        }

        // FAILURE SCENARIO 2: Database Profile Deletion Fails after Auth Deletion Succeeded
        // Note: Auth credentials are permanently gone, so the user CANNOT log in.
        // Recovery: The profile was already stripped of all roles, all companies, and deactivated in Phase 1.
        // We log a tombstone reconciliation record into audit history.
        if (!dbDeleted) {
          console.error("CRITICAL: Database profile deletion failed after Auth credentials deleted. Profile is quarantined/tombstoned:", lastDbError?.message);

          await adminClient.from("user_role_history").insert({
            user_id: userId,
            user_email: targetProfile.email,
            action: "DELETE_PARTIAL_TOMBSTONE",
            changed_by: callerUser.id,
            changed_by_name: callerProfile.name || "Super Admin",
            old_role: targetProfile.role,
            new_role: "EMPLOYEE",
            old_all_companies: targetProfile.all_companies,
            new_all_companies: false,
            old_is_active: targetProfile.is_active,
            new_is_active: false,
            notes: "Partial failure: Auth deleted, profile tombstoned. Error: " + (lastDbError?.message || "Unknown db error"),
          });

          return new Response(
            JSON.stringify({
              error: "Partial failure: Auth credentials were deleted, but database profile deletion failed after 3 retries.",
              phase: "database_deletion",
              auth_deleted: true,
              profile_deleted: false,
              quarantined: true,
              reconciliation_action: "Account quarantined with zero permissions. Run reconcile_orphans to purge.",
              details: lastDbError?.message,
            }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        return new Response(
          JSON.stringify({
            success: true,
            message: `User account (${targetProfile.email}) and authentication credentials have been permanently deleted.`,
            deleted_user_id: userId,
          }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      case "reconcile_orphans": {
        // Find user_profiles where approval_status = 'REJECTED' or is_active = false that have no Auth account
        const { data: candidates, error: candidateError } = await adminClient
          .from("user_profiles")
          .select("id, email, approval_status, is_active")
          .or("approval_status.eq.REJECTED,is_active.eq.false");

        if (candidateError) {
          return new Response(
            JSON.stringify({ error: "Failed to scan for orphaned profiles: " + candidateError.message }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const reconciled = [];
        for (const candidate of (candidates || [])) {
          const { data: authUser, error: authGetError } = await adminClient.auth.admin.getUserById(candidate.id);
          if (authGetError || !authUser?.user) {
            const { error: purgeError } = await adminClient
              .from("user_profiles")
              .delete()
              .eq("id", candidate.id);
            if (!purgeError) {
              reconciled.push({ id: candidate.id, email: candidate.email });
            }
          }
        }

        return new Response(
          JSON.stringify({
            success: true,
            reconciled_count: reconciled.length,
            reconciled_profiles: reconciled,
          }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      default:
        return new Response(
          JSON.stringify({ error: `Unsupported administrative action: ${action}` }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    }
  } catch (err: any) {
    return new Response(
      JSON.stringify({ error: err.message || "Internal server error in administrative Edge Function." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
