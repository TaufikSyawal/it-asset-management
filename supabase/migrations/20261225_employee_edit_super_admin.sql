-- ------------------------------------------------------------------------------
-- Employees: only SUPER_ADMIN may edit or deactivate, and nobody deletes through
-- the app, so asset history keeps pointing to the person.
-- IT_ADMIN keeps what it already had for reading and adding employees.
-- ------------------------------------------------------------------------------
begin;

drop policy if exists "Employees manage restricted to IT_ADMIN and SUPER_ADMIN" on public.employees;

drop policy if exists "Employees readable by asset managers" on public.employees;
create policy "Employees readable by asset managers"
  on public.employees for select
  to authenticated
  using (public.can_manage_assets());

drop policy if exists "Employees insert by asset managers" on public.employees;
create policy "Employees insert by asset managers"
  on public.employees for insert
  to authenticated
  with check (public.can_manage_assets());

drop policy if exists "Employees update by super admin" on public.employees;
create policy "Employees update by super admin"
  on public.employees for update
  to authenticated
  using (public.get_current_role() = 'SUPER_ADMIN')
  with check (public.get_current_role() = 'SUPER_ADMIN');

-- An employee who still holds devices cannot be deactivated or moved to another company
create or replace function public.guard_employee_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if ((new.status = 'INACTIVE' and old.status is distinct from new.status)
      or new.company_id is distinct from old.company_id)
     and exists (
       select 1 from public.assets
       where assigned_employee_id = old.id and coalesce(is_archived, false) = false
     )
  then
    raise exception 'This employee still holds company devices. Return them first.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_employee_change on public.employees;
create trigger trg_guard_employee_change
  before update on public.employees
  for each row execute function public.guard_employee_change();

-- No new device can be assigned to an inactive employee
create or replace function public.guard_asset_assignee()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.assigned_employee_id is not null
     and (tg_op = 'INSERT' or new.assigned_employee_id is distinct from old.assigned_employee_id)
     and exists (
       select 1 from public.employees
       where id = new.assigned_employee_id and status = 'INACTIVE'
     )
  then
    raise exception 'This employee is inactive and cannot receive a device.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_asset_assignee on public.assets;
create trigger trg_guard_asset_assignee
  before insert or update on public.assets
  for each row execute function public.guard_asset_assignee();

commit;
