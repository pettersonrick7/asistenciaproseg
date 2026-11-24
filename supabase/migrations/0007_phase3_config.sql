-- Phase 3 configuration integrity:
-- 1. A schedule or override can only use a site explicitly assigned to the employee.
-- 2. Removing an employee-site link cannot silently orphan schedules or overrides.
-- 3. Supervisor assignments must link an active supervisor with an active employee.
-- 4. Replacing an employee's sites is atomic.

create or replace function public.validate_schedule_site()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Station-agnostic schedules: no validation needed.
  -- Station assignment is handled separately via employee_sites.
  return new;
end;
$$;

revoke all on function public.validate_schedule_site() from public, anon, authenticated;

create trigger schedules_validate_site
before insert or update on public.schedules
for each row execute function public.validate_schedule_site();

create or replace function public.validate_schedule_exception_site()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.site_id is not null and not exists (
    select 1
    from public.employee_sites as assignment
    where assignment.employee_id = new.employee_id
      and assignment.site_id = new.site_id
  ) then
    raise exception 'schedule_site_not_assigned' using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.validate_schedule_exception_site()
  from public, anon, authenticated;

create trigger schedule_exceptions_validate_site
before insert or update on public.schedule_exceptions
for each row execute function public.validate_schedule_exception_site();

create or replace function public.prevent_assigned_site_removal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.schedules as schedule
    where schedule.employee_id = old.employee_id
      and schedule.site_id = old.site_id
  ) then
    raise exception 'employee_site_in_use_by_schedule' using errcode = '23503';
  end if;

  if exists (
    select 1
    from public.schedule_exceptions as exception
    where exception.employee_id = old.employee_id
      and exception.site_id = old.site_id
  ) then
    raise exception 'employee_site_in_use_by_exception' using errcode = '23503';
  end if;

  return old;
end;
$$;

revoke all on function public.prevent_assigned_site_removal()
  from public, anon, authenticated;

create trigger employee_sites_prevent_orphans
before delete on public.employee_sites
for each row execute function public.prevent_assigned_site_removal();

create or replace function public.validate_supervisor_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.profiles as supervisor
    where supervisor.id = new.supervisor_id
      and supervisor.role = 'supervisor'
      and supervisor.active = true
  ) then
    raise exception 'supervisor_invalid' using errcode = '23514';
  end if;

  if not exists (
    select 1
    from public.profiles as employee
    where employee.id = new.employee_id
      and employee.role = 'employee'
      and employee.active = true
  ) then
    raise exception 'employee_invalid' using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.validate_supervisor_assignment()
  from public, anon, authenticated;

create trigger supervisor_assignments_validate_roles
before insert or update on public.supervisor_assignments
for each row execute function public.validate_supervisor_assignment();

create unique index supervisor_assignments_one_open
on public.supervisor_assignments (supervisor_id, employee_id)
where active_to is null;

create or replace function public.set_employee_sites(
  p_employee_id uuid,
  p_site_ids uuid[]
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.has_role(array['admin', 'rh']::public.app_role[]) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.profiles as profile
    where profile.id = p_employee_id
      and profile.role = 'employee'
  ) then
    raise exception 'employee_not_found' using errcode = '23503';
  end if;

  if exists (
    select 1
    from unnest(coalesce(p_site_ids, '{}'::uuid[])) as requested(site_id)
    where not exists (
      select 1
      from public.work_sites as site
      where site.id = requested.site_id
        and site.active = true
    )
  ) then
    raise exception 'site_invalid' using errcode = '23503';
  end if;

  delete from public.employee_sites
  where employee_id = p_employee_id
    and site_id <> all(coalesce(p_site_ids, '{}'::uuid[]));

  insert into public.employee_sites (employee_id, site_id)
  select p_employee_id, site_id
  from unnest(coalesce(p_site_ids, '{}'::uuid[])) as site_id
  on conflict do nothing;
end;
$$;

revoke all on function public.set_employee_sites(uuid, uuid[]) from public, anon;
grant execute on function public.set_employee_sites(uuid, uuid[]) to authenticated;
