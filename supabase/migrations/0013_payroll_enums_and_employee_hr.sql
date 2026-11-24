-- Phase 5 (Payroll): Enums and employee_hr table
-- HR employment/payroll profile, separate from authentication identity.

-- 1. Payroll enums
create type public.employment_status as enum (
  'active',
  'inactive',
  'terminated'
);

create type public.payroll_day_status as enum (
  'worked',
  'rest_day',
  'worked_on_rest_day',
  'holiday_not_worked',
  'holiday_worked',
  'justified_absence',
  'unjustified_absence',
  'incomplete_attendance',
  'pending_capture',
  'manual_review'
);

create type public.payroll_day_source as enum (
  'attendance_sync',
  'rh_manual',
  'approved_adjustment'
);

create type public.payroll_adjustment_direction as enum (
  'earning',
  'deduction'
);

create type public.payroll_adjustment_status as enum (
  'pending',
  'approved',
  'rejected',
  'voided'
);

create type public.payroll_week_status as enum (
  'draft',
  'capturing',
  'calculating',
  'reconciling',
  'ready_for_approval',
  'closed'
);

-- 2. employee_hr table
create table public.employee_hr (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles(id) on delete set null,
  employee_code text not null unique,
  full_name text not null,
  job_title text,
  employment_status public.employment_status not null default 'active',
  hire_date date not null,
  termination_date date,
  weekly_salary numeric(12,2) not null default 0,
  shift_type text,
  shift_hours_per_day numeric(5,2) not null default 8,
  fixed_rest_day smallint,
  infonavit_deduction_type text,
  infonavit_deduction_value numeric(12,4),
  sdi_reference numeric(12,4),
  tax_identifier text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,

  constraint employee_hr_salary_non_negative check (weekly_salary >= 0),
  constraint employee_hr_shift_hours_positive check (shift_hours_per_day > 0),
  constraint employee_hr_termination_after_hire check (
    termination_date is null or termination_date >= hire_date
  ),
  constraint employee_hr_rest_day_valid check (
    fixed_rest_day is null or (fixed_rest_day >= 1 and fixed_rest_day <= 7)
  ),
  constraint employee_hr_infonavit_value_non_negative check (
    infonavit_deduction_value is null or infonavit_deduction_value >= 0
  )
);

-- 3. Trigger for updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger employee_hr_set_updated_at
before update on public.employee_hr
for each row execute function public.set_updated_at();

-- 4. Validate that linked profile is an employee (not supervisor/admin)
create or replace function public.validate_employee_hr_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.profile_id is not null then
    if not exists (
      select 1
      from public.profiles
      where id = new.profile_id
        and role = 'employee'
        and active = true
    ) then
      raise exception 'employee_hr_profile_invalid' using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

create trigger employee_hr_validate_profile
before insert or update on public.employee_hr
for each row execute function public.validate_employee_hr_profile();

-- 5. Indexes
create index employee_hr_profile_idx on public.employee_hr (profile_id);
create index employee_hr_status_idx on public.employee_hr (employment_status);
create index employee_hr_code_idx on public.employee_hr (employee_code);

-- 6. RLS
alter table public.employee_hr enable row level security;

-- Admin and RH can read all employee_hr records
create policy employee_hr_select_admin_rh
on public.employee_hr
for select
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]));

-- Admin and RH can insert
create policy employee_hr_insert_admin_rh
on public.employee_hr
for insert
to authenticated
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

-- Admin and RH can update
create policy employee_hr_update_admin_rh
on public.employee_hr
for update
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]))
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

-- Admin only delete (or use status changes instead)
create policy employee_hr_delete_admin
on public.employee_hr
for delete
to authenticated
using (public.has_role(array['admin']::public.app_role[]));

-- Grants
revoke all on table public.employee_hr from anon, authenticated;
grant select, insert, update, delete on table public.employee_hr to authenticated;

-- Column-level: restrict tax_identifier from non-admin
revoke select (tax_identifier) on public.employee_hr from authenticated;
grant select (tax_identifier) on public.employee_hr to authenticated;