-- Phase 5 (Payroll): Backfill employee_hr records for existing employee profiles.
-- Creates an HR record for every active employee profile that doesn't have one.

insert into public.employee_hr (
  profile_id,
  employee_code,
  full_name,
  employment_status,
  hire_date,
  weekly_salary,
  shift_hours_per_day,
  created_by
)
select
  p.id,
  'EMP-' || upper(left(replace(p.id::text, '-', ''), 8)),
  p.full_name,
  case when p.active then 'active'::public.employment_status else 'inactive'::public.employment_status end,
  current_date,
  0,
  8,
  null
from public.profiles p
where p.role = 'employee'
  and p.active = true
  and not exists (
    select 1 from public.employee_hr eh where eh.profile_id = p.id
  );