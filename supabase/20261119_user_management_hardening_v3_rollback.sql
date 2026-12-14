-- ==============================================================================
-- SAFE PRODUCTION ROLLBACK SCRIPT: REVISION 8 USER MANAGEMENT HARDENING
-- Restores pre-migration baseline functions and policies
-- PRESERVES: Existing users, passwords, companies (GMD, GMC, TEL, RCI),
-- user_profiles, assets, employees, and audit history.
-- ZERO PRIVILEGE ESCALATION: Retains deny-by-default for handle_new_auth_user().
-- Target: Supabase PostgreSQL (dhwtybzvkhcsqzrtgohn)
-- ==============================================================================

begin;

-- 1. PRESERVE CRITICAL SECURITY DEFENSE TRIGGERS IN ROLLBACK
-- The Anti-Privilege Escalation trigger and Last Super Admin Protection trigger
-- are PERMANENT SECURITY GUARDS that MUST REMAIN ACTIVE even after rollback.

-- 1.1 Preserve Anti-Privilege Escalation Trigger
create or replace function public.prevent_unauthorized_profile_updates()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller_role public.user_role;
begin
  if auth.uid() is not null then
    v_caller_role := public.get_current_role();
    if v_caller_role is distinct from 'SUPER_ADMIN' then
      if old.role is distinct from new.role then
        raise exception 'Privilege Escalation Blocked: Only Super Admins can modify user roles.';
      end if;
      if old.all_companies is distinct from new.all_companies or old.allowed_companies is distinct from new.allowed_companies then
        raise exception 'Privilege Escalation Blocked: Only Super Admins can modify company access permissions.';
      end if;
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

-- 1.2 Preserve Last Active Super Admin Protection Trigger (Advisory Locking)
create or replace function public.protect_last_super_admin()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_other_admin_count integer;
begin
  if tg_op = 'UPDATE' then
    if old.role = 'SUPER_ADMIN' and (new.role != 'SUPER_ADMIN') then
      perform pg_advisory_xact_lock(hashtext('protect_last_super_admin'));
      select count(*) into v_other_admin_count
      from public.user_profiles
      where role = 'SUPER_ADMIN' and id != old.id;

      if v_other_admin_count = 0 then
        raise exception 'Security Protection: Cannot demote the last remaining active Super Admin account.';
      end if;
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.role = 'SUPER_ADMIN' then
      perform pg_advisory_xact_lock(hashtext('protect_last_super_admin'));
      select count(*) into v_other_admin_count
      from public.user_profiles
      where role = 'SUPER_ADMIN' and id != old.id;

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

-- 1.3 Clean up optional Revision 8 audit triggers
drop trigger if exists trg_log_user_profile_creation on public.user_profiles;
drop trigger if exists trg_log_user_profile_changes on public.user_profiles;
drop trigger if exists trg_log_user_profile_deletion on public.user_profiles;
drop function if exists public.log_user_profile_creation();
drop function if exists public.log_user_profile_changes();
drop function if exists public.log_user_profile_deletion();

-- 2. RESTORE PRE-MIGRATION POLICIES ON USER_PROFILES
drop policy if exists "User profiles selectable by authorized users" on public.user_profiles;
drop policy if exists "Super Admins can update all profiles" on public.user_profiles;
drop policy if exists "Users can update own display name" on public.user_profiles;
drop policy if exists "Super Admins can delete profiles" on public.user_profiles;
drop policy if exists "Users can read their own profile" on public.user_profiles;
drop policy if exists "Only SUPER_ADMIN can insert profiles" on public.user_profiles;
drop policy if exists "Only SUPER_ADMIN can update profiles" on public.user_profiles;
drop policy if exists "Only SUPER_ADMIN can delete profiles" on public.user_profiles;

create policy "Users can read their own profile"
  on public.user_profiles for select
  to authenticated
  using (id = auth.uid());

create policy "Only SUPER_ADMIN can insert profiles"
  on public.user_profiles for insert
  to authenticated
  with check (public.get_current_role() = 'SUPER_ADMIN'::public.user_role);

create policy "Only SUPER_ADMIN can update profiles"
  on public.user_profiles for update
  to authenticated
  using (public.get_current_role() = 'SUPER_ADMIN'::public.user_role)
  with check (public.get_current_role() = 'SUPER_ADMIN'::public.user_role);

create policy "Only SUPER_ADMIN can delete profiles"
  on public.user_profiles for delete
  to authenticated
  using (public.get_current_role() = 'SUPER_ADMIN'::public.user_role);

-- 3. RESTORE PRE-MIGRATION POLICIES ON EMPLOYEES, ASSIGNMENTS, HISTORIES, ASSETS
drop policy if exists "Employees selectable by company members" on public.employees;
create policy "Employees selectable by company members"
  on public.employees for select
  to authenticated
  using (public.can_access_company(company_id));

drop policy if exists "Assignments selectable by company members" on public.asset_assignments;
create policy "Assignments selectable by company members"
  on public.asset_assignments for select
  to authenticated
  using (
    exists (
      select 1 from public.assets a
      where a.id = asset_assignments.asset_id and public.can_access_company(a.company_id)
    )
  );

drop policy if exists "Histories selectable by company members" on public.asset_histories;
create policy "Histories selectable by company members"
  on public.asset_histories for select
  to authenticated
  using (
    exists (
      select 1 from public.assets a
      where a.id = asset_histories.asset_id and public.can_access_company(a.company_id)
    )
  );

drop policy if exists "Assets selectable by company members" on public.assets;
create policy "Assets selectable by company members"
  on public.assets for select
  to authenticated
  using (public.can_access_company(company_id));

-- 4. RESTORE PRE-MIGRATION CORE HELPER FUNCTIONS
create or replace function public.get_current_profile()
returns public.user_profiles
language sql
security definer
stable
as $$
  select * from public.user_profiles where id = auth.uid();
$$;

create or replace function public.get_current_role()
returns public.user_role
language sql
security definer
stable
as $$
  select role from public.user_profiles where id = auth.uid();
$$;

create or replace function public.can_access_company(target_company_id text)
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.user_profiles up
    join public.companies c on c.id = target_company_id
    where up.id = auth.uid()
      and (
        up.role = 'SUPER_ADMIN'::public.user_role
        or up.all_companies = true
        or c.code = any(up.allowed_companies)
      )
  );
$$;

create or replace function public.can_view_financials()
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.user_profiles
    where id = auth.uid()
      and role in ('SUPER_ADMIN'::public.user_role, 'MANAGEMENT'::public.user_role, 'FINANCE'::public.user_role)
  );
$$;

-- 5. SECURE BASELINE FOR NEW AUTH USERS (NO PRIVILEGE ESCALATION IN ROLLBACK)
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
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
    allowed_companies
  ) values (
    new.id,
    lower(new.email),
    coalesce(v_name, 'New User'),
    'EMPLOYEE'::public.user_role,
    false,
    '{}'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

commit;
