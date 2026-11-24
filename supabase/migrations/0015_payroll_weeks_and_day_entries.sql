-- Phase 5 (Payroll): Payroll weeks and day entries

-- 1. payroll_weeks
create table public.payroll_weeks (
  id uuid primary key default gen_random_uuid(),
  period_start date not null,
  period_end date not null,
  period_type text not null default 'weekly',
  status public.payroll_week_status not null default 'draft',
  parameter_version_id uuid,
  calculation_engine_version text,
  calculation_revision integer not null default 0,
  prepared_at timestamp with time zone,
  prepared_by uuid references public.profiles(id) on delete set null,
  calculated_at timestamp with time zone,
  calculated_by uuid references public.profiles(id) on delete set null,
  approved_at timestamp with time zone,
  approved_by uuid references public.profiles(id) on delete set null,
  closed_at timestamp with time zone,
  closed_by uuid references public.profiles(id) on delete set null,
  reopened_at timestamp with time zone,
  reopened_by uuid references public.profiles(id) on delete set null,
  reopen_reason text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),

  constraint payroll_weeks_period_valid check (period_end >= period_start),
  constraint payroll_weeks_reopen_reason_required check (
    reopened_at is null or reopen_reason is not null
  )
);

create trigger payroll_weeks_set_updated_at
before update on public.payroll_weeks
for each row execute function public.set_updated_at();

create index payroll_weeks_status_idx on public.payroll_weeks (status);
create index payroll_weeks_period_idx on public.payroll_weeks (period_start, period_end);

-- 2. payroll_day_entries
create table public.payroll_day_entries (
  id uuid primary key default gen_random_uuid(),
  payroll_week_id uuid not null references public.payroll_weeks(id) on delete cascade,
  employee_hr_id uuid not null references public.employee_hr(id) on delete restrict,
  work_date date not null,
  day_status public.payroll_day_status not null default 'pending_capture',
  status_source public.payroll_day_source not null default 'attendance_sync',
  source_review_id uuid,
  source_event_ids uuid[] not null default '{}',
  source_synced_at timestamp with time zone,
  scheduled_hours numeric(5,2) not null default 0,
  worked_hours numeric(5,2) not null default 0,
  ot_double_hours numeric(5,2) not null default 0,
  ot_triple_hours numeric(5,2) not null default 0,
  bonus_amount numeric(12,2) not null default 0,
  notes text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),

  constraint payroll_day_entries_hours_non_negative check (
    scheduled_hours >= 0 and worked_hours >= 0 and
    ot_double_hours >= 0 and ot_triple_hours >= 0 and
    bonus_amount >= 0
  ),
  constraint payroll_day_entries_unique_employee_date unique (employee_hr_id, work_date)
);

create trigger payroll_day_entries_set_updated_at
before update on public.payroll_day_entries
for each row execute function public.set_updated_at();

create index payroll_day_entries_week_idx on public.payroll_day_entries (payroll_week_id);
create index payroll_day_entries_employee_idx on public.payroll_day_entries (employee_hr_id);
create index payroll_day_entries_date_idx on public.payroll_day_entries (work_date);
create index payroll_day_entries_status_idx on public.payroll_day_entries (day_status);

-- 3. RLS
alter table public.payroll_weeks enable row level security;
alter table public.payroll_day_entries enable row level security;

-- Admin and RH only
create policy payroll_weeks_select_admin_rh
on public.payroll_weeks
for select
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_weeks_insert_admin_rh
on public.payroll_weeks
for insert
to authenticated
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_weeks_update_admin_rh
on public.payroll_weeks
for update
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]))
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_weeks_delete_admin
on public.payroll_weeks
for delete
to authenticated
using (public.has_role(array['admin']::public.app_role[]));

create policy payroll_day_entries_select_admin_rh
on public.payroll_day_entries
for select
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_day_entries_insert_admin_rh
on public.payroll_day_entries
for insert
to authenticated
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_day_entries_update_admin_rh
on public.payroll_day_entries
for update
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]))
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_day_entries_delete_admin
on public.payroll_day_entries
for delete
to authenticated
using (public.has_role(array['admin']::public.app_role[]));

-- Grants
revoke all on table public.payroll_weeks from anon, authenticated;
grant select, insert, update, delete on table public.payroll_weeks to authenticated;

revoke all on table public.payroll_day_entries from anon, authenticated;
grant select, insert, update, delete on table public.payroll_day_entries to authenticated;