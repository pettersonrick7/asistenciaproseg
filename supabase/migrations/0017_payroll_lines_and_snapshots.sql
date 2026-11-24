-- Phase 5 (Payroll): Payroll lines, line items, and close support

-- 1. payroll_lines (calculated result per employee per week per revision)
create table public.payroll_lines (
  id uuid primary key default gen_random_uuid(),
  payroll_week_id uuid not null references public.payroll_weeks(id) on delete cascade,
  employee_hr_id uuid not null references public.employee_hr(id) on delete restrict,
  calculation_revision integer not null,
  currency text not null default 'MXN',
  weekly_salary_snapshot numeric(12,2) not null,
  earnings_total numeric(12,2) not null default 0,
  deductions_total numeric(12,2) not null default 0,
  gross_total numeric(12,2) not null default 0,
  net_total numeric(12,2) not null default 0,
  calculation_input_hash text not null,
  calculation_engine_version text not null,
  parameter_version_id uuid,
  calculated_at timestamp with time zone not null default now(),
  created_at timestamp with time zone not null default now(),

  constraint payroll_lines_unique_revision unique (payroll_week_id, employee_hr_id, calculation_revision)
);

create index payroll_lines_week_idx on public.payroll_lines (payroll_week_id);
create index payroll_lines_employee_idx on public.payroll_lines (employee_hr_id);

-- 2. payroll_line_items (concept-level detail)
create table public.payroll_line_items (
  id uuid primary key default gen_random_uuid(),
  payroll_line_id uuid not null references public.payroll_lines(id) on delete cascade,
  concept_code text not null,
  description text not null,
  quantity numeric(12,4) not null default 0,
  rate numeric(12,4) not null default 0,
  amount numeric(12,2) not null default 0,
  source_type text not null,
  source_id uuid,
  metadata jsonb,
  created_at timestamp with time zone not null default now()
);

create index payroll_line_items_line_idx on public.payroll_line_items (payroll_line_id);

-- 3. payroll_snapshots (immutable close snapshot)
create table public.payroll_snapshots (
  id uuid primary key default gen_random_uuid(),
  payroll_week_id uuid not null references public.payroll_weeks(id) on delete restrict,
  calculation_revision integer not null,
  snapshot_data jsonb not null,
  snapshot_checksum text not null,
  engine_version text not null,
  parameter_version_id uuid,
  closed_by uuid not null references public.profiles(id) on delete restrict,
  closed_at timestamp with time zone not null default now(),
  created_at timestamp with time zone not null default now(),

  constraint payroll_snapshots_unique_week_revision unique (payroll_week_id, calculation_revision)
);

create index payroll_snapshots_week_idx on public.payroll_snapshots (payroll_week_id);

-- 4. RLS
alter table public.payroll_lines enable row level security;
alter table public.payroll_line_items enable row level security;
alter table public.payroll_snapshots enable row level security;

create policy payroll_lines_select_admin_rh
on public.payroll_lines
for select
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_lines_insert_admin_rh
on public.payroll_lines
for insert
to authenticated
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_lines_update_admin_rh
on public.payroll_lines
for update
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]))
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_lines_delete_admin
on public.payroll_lines
for delete
to authenticated
using (public.has_role(array['admin']::public.app_role[]));

create policy payroll_line_items_select_admin_rh
on public.payroll_line_items
for select
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_line_items_insert_admin_rh
on public.payroll_line_items
for insert
to authenticated
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_snapshots_select_admin_rh
on public.payroll_snapshots
for select
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_snapshots_insert_admin
on public.payroll_snapshots
for insert
to authenticated
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

-- Grants
revoke all on table public.payroll_lines from anon, authenticated;
grant select, insert, update, delete on table public.payroll_lines to authenticated;

revoke all on table public.payroll_line_items from anon, authenticated;
grant select, insert, update, delete on table public.payroll_line_items to authenticated;

revoke all on table public.payroll_snapshots from anon, authenticated;
grant select, insert on table public.payroll_snapshots to authenticated;