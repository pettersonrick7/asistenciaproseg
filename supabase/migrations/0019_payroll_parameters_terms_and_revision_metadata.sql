-- Unified payroll hardening: parameter versions, effective HR terms and revision metadata.
-- All changes are additive so existing attendance/payroll data remains readable.

-- ---------------------------------------------------------------------------
-- 1. Versioned payroll parameters
-- ---------------------------------------------------------------------------
create table if not exists public.payroll_parameter_versions (
  id uuid primary key default gen_random_uuid(),
  scope text not null default 'global',
  version integer not null,
  schema_version integer not null default 1,
  effective_start date not null,
  effective_end date,
  currency text not null default 'MXN',
  rounding_mode text not null default 'ROUND_HALF_UP',
  rounding_scale integer not null default 2,
  configuration jsonb not null default '{}'::jsonb,
  status text not null default 'draft',
  checksum text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamp with time zone not null default now(),
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamp with time zone,
  retired_at timestamp with time zone,
  retired_by uuid references public.profiles(id) on delete set null,
  created_note text,
  updated_at timestamp with time zone not null default now(),
  constraint payroll_parameter_versions_scope_version_unique unique (scope, version),
  constraint payroll_parameter_versions_status_valid check (status in ('draft', 'approved', 'retired')),
  constraint payroll_parameter_versions_schema_valid check (schema_version > 0),
  constraint payroll_parameter_versions_rounding_scale_valid check (rounding_scale between 0 and 6),
  constraint payroll_parameter_versions_rounding_mode_valid check (rounding_mode in ('ROUND_HALF_UP', 'ROUND_HALF_EVEN', 'ROUND_DOWN', 'UP')),
  constraint payroll_parameter_versions_currency_valid check (char_length(currency) = 3),
  constraint payroll_parameter_versions_range_valid check (effective_end is null or effective_end >= effective_start),
  constraint payroll_parameter_versions_config_object check (jsonb_typeof(configuration) = 'object'),
  constraint payroll_parameter_versions_approved_metadata check (
    (status = 'draft' and approved_at is null and approved_by is null)
    or (status in ('approved', 'retired') and approved_at is not null and approved_by is not null)
  )
);

create index if not exists payroll_parameter_versions_scope_dates_idx
  on public.payroll_parameter_versions (scope, effective_start, effective_end);

create or replace function public.validate_payroll_parameter_version()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.scope is null or btrim(new.scope) = '' then
    raise exception 'payroll_parameter_scope_required' using errcode = '23514';
  end if;

  if new.schema_version <> 1 then
    raise exception 'payroll_parameter_schema_unsupported' using errcode = '23514';
  end if;

  if new.status = 'approved' and new.checksum = '' then
    raise exception 'payroll_parameter_checksum_required' using errcode = '23514';
  end if;

  -- Do not allow two approved versions to apply to the same scope at once.
  if new.status = 'approved' and exists (
    select 1
    from public.payroll_parameter_versions existing
    where existing.scope = new.scope
      and existing.status = 'approved'
      and existing.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid)
      and daterange(existing.effective_start, coalesce(existing.effective_end, 'infinity'::date), '[]')
          && daterange(new.effective_start, coalesce(new.effective_end, 'infinity'::date), '[]')
  ) then
    raise exception 'payroll_parameter_overlap' using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists payroll_parameter_versions_validate on public.payroll_parameter_versions;
create trigger payroll_parameter_versions_validate
before insert or update on public.payroll_parameter_versions
for each row execute function public.validate_payroll_parameter_version();

-- Keep the checksum/configuration immutable once a version has been approved.
create or replace function public.prevent_approved_parameter_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status in ('approved', 'retired') then
    if new.scope <> old.scope
      or new.version <> old.version
      or new.schema_version <> old.schema_version
      or new.effective_start <> old.effective_start
      or new.effective_end is distinct from old.effective_end
      or new.currency <> old.currency
      or new.rounding_mode <> old.rounding_mode
      or new.rounding_scale <> old.rounding_scale
      or new.configuration is distinct from old.configuration
      or new.checksum <> old.checksum
      or new.approved_by <> old.approved_by
      or new.approved_at <> old.approved_at then
      raise exception 'payroll_parameter_approved_immutable' using errcode = '55000';
    end if;

    -- The only allowed transition after approval is retirement.
    if new.status <> 'retired' and old.status = 'approved' then
      raise exception 'payroll_parameter_approved_immutable' using errcode = '55000';
    end if;
    if old.status = 'retired' and new.status <> 'retired' then
      raise exception 'payroll_parameter_retired_immutable' using errcode = '55000';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists payroll_parameter_versions_immutable on public.payroll_parameter_versions;
create trigger payroll_parameter_versions_immutable
before update on public.payroll_parameter_versions
for each row execute function public.prevent_approved_parameter_mutation();

create or replace function public.prevent_payroll_parameter_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status in ('approved', 'retired') then
    raise exception 'payroll_parameter_approved_immutable' using errcode = '55000';
  end if;
  return old;
end;
$$;

drop trigger if exists payroll_parameter_versions_no_delete on public.payroll_parameter_versions;
create trigger payroll_parameter_versions_no_delete
before delete on public.payroll_parameter_versions
for each row execute function public.prevent_payroll_parameter_delete();

-- ---------------------------------------------------------------------------
-- 2. Effective-dated employment terms
-- ---------------------------------------------------------------------------
create table if not exists public.employee_hr_terms (
  id uuid primary key default gen_random_uuid(),
  employee_hr_id uuid not null references public.employee_hr(id) on delete cascade,
  effective_from date not null,
  effective_to date,
  position_id uuid references public.job_positions(id) on delete set null,
  job_title text,
  weekly_salary numeric(12,2) not null,
  salary_basis text not null default 'weekly',
  shift_type text,
  shift_hours_per_day numeric(5,2) not null default 8,
  fixed_rest_day smallint,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint employee_hr_terms_range_valid check (effective_to is null or effective_to >= effective_from),
  constraint employee_hr_terms_salary_non_negative check (weekly_salary >= 0),
  constraint employee_hr_terms_shift_hours_valid check (shift_hours_per_day > 0),
  constraint employee_hr_terms_rest_day_valid check (fixed_rest_day is null or fixed_rest_day between 1 and 7),
  constraint employee_hr_terms_basis_valid check (salary_basis in ('weekly', 'daily', 'hourly'))
);

create index if not exists employee_hr_terms_employee_dates_idx
  on public.employee_hr_terms (employee_hr_id, effective_from, effective_to);

create or replace function public.validate_employee_hr_terms_overlap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.employee_hr_terms existing
    where existing.employee_hr_id = new.employee_hr_id
      and existing.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid)
      and daterange(existing.effective_from, coalesce(existing.effective_to, 'infinity'::date), '[]')
          && daterange(new.effective_from, coalesce(new.effective_to, 'infinity'::date), '[]')
  ) then
    raise exception 'employee_hr_terms_overlap' using errcode = '23514';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists employee_hr_terms_validate on public.employee_hr_terms;
create trigger employee_hr_terms_validate
before insert or update on public.employee_hr_terms
for each row execute function public.validate_employee_hr_terms_overlap();

-- ---------------------------------------------------------------------------
-- 3. Revision metadata and source fingerprints
-- ---------------------------------------------------------------------------
alter table public.payroll_weeks
  add column if not exists approved_revision integer,
  add column if not exists approved_input_hash text,
  add column if not exists approved_parameter_version_id uuid,
  add column if not exists source_input_version bigint not null default 0,
  add column if not exists stale_at timestamp with time zone,
  add column if not exists stale_reason text;

alter table public.payroll_day_entries
  add column if not exists effective_clock_in timestamp with time zone,
  add column if not exists effective_clock_out timestamp with time zone,
  add column if not exists worked_minutes integer,
  add column if not exists input_fingerprint text,
  add column if not exists source_snapshot jsonb;

alter table public.payroll_lines
  add column if not exists input_snapshot jsonb,
  add column if not exists parameter_checksum text,
  add column if not exists validation_status text not null default 'draft',
  add column if not exists source_input_version bigint not null default 0;

alter table public.payroll_snapshots
  add column if not exists parameter_checksum text,
  add column if not exists snapshot_schema_version integer not null default 1;

alter table public.employee_hr
  add column if not exists nss text;

create table if not exists public.payroll_week_revisions (
  id uuid primary key default gen_random_uuid(),
  payroll_week_id uuid not null references public.payroll_weeks(id) on delete cascade,
  calculation_revision integer not null,
  parameter_version_id uuid references public.payroll_parameter_versions(id) on delete restrict,
  parameter_checksum text,
  calculation_engine_version text not null,
  input_hash text not null,
  source_input_version bigint not null default 0,
  status text not null default 'draft',
  gross_total numeric(14,2) not null default 0,
  deductions_total numeric(14,2) not null default 0,
  net_total numeric(14,2) not null default 0,
  employee_count integer not null default 0,
  blocker_count integer not null default 0,
  calculated_by uuid references public.profiles(id) on delete set null,
  calculated_at timestamp with time zone not null default now(),
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  constraint payroll_week_revisions_unique unique (payroll_week_id, calculation_revision),
  constraint payroll_week_revisions_status_valid check (status in ('draft', 'approved', 'closed'))
);

create index if not exists payroll_week_revisions_week_idx
  on public.payroll_week_revisions (payroll_week_id, calculation_revision desc);

create table if not exists public.payroll_idempotency_requests (
  request_key text primary key,
  operation text not null,
  payroll_week_id uuid references public.payroll_weeks(id) on delete cascade,
  payload_hash text not null,
  result_id uuid,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamp with time zone not null default now(),
  constraint payroll_idempotency_operation_valid check (operation in ('close', 'reopen', 'calculate'))
);

-- ---------------------------------------------------------------------------
-- 4. Protect manually resolved days and snapshots at the database boundary
-- ---------------------------------------------------------------------------
create or replace function public.protect_payroll_manual_day()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status_source = 'rh_manual' and new.status_source <> 'rh_manual' then
    raise exception 'payroll_manual_day_immutable_source' using errcode = '55000';
  end if;
  return new;
end;
$$;

drop trigger if exists payroll_day_entries_protect_manual on public.payroll_day_entries;
create trigger payroll_day_entries_protect_manual
before update on public.payroll_day_entries
for each row execute function public.protect_payroll_manual_day();

create or replace function public.prevent_payroll_snapshot_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'payroll_snapshot_immutable' using errcode = '55000';
end;
$$;

drop trigger if exists payroll_snapshots_immutable on public.payroll_snapshots;
create trigger payroll_snapshots_immutable
before update or delete on public.payroll_snapshots
for each row execute function public.prevent_payroll_snapshot_mutation();

-- ---------------------------------------------------------------------------
-- 5. RLS for the new tables
-- ---------------------------------------------------------------------------
alter table public.payroll_parameter_versions enable row level security;
alter table public.employee_hr_terms enable row level security;
alter table public.payroll_week_revisions enable row level security;
alter table public.payroll_idempotency_requests enable row level security;

create policy payroll_parameter_versions_select_admin_rh
on public.payroll_parameter_versions
for select to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_parameter_versions_insert_admin_rh
on public.payroll_parameter_versions
for insert to authenticated
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_parameter_versions_update_admin
on public.payroll_parameter_versions
for update to authenticated
using (public.has_role(array['admin']::public.app_role[]))
with check (public.has_role(array['admin']::public.app_role[]));

create policy payroll_parameter_versions_delete_admin
on public.payroll_parameter_versions
for delete to authenticated
using (public.has_role(array['admin']::public.app_role[]));

create policy employee_hr_terms_select_admin_rh
on public.employee_hr_terms
for select to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy employee_hr_terms_insert_admin_rh
on public.employee_hr_terms
for insert to authenticated
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy employee_hr_terms_update_admin_rh
on public.employee_hr_terms
for update to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]))
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy employee_hr_terms_delete_admin
on public.employee_hr_terms
for delete to authenticated
using (public.has_role(array['admin']::public.app_role[]));

create policy payroll_week_revisions_select_admin_rh
on public.payroll_week_revisions
for select to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_week_revisions_insert_admin_rh
on public.payroll_week_revisions
for insert to authenticated
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_week_revisions_update_admin_rh
on public.payroll_week_revisions
for update to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]))
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_week_revisions_delete_admin
on public.payroll_week_revisions
for delete to authenticated
using (public.has_role(array['admin']::public.app_role[]));

create policy payroll_idempotency_requests_select_admin_rh
on public.payroll_idempotency_requests
for select to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_idempotency_requests_insert_admin_rh
on public.payroll_idempotency_requests
for insert to authenticated
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

revoke all on public.payroll_parameter_versions from anon, authenticated;
grant select, insert, update, delete on public.payroll_parameter_versions to authenticated;
revoke all on public.employee_hr_terms from anon, authenticated;
grant select, insert, update, delete on public.employee_hr_terms to authenticated;
revoke all on public.payroll_week_revisions from anon, authenticated;
grant select, insert, update, delete on public.payroll_week_revisions to authenticated;
revoke all on public.payroll_idempotency_requests from anon, authenticated;
grant select, insert on public.payroll_idempotency_requests to authenticated;

-- The earlier migration granted the sensitive tax identifier to every authenticated
-- role. Correct that column privilege; sensitive reads go through an admin-only RPC.
revoke select (tax_identifier) on public.employee_hr from authenticated;
revoke select (nss) on public.employee_hr from authenticated;

create or replace function public.get_employee_hr_sensitive(p_employee_hr_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not public.has_role(array['admin']::public.app_role[]) then
    raise exception 'payroll_sensitive_access_denied' using errcode = '42501';
  end if;

  select to_jsonb(hr) into v_result
  from public.employee_hr hr
  where hr.id = p_employee_hr_id;

  if v_result is null then
    raise exception 'employee_hr_not_found' using errcode = 'P0002';
  end if;

  return v_result;
end;
$$;

revoke all on function public.get_employee_hr_sensitive(uuid) from public, anon;
grant execute on function public.get_employee_hr_sensitive(uuid) to authenticated;
