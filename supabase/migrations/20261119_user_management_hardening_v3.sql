-- ==============================================================================
-- PRODUCTION HARDENING REVISION 7: CENTRALIZED USER MANAGEMENT & RBAC GOVERNANCE
-- Architecture: Zero-Trust Deny-by-Default, Anti-Privilege Escalation,
-- Last Super Admin Row-Locking Protection, Non-Cascading Immutable Role Audit Trail,
-- Complete Removal of SECURITY DEFINER Authorization Bypasses,
-- Explicit Grant Least-Privilege, Strict Removal of Implicit Role Fallbacks
-- Target: Supabase PostgreSQL (dhwtybzvkhcsqzrtgohn)
-- ==============================================================================

begin;

-- ------------------------------------------------------------------------------
-- 1. SCHEMA PREREQUISITES & COLUMN DEFINITIONS
-- ------------------------------------------------------------------------------

-- Ensure account active status column exists on user_profiles
alter table public.user_profiles add column if not exists is_active boolean not null default true;
create index if not exists idx_user_profiles_is_active on public.user_profiles(is_active);

-- Ensure registration approval status column exists on user_profiles
-- Step 1: Add column with explicit default 'PENDING' to enforce zero-trust deny-by-default for all newly inserted profiles
alter table public.user_profiles add column if not exists approval_status text not null default 'PENDING' check (approval_status in ('PENDING', 'APPROVED', 'REJECTED'));
create index if not exists idx_user_profiles_approval_status on public.user_profiles(approval_status);

-- Step 2: Explicitly preserve existing pre-migration accounts (e.g. original Super Admin syawalludint@gmail.com) as APPROVED
update public.user_profiles set approval_status = 'APPROVED' where role = 'SUPER_ADMIN';

-- Step 3: Strictly enforce deny-by-default: ensure the column default remains 'PENDING'
alter table public.user_profiles alter column approval_status set default 'PENDING';

-- Ensure company active status column exists on companies
alter table public.companies add column if not exists is_active boolean not null default true;

-- ------------------------------------------------------------------------------
-- 2. IMMUTABLE USER ROLE & PERMISSION AUDIT HISTORY TABLE
-- Preserves audit history permanently without cascading deletion when profiles are removed
-- ------------------------------------------------------------------------------

create table if not exists public.user_role_history (
  id text primary key default gen_random_uuid()::text,
  user_id uuid not null,
  user_email text not null,
  action text not null default 'UPDATE', -- 'CREATE', 'UPDATE', 'DELETE'
  changed_by uuid references auth.users(id) on delete set null,
  changed_by_name text,
  old_role public.user_role,
  new_role public.user_role,
  old_all_companies boolean,
  new_all_companies boolean,
  old_allowed_companies text[],
  new_allowed_companies text[],
  old_is_active boolean,
  new_is_active boolean,
  old_approval_status text,
  new_approval_status text,
  old_employee_id text,
  new_employee_id text,
  notes text,
  created_at timestamptz not null default timezone('utc'::text, now())
);

-- Ensure approval status columns exist in case table was created earlier
alter table public.user_role_history add column if not exists old_approval_status text;
alter table public.user_role_history add column if not exists new_approval_status text;

create index if not exists idx_user_role_history_user on public.user_role_history(user_id);
create index if not exists idx_user_role_history_created on public.user_role_history(created_at desc);

-- Enable Row Level Security on audit trail
alter table public.user_role_history enable row level security;

-- Drop obsolete policies if exist
drop policy if exists "Super Admins can view all role history" on public.user_role_history;
drop policy if exists "Users can view own role history" on public.user_role_history;
drop policy if exists "Role history insert is forbidden for application users" on public.user_role_history;
drop policy if exists "Role history is immutable (no update)" on public.user_role_history;
drop policy if exists "Role history is immutable (no delete)" on public.user_role_history;

-- Super Admins can view all history; users can view their own history
create policy "Super Admins can view all role history"
  on public.user_role_history for select
  to authenticated
  using (
    public.get_current_role() = 'SUPER_ADMIN'
    or user_id = auth.uid()
  );

-- Direct client inserts are strictly forbidden. All inserts must occur via security definer trigger.
create policy "Role history insert is forbidden for application users"
  on public.user_role_history for insert
  to authenticated
  with check (false);

-- Audit history is append-only and permanently immutable (no update)
create policy "Role history is immutable (no update)"
  on public.user_role_history for update
  to authenticated
  using (false);

-- Audit history is append-only and permanently immutable (no delete)
create policy "Role history is immutable (no delete)"
  on public.user_role_history for delete
  to authenticated
  using (false);

-- ------------------------------------------------------------------------------
-- 3. HARDEN SECURITY DEFINER HELPER FUNCTIONS (REVISION 6: ZERO BYPASSES)
-- Strict Deny-by-Default: No Implicit Roles, Explicit search_path = public, pg_temp
-- REMOVED: current_user in ('postgres', ...) and current_setting('is_superuser')
-- All authorization resolves strictly from auth.uid() and active user_profiles
-- ------------------------------------------------------------------------------

-- 3.1 Resolve active user profile
create or replace function public.get_current_profile()
returns public.user_profiles
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select * from public.user_profiles
  where id = auth.uid() and is_active = true and approval_status = 'APPROVED';
$$;

-- 3.2 Resolve active user role (Returns NULL for unauthenticated, unprofiled, unapproved, or deactivated users)
create or replace function public.get_current_role()
returns public.user_role
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select case 
    when auth.uid() is null then null
    else (select role from public.user_profiles where id = auth.uid() and is_active = true and approval_status = 'APPROVED')
  end;
$$;

-- 3.3 Validate multi-company access (Strict: Returns FALSE for null auth.uid(), null company, unapproved, or deactivated account)
create or replace function public.can_access_company(target_company_id text)
returns boolean
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select case 
    when auth.uid() is null or target_company_id is null then false
    else exists (
      select 1 from public.user_profiles up
      join public.companies c on c.id = target_company_id
      where up.id = auth.uid()
        and up.is_active = true
        and up.approval_status = 'APPROVED'
        and up.role is not null
        and c.is_active = true
        and (
          up.role = 'SUPER_ADMIN'
          or up.all_companies = true
          or c.code = any(up.allowed_companies)
        )
    )
  end;
$$;

-- 3.4 Validate financial data view permissions (SUPER_ADMIN, MANAGEMENT, FINANCE)
create or replace function public.can_view_financials()
returns boolean
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select case 
    when auth.uid() is null then false
    else exists (
      select 1 from public.user_profiles
      where id = auth.uid()
        and is_active = true
        and approval_status = 'APPROVED'
        and role in ('SUPER_ADMIN', 'MANAGEMENT', 'FINANCE')
    )
  end;
$$;

-- 3.5 Validate financial data edit permissions (Strictly SUPER_ADMIN and FINANCE only; MANAGEMENT is read-only)
create or replace function public.can_edit_financials()
returns boolean
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select case 
    when auth.uid() is null then false
    else exists (
      select 1 from public.user_profiles
      where id = auth.uid()
        and is_active = true
        and approval_status = 'APPROVED'
        and role in ('SUPER_ADMIN', 'FINANCE')
    )
  end;
$$;

-- 3.6 Validate hardware asset management permissions (SUPER_ADMIN, IT_ADMIN)
create or replace function public.can_manage_assets()
returns boolean
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select case 
    when auth.uid() is null then false
    else exists (
      select 1 from public.user_profiles
      where id = auth.uid()
        and is_active = true
        and approval_status = 'APPROVED'
        and role in ('SUPER_ADMIN', 'IT_ADMIN')
    )
  end;
$$;

-- 3.7 Validate Stock Opname audit permissions (SUPER_ADMIN, IT_ADMIN, AUDITOR)
create or replace function public.can_reconcile_opname()
returns boolean
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select case 
    when auth.uid() is null then false
    else exists (
      select 1 from public.user_profiles
      where id = auth.uid()
        and is_active = true
        and approval_status = 'APPROVED'
        and role in ('SUPER_ADMIN', 'IT_ADMIN', 'AUDITOR')
    )
  end;
$$;

-- 3.8 Resolve current employee ID
create or replace function public.get_current_employee_id()
returns text
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select case 
    when auth.uid() is null then null
    else (select employee_id from public.user_profiles where id = auth.uid() and is_active = true and approval_status = 'APPROVED')
  end;
$$;

-- ------------------------------------------------------------------------------
-- 4. ANTI-PRIVILEGE ESCALATION TRIGGER
-- Strictly prevents unauthorized direct modifications to roles, scopes, active statuses, and employee links
-- Authenticated caller identity is verified via public.get_current_role()
-- ------------------------------------------------------------------------------

create or replace function public.prevent_unauthorized_profile_updates()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller_role public.user_role;
begin
  -- Validate caller permissions for authenticated application sessions
  if auth.uid() is not null then
    v_caller_role := public.get_current_role();

    -- If caller is not an active SUPER_ADMIN:
    if v_caller_role is distinct from 'SUPER_ADMIN' then
      -- Non-Super Admins can NEVER modify role
      if old.role is distinct from new.role then
        raise exception 'Privilege Escalation Blocked: Only Super Admins can modify user roles.';
      end if;

      -- Non-Super Admins can NEVER modify company access permissions
      if old.all_companies is distinct from new.all_companies or old.allowed_companies is distinct from new.allowed_companies then
        raise exception 'Privilege Escalation Blocked: Only Super Admins can modify company access permissions.';
      end if;

      -- Non-Super Admins can NEVER activate or deactivate accounts
      if old.is_active is distinct from new.is_active then
        raise exception 'Security Violation: Only Super Admins can activate or deactivate user accounts.';
      end if;

      -- Non-Super Admins can NEVER modify approval status
      if old.approval_status is distinct from new.approval_status then
        raise exception 'Privilege Escalation Blocked: Only Super Admins can approve or reject user registrations.';
      end if;

      -- Non-Super Admins can NEVER link or modify employee ID
      if old.employee_id is distinct from new.employee_id then
        raise exception 'Privilege Escalation Blocked: Only Super Admins can link or modify employee ID.';
      end if;

      -- Non-Super Admins can NEVER change registered email
      if old.email is distinct from new.email then
        raise exception 'Security Violation: User email can only be updated through verified authentication procedures.';
      end if;

      -- Non-Super Admins can NEVER change user UUID
      if old.id is distinct from new.id then
        raise exception 'Security Violation: Cannot change user identity key.';
      end if;

      -- Non-Super Admins cannot modify another user's profile
      if old.id != auth.uid() then
        raise exception 'Access Denied: You cannot modify another users profile.';
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_prevent_unauthorized_profile_updates on public.user_profiles;
create trigger trg_prevent_unauthorized_profile_updates
  before update on public.user_profiles
  for each row execute function public.prevent_unauthorized_profile_updates();

-- ------------------------------------------------------------------------------
-- 5. LAST ACTIVE SUPER ADMIN PROTECTION TRIGGER (CONCURRENCY-SAFE ROW LOCKING)
-- Protects the last active Super Admin from demotion, deactivation, deletion, and race conditions
-- ------------------------------------------------------------------------------

create or replace function public.protect_last_super_admin()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_other_admin_count integer;
begin
  -- Handle UPDATE: demotion, deactivation, or unapproval
  if tg_op = 'UPDATE' then
    if old.role = 'SUPER_ADMIN' and old.is_active = true and old.approval_status = 'APPROVED'
       and (new.role != 'SUPER_ADMIN' or new.is_active = false or new.approval_status != 'APPROVED') then
      -- Transaction-scoped advisory lock serializes concurrent super admin modifications and eliminates deadlocks
      perform pg_advisory_xact_lock(hashtext('protect_last_super_admin'));

      select count(*) into v_other_admin_count
      from public.user_profiles
      where role = 'SUPER_ADMIN'
        and is_active = true
        and approval_status = 'APPROVED'
        and id != old.id;

      if v_other_admin_count = 0 then
        raise exception 'Security Protection: Cannot demote, deactivate, or unapprove the last remaining active Super Admin account.';
      end if;
    end if;
    return new;
  end if;

  -- Handle DELETE: account deletion
  if tg_op = 'DELETE' then
    if old.role = 'SUPER_ADMIN' and old.is_active = true and old.approval_status = 'APPROVED' then
      -- Transaction-scoped advisory lock serializes concurrent super admin modifications and eliminates deadlocks
      perform pg_advisory_xact_lock(hashtext('protect_last_super_admin'));

      select count(*) into v_other_admin_count
      from public.user_profiles
      where role = 'SUPER_ADMIN'
        and is_active = true
        and approval_status = 'APPROVED'
        and id != old.id;

      if v_other_admin_count = 0 then
        raise exception 'Security Protection: Cannot delete the last remaining active Super Admin account.';
      end if;
    end if;
    return old;
  end if;

  return null;
end;
$$;

drop trigger if exists trg_protect_last_super_admin on public.user_profiles;
create trigger trg_protect_last_super_admin
  before update or delete on public.user_profiles
  for each row execute function public.protect_last_super_admin();

-- ------------------------------------------------------------------------------
-- 6. COMPREHENSIVE ROLE, SCOPE, AND EMPLOYEE LINKAGE AUDIT LOGGING TRIGGERS
-- Captures account creation, updates, and deletion into immutable audit table
-- ------------------------------------------------------------------------------

-- 6.1 Audit on INSERT (Account Creation)
create or replace function public.log_user_profile_creation()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller_name text;
begin
  select coalesce(name, email, 'System Operator') into v_caller_name
  from public.user_profiles
  where id = auth.uid();

  insert into public.user_role_history (
    user_id,
    user_email,
    action,
    changed_by,
    changed_by_name,
    new_role,
    new_all_companies,
    new_allowed_companies,
    new_is_active,
    new_approval_status,
    new_employee_id,
    notes
  ) values (
    new.id,
    new.email,
    'CREATE',
    auth.uid(),
    coalesce(v_caller_name, 'System Administrator'),
    new.role,
    new.all_companies,
    new.allowed_companies,
    new.is_active,
    new.approval_status,
    new.employee_id,
    case when new.approval_status = 'PENDING' then 'User registered (Pending Super Admin Approval)' else 'User account created with initial EMPLOYEE role' end
  );
  return new;
end;
$$;

drop trigger if exists trg_log_user_profile_creation on public.user_profiles;
create trigger trg_log_user_profile_creation
  after insert on public.user_profiles
  for each row execute function public.log_user_profile_creation();

-- 6.2 Audit on UPDATE (Role, Scope, Status, Employee ID)
create or replace function public.log_user_profile_changes()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller_name text;
begin
  if old.role is distinct from new.role
     or old.all_companies is distinct from new.all_companies
     or old.allowed_companies is distinct from new.allowed_companies
     or old.is_active is distinct from new.is_active
     or old.approval_status is distinct from new.approval_status
     or old.employee_id is distinct from new.employee_id then

    select coalesce(name, email, 'Super Admin') into v_caller_name
    from public.user_profiles
    where id = auth.uid();

    insert into public.user_role_history (
      user_id,
      user_email,
      action,
      changed_by,
      changed_by_name,
      old_role,
      new_role,
      old_all_companies,
      new_all_companies,
      old_allowed_companies,
      new_allowed_companies,
      old_is_active,
      new_is_active,
      old_approval_status,
      new_approval_status,
      old_employee_id,
      new_employee_id,
      notes
    ) values (
      new.id,
      new.email,
      'UPDATE',
      auth.uid(),
      coalesce(v_caller_name, 'System Administrator'),
      old.role,
      new.role,
      old.all_companies,
      new.all_companies,
      old.allowed_companies,
      new.allowed_companies,
      old.is_active,
      new.is_active,
      old.approval_status,
      new.approval_status,
      old.employee_id,
      new.employee_id,
      case 
        when old.approval_status is distinct from new.approval_status then 'Registration status updated to ' || new.approval_status
        else 'Administrative profile changes recorded'
      end
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_log_user_profile_changes on public.user_profiles;
create trigger trg_log_user_profile_changes
  after update on public.user_profiles
  for each row execute function public.log_user_profile_changes();

-- 6.3 Audit on DELETE (Account Removal)
create or replace function public.log_user_profile_deletion()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller_name text;
begin
  select coalesce(name, email, 'Super Admin') into v_caller_name
  from public.user_profiles
  where id = auth.uid();

  insert into public.user_role_history (
    user_id,
    user_email,
    action,
    changed_by,
    changed_by_name,
    old_role,
    old_all_companies,
    old_allowed_companies,
    old_is_active,
    old_approval_status,
    old_employee_id,
    notes
  ) values (
    old.id,
    old.email,
    'DELETE',
    auth.uid(),
    coalesce(v_caller_name, 'System Administrator'),
    old.role,
    old.all_companies,
    old.allowed_companies,
    old.is_active,
    old.approval_status,
    old.employee_id,
    'User account deleted'
  );
  return old;
end;
$$;

drop trigger if exists trg_log_user_profile_deletion on public.user_profiles;
create trigger trg_log_user_profile_deletion
  before delete on public.user_profiles
  for each row execute function public.log_user_profile_deletion();

-- ------------------------------------------------------------------------------
-- 7. REVISE USER PROFILES RLS POLICIES
-- ------------------------------------------------------------------------------

drop policy if exists "Profiles are viewable by everyone" on public.user_profiles;
drop policy if exists "Profiles are viewable by authenticated" on public.user_profiles;
drop policy if exists "Profiles update by user or admin" on public.user_profiles;
drop policy if exists "Users can update own profile" on public.user_profiles;
drop policy if exists "Super Admins can update all profiles" on public.user_profiles;
drop policy if exists "Users can update own display name" on public.user_profiles;
drop policy if exists "Super Admins can delete profiles" on public.user_profiles;
drop policy if exists "User profiles selectable by authorized users" on public.user_profiles;

-- Super Admins can view all profiles; regular users can view their own profile
create policy "User profiles selectable by authorized users"
  on public.user_profiles for select
  to authenticated
  using (
    public.get_current_role() = 'SUPER_ADMIN'
    or id = auth.uid()
  );

-- Super Admins can update all profiles; regular users can only update their own display name
create policy "Super Admins can update all profiles"
  on public.user_profiles for update
  to authenticated
  using (public.get_current_role() = 'SUPER_ADMIN')
  with check (public.get_current_role() = 'SUPER_ADMIN');

create policy "Users can update own display name"
  on public.user_profiles for update
  to authenticated
  using (id = auth.uid() and public.get_current_role() is not null)
  with check (id = auth.uid() and public.get_current_role() is not null);

-- Super Admins can delete user profiles
create policy "Super Admins can delete profiles"
  on public.user_profiles for delete
  to authenticated
  using (public.get_current_role() = 'SUPER_ADMIN');

-- 7.4 Employees Table RLS (Strict Non-Admin Isolation)
-- Non-EMPLOYEE roles view within company scope; EMPLOYEE can ONLY view their own record
drop policy if exists "Employees selectable by company members" on public.employees;
create policy "Employees selectable by company members"
  on public.employees for select
  to authenticated
  using (
    public.can_access_company(company_id)
    and (
      public.get_current_role() != 'EMPLOYEE'
      or id = public.get_current_employee_id()
    )
  );

-- 7.5 Asset Assignments Table RLS (Strict Non-Admin Isolation)
-- Non-EMPLOYEE roles view within company scope; EMPLOYEE can ONLY view their own assignments
drop policy if exists "Assignments selectable by company members" on public.asset_assignments;
create policy "Assignments selectable by company members"
  on public.asset_assignments for select
  to authenticated
  using (
    exists (
      select 1 from public.assets a
      where a.id = asset_id and public.can_access_company(a.company_id)
    )
    and (
      public.get_current_role() != 'EMPLOYEE'
      or employee_id = public.get_current_employee_id()
    )
  );

-- 7.6 Asset Histories Table RLS (Strict Non-Admin Isolation)
-- Non-EMPLOYEE roles view within company scope; EMPLOYEE can ONLY view history of own assigned equipment
drop policy if exists "Histories selectable by company members" on public.asset_histories;
create policy "Histories selectable by company members"
  on public.asset_histories for select
  to authenticated
  using (
    exists (
      select 1 from public.assets a
      where a.id = asset_id and public.can_access_company(a.company_id)
      and (
        public.get_current_role() != 'EMPLOYEE'
        or a.assigned_employee_id = public.get_current_employee_id()
      )
    )
  );

-- 7.7 Assets Table RLS (Strict Employee Self-Custody Isolation)
-- Non-EMPLOYEE roles view within company scope; EMPLOYEE can ONLY view their own assigned hardware
drop policy if exists "Assets selectable by company members" on public.assets;
create policy "Assets selectable by company members"
  on public.assets for select
  to authenticated
  using (
    public.can_access_company(company_id)
    and (
      public.get_current_role() != 'EMPLOYEE'
      or assigned_employee_id = public.get_current_employee_id()
    )
  );

-- ------------------------------------------------------------------------------
-- 8. SECURE AUTH NEW-USER TRIGGER (PERMANENTLY DISABLE AUTO-ELEVATION)
-- All new users strictly default to EMPLOYEE with zero company access
-- ------------------------------------------------------------------------------

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text;
begin
  v_name := coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1));

  insert into public.user_profiles (
    id,
    email,
    name,
    role,
    all_companies,
    allowed_companies,
    is_active,
    approval_status
  ) values (
    new.id,
    lower(new.email),
    coalesce(v_name, 'New User'),
    'EMPLOYEE'::public.user_role,
    false,
    '{}',
    true,
    'PENDING'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ------------------------------------------------------------------------------
-- 9. STRICT LEAST-PRIVILEGE GRANTS & PRIVILEGE HARDENING
-- ------------------------------------------------------------------------------

-- Table permissions: assets (SELECT granted to authenticated for assets_view with security_invoker = true and RLS)
grant select on public.assets to authenticated;
grant select on public.assets_view to authenticated;

-- Table permissions: user_profiles (Direct client INSERT is forbidden; profile creation via trigger/service_role)
revoke all on public.user_profiles from public, anon;
revoke insert on public.user_profiles from authenticated, anon;
grant select, update on public.user_profiles to authenticated;

-- Table permissions: user_role_history (Strictly immutable; client INSERT/UPDATE/DELETE/TRUNCATE forbidden)
revoke all on public.user_role_history from public, anon;
revoke insert, update, delete, truncate on public.user_role_history from authenticated;
grant select on public.user_role_history to authenticated;

-- Explicit function execution grants for authenticated users
grant execute on function public.get_current_profile() to authenticated;
grant execute on function public.get_current_role() to authenticated;
grant execute on function public.can_access_company(text) to authenticated;
grant execute on function public.can_view_financials() to authenticated;
grant execute on function public.can_edit_financials() to authenticated;
grant execute on function public.can_manage_assets() to authenticated;
grant execute on function public.can_reconcile_opname() to authenticated;
grant execute on function public.get_current_employee_id() to authenticated;

-- Operational workflow RPC grants (preserving assignments & stock opname across all schemas)
do $$ begin
  grant execute on function public.perform_asset_assignment(text, text, text, public.physical_condition, text, text) to authenticated;
exception when undefined_function then null; end $$;

do $$ begin
  grant execute on function public.perform_asset_assignment(text, public.assignment_action, text, public.physical_condition, text, text) to authenticated;
exception when undefined_function then null; end $$;

do $$ begin
  grant execute on function public.create_stock_opname_session(text, text, text, text, text) to authenticated;
exception when undefined_function then null; end $$;

do $$ begin
  grant execute on function public.record_stock_opname_scan(text, text, text, public.physical_condition, text, text, timestamptz) to authenticated;
exception when undefined_function then null; end $$;

do $$ begin
  grant execute on function public.record_stock_opname_scan(text, text, text, public.physical_condition, text, text) to authenticated;
exception when undefined_function then null; end $$;

do $$ begin
  grant execute on function public.reconcile_stock_opname(text, text) to authenticated;
exception when undefined_function then null; end $$;

commit;
