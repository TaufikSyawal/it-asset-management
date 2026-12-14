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
    // The verified caller id travels as "x-itams-actor-id" on every PostgREST write.
    // public.audit_actor_id() trusts it only for service_role requests and puts it in
    // user_role_history.changed_by (auth.uid() is null for service-role writes).
    const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
      global: { headers: { "x-itams-actor-id": callerUser.id } },
    });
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
          // itams_admin_managed: handle_new_auth_user() skips the profile; it is inserted below
          // through PostgREST so the CREATE audit row records this Super Admin.
          user_metadata: { name: cleanName, itams_admin_managed: true },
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
            data: { name: cleanName, itams_admin_managed: true },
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

        // Only Super Admins reach this point, so naming a missing account leaks nothing to
        // outsiders and stops a typo from looking like success.
        const { data: targetProfile, error: lookupError } = await adminClient
          .from("user_profiles")
          .select("id, email")
          .eq("email", cleanEmail)
          .maybeSingle();

        if (lookupError) {
          return new Response(
            JSON.stringify({ error: "Database error during user lookup: " + lookupError.message }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        if (!targetProfile) {
          return new Response(
            JSON.stringify({ error: `No user account exists with email ${cleanEmail}. No recovery email was sent.` }),
            { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        // MANDATORY SECURITY RULE: Dispatch recovery email directly to user's registered inbox.
        // Never generate or expose recovery tokens, action links, or credentials in API responses or server logs.
        const { error: resetError } = await adminClient.auth.resetPasswordForEmail(cleanEmail);

        if (resetError) {
          return new Response(
            JSON.stringify({ error: resetError.message }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        // Audit trail: who sent a password reset to whom (no token or link is stored)
        const { error: auditError } = await adminClient.from("user_role_history").insert({
          user_id: targetProfile.id,
          user_email: cleanEmail,
          action: "PASSWORD_RESET",
          changed_by: callerUser.id,
          changed_by_name: callerProfile.name || "Super Admin",
          notes: "Password recovery email sent by Super Admin",
        });
        if (auditError) {
          console.error("Password reset sent, but the audit row failed:", auditError.message);
        }

        return new Response(
          JSON.stringify({
            success: true,
            message: `A secure password recovery email has been dispatched directly to ${cleanEmail}.`,
            audit_logged: !auditError,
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

        // Accept only a real boolean: Boolean() would turn a missing value into false
        // (deactivate) and the string "false" into true (activate).
        if (typeof isActive !== "boolean") {
          return new Response(
            JSON.stringify({ error: "isActive must be a boolean (true or false)." }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const targetActive = isActive;

        // The target must exist: an unknown id is a 404, not a failed ban (500)
        const { data: targetProfile, error: targetLookupError } = await adminClient
          .from("user_profiles")
          .select("role, is_active")
          .eq("id", userId)
          .maybeSingle();

        if (targetLookupError) {
          console.error("toggle_user_status lookup failed:", targetLookupError.message);
          return new Response(
            JSON.stringify({ error: "Could not read the user profile. Try again." }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        if (!targetProfile) {
          return new Response(
            JSON.stringify({ error: "User not found." }),
            { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        // Safety: Protect last active Super Admin from deactivation
        if (!targetActive) {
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
          .maybeSingle();

        // A database error is a 500 with a plain message (details go to the log only);
        // no row is a 404.
        if (targetError) {
          console.error("delete_user lookup failed:", targetError.message);
          return new Response(
            JSON.stringify({ error: "Could not read the user profile. Try again." }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        if (!targetProfile) {
          return new Response(
            JSON.stringify({ error: "User not found." }),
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

        // PHASE 1: DELETE THE DATABASE PROFILE FIRST
        // Without a profile the account has zero access at once. The delete goes through
        // PostgREST with x-itams-actor-id, so the DELETE audit row records this Super Admin
        // and the user's real role. (Deleting the auth user first would remove the profile by
        // ON DELETE CASCADE inside GoTrue's session, where no actor is known.)
        const { error: profileDeleteError } = await adminClient
          .from("user_profiles")
          .delete()
          .eq("id", userId);

        if (profileDeleteError) {
          return new Response(
            JSON.stringify({
              error: "Failed to delete user profile: " + profileDeleteError.message,
              phase: "profile_deletion",
              status: "aborted_cleanly",
            }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        // PHASE 2: AUTH SERVICE DELETION
        const { error: deleteAuthError } = await adminClient.auth.admin.deleteUser(userId);
        // 404 / user_not_found: the auth user is already gone, so the deletion is complete
        const authAlreadyGone =
          deleteAuthError?.status === 404 || (deleteAuthError as any)?.code === "user_not_found";

        if (deleteAuthError && !authAlreadyGone) {
          // Compensation: restore the profile as it was (logged as a CREATE by this Super Admin)
          console.error("Auth deletion failed; restoring profile:", deleteAuthError.message);
          const { error: restoreError } = await adminClient.from("user_profiles").insert({
            id: targetProfile.id,
            email: targetProfile.email,
            name: targetProfile.name,
            role: targetProfile.role,
            is_active: targetProfile.is_active,
            approval_status: targetProfile.approval_status,
            all_companies: targetProfile.all_companies,
            allowed_companies: targetProfile.allowed_companies,
            employee_id: targetProfile.employee_id,
          });

          if (restoreError) {
            console.error("CRITICAL: Profile restore failed after Auth deletion failure:", restoreError.message);
            return new Response(
              JSON.stringify({
                error:
                  "Auth deletion failed, and the profile could not be restored. The account has no profile, so it has no access. Delete the user in Supabase Auth to finish.",
                phase: "auth_deletion_and_compensation",
                auth_deleted: false,
                profile_restored: false,
                auth_error: deleteAuthError.message,
                compensation_error: restoreError.message,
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

        return new Response(
          JSON.stringify({
            success: true,
            message: `User account (${targetProfile.email}) and authentication credentials have been permanently deleted.`,
            deleted_user_id: userId,
          }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // "reconcile_orphans" was removed: user_profiles.id references auth.users(id)
      // ON DELETE CASCADE, so a profile without an auth user cannot exist, and delete_user
      // now deletes the profile first. The app never called the action.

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
