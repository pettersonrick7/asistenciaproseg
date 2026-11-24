-- Fix: Remove station-employee assignment restriction and overnight shift constraint.
-- Schedules are now station-agnostic templates; station assignment is separate.
-- Overnight shifts (end_time < start_time) are allowed for night shifts.

-- Drop the constraint that prevents overnight shifts
alter table public.schedules
  drop constraint if exists schedules_same_day_shift;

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

-- Ensure the trigger exists and uses the updated function
drop trigger if exists schedules_validate_site on public.schedules;
create trigger schedules_validate_site
before insert or update on public.schedules
for each row execute function public.validate_schedule_site();

-- Also update the exception validation to allow any station
create or replace function public.validate_schedule_exception_site()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Station-agnostic: skip validation when site_id is null
  if new.site_id is null then
    return new;
  end if;

  -- Allow any active station
  if not exists (
    select 1
    from public.work_sites
    where id = new.site_id
      and active = true
  ) then
    raise exception 'schedule_site_not_found' using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists schedule_exceptions_validate_site on public.schedule_exceptions;
create trigger schedule_exceptions_validate_site
before insert or update on public.schedule_exceptions
for each row execute function public.validate_schedule_exception_site();