-- ==============================================================================
-- AUDIT ACTOR FOR ADMINISTRATIVE USER OPERATIONS (finding 4)
-- ------------------------------------------------------------------------------
-- Problem: user_role_history.changed_by is filled from auth.uid(). Rows written by
-- the admin-user-ops edge function had no actor:
--   * CREATE rows came from handle_new_auth_user(), which runs in GoTrue's own
--     database session when the auth user is inserted (auth.uid() is null).
--   * DELETE rows came from the ON DELETE CASCADE of auth.users (GoTrue session).
--   * service-role writes from the function had no user at all (auth.uid() is null).
--
-- Fix:
--   1. public.audit_actor_id(): auth.uid(), else the "x-itams-actor-id" request
--      header, trusted ONLY when the PostgREST request uses the service_role key.
--      The edge function sends that header with the verified caller id.
--   2. The 3 audit trigger functions use audit_actor_id() instead of auth.uid().
--   3. public.audit_actor_name(): label for changed_by_name. Rows with no actor
--      say where the change came from ('Self-registration', 'Auth service',
--      'Service role (no user)', 'Direct database change'), never a made-up admin.
--   4. handle_new_auth_user() skips the profile when the new auth user carries
--      user_metadata "itams_admin_managed": true. The edge function then inserts
--      the profile itself through PostgREST, so the CREATE row has the actor.
--      A self-signup that sets this flag only ends up with no profile, which
--      means no access: the flag cannot raise privileges.
-- Idempotent: only CREATE OR REPLACE.
-- ==============================================================================

-- 1. Actor resolution -----------------------------------------------------------
create or replace function public.audit_actor_id()
returns uuid
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_claims json;
  v_headers json;
  v_actor text;
begin
  if v_uid is not null then
    return v_uid;
  end if;

  begin
    v_claims  := nullif(current_setting('request.jwt.claims', true), '')::json;
    v_headers := nullif(current_setting('request.headers', true), '')::json;
  exception when others then
    return null;
  end;

  -- Trust the header only for service_role requests (the edge function's admin client)
  if v_claims is null or (v_claims->>'role') is distinct from 'service_role' then
    return null;
  end if;

  v_actor := v_headers->>'x-itams-actor-id';
  if v_actor ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return v_actor::uuid;
  end if;
  return null;
end;
$$;

revoke all on function public.audit_actor_id() from public, anon, authenticated;

-- 1b. Actor label for changed_by_name (N3) --------------------------------------
-- Rows with no actor used to say 'System Administrator', which looked like a
-- real admin. The label now says where the change came from.
-- session_user is the login role of the connection; it is not changed by
-- SECURITY DEFINER, so it tells GoTrue, PostgREST and direct logins apart.
create or replace function public.audit_actor_name(p_actor uuid, p_op text)
returns text
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text;
  v_role text;
begin
  if p_actor is not null then
    select coalesce(name, email) into v_name
    from public.user_profiles
    where id = p_actor;
    return coalesce(v_name, 'Unknown user ' || p_actor::text);
  end if;

  if session_user = 'supabase_auth_admin' then
    return case when p_op = 'CREATE' then 'Self-registration' else 'Auth service' end;
  end if;

  begin
    v_role := nullif(current_setting('request.jwt.claims', true), '')::json->>'role';
  exception when others then
    v_role := null;
  end;

  if v_role = 'service_role' then
    return 'Service role (no user)';
  elsif v_role is not null then
    return 'API request (' || v_role || ', no user)';
  end if;

  return 'Direct database change';
end;
$$;

revoke all on function public.audit_actor_name(uuid, text) from public, anon, authenticated;

-- 2. Audit triggers use the resolved actor --------------------------------------
create or replace function public.log_user_profile_creation()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := public.audit_actor_id();
begin

  insert into public.user_role_history (
    user_id, user_email, action, changed_by, changed_by_name,
    new_role, new_all_companies, new_allowed_companies, new_is_active,
    new_approval_status, new_employee_id, notes
  ) values (
    new.id, new.email, 'CREATE', v_actor, public.audit_actor_name(v_actor, 'CREATE'),
    new.role, new.all_companies, new.allowed_companies, new.is_active,
    new.approval_status, new.employee_id,
    case when new.approval_status = 'PENDING' then 'User registered (Pending Super Admin Approval)' else 'User account created with initial EMPLOYEE role' end
  );
  return new;
end;
$$;

create or replace function public.log_user_profile_changes()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid;
begin
  if old.role is distinct from new.role
     or old.all_companies is distinct from new.all_companies
     or old.allowed_companies is distinct from new.allowed_companies
     or old.is_active is distinct from new.is_active
     or old.approval_status is distinct from new.approval_status
     or old.employee_id is distinct from new.employee_id then

    v_actor := public.audit_actor_id();

    insert into public.user_role_history (
      user_id, user_email, action, changed_by, changed_by_name,
      old_role, new_role, old_all_companies, new_all_companies,
      old_allowed_companies, new_allowed_companies, old_is_active, new_is_active,
      old_approval_status, new_approval_status, old_employee_id, new_employee_id, notes
    ) values (
      new.id, new.email, 'UPDATE', v_actor, public.audit_actor_name(v_actor, 'UPDATE'),
      old.role, new.role, old.all_companies, new.all_companies,
      old.allowed_companies, new.allowed_companies, old.is_active, new.is_active,
      old.approval_status, new.approval_status, old.employee_id, new.employee_id,
      case
        when old.approval_status is distinct from new.approval_status then 'Registration status updated to ' || new.approval_status
        else 'Administrative profile changes recorded'
      end
    );
  end if;
  return new;
end;
$$;

create or replace function public.log_user_profile_deletion()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := public.audit_actor_id();
begin

  insert into public.user_role_history (
    user_id, user_email, action, changed_by, changed_by_name,
    old_role, old_all_companies, old_allowed_companies, old_is_active,
    old_approval_status, old_employee_id, notes
  ) values (
    old.id, old.email, 'DELETE', v_actor, public.audit_actor_name(v_actor, 'DELETE'),
    old.role, old.all_companies, old.allowed_companies, old.is_active,
    old.approval_status, old.employee_id, 'User account deleted'
  );
  return old;
end;
$$;

-- 3. Admin-managed users get their profile from the edge function ---------------
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text;
begin
  -- Created by admin-user-ops (create_user / invite_user): the function inserts the
  -- profile itself, with the actor recorded. Skipping can only remove access.
  if (new.raw_user_meta_data->>'itams_admin_managed') = 'true' then
    return new;
  end if;

  v_name := coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1));

  insert into public.user_profiles (
    id, email, name, role, all_companies, allowed_companies, is_active, approval_status
  ) values (
    new.id, lower(new.email), coalesce(v_name, 'New User'),
    'EMPLOYEE'::public.user_role, false, '{}', true, 'PENDING'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;
