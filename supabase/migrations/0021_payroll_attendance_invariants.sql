-- Payroll/attendance invariant hardening.
--
-- This migration is forward-only and does not modify files 0001-0020.
-- It makes payroll periods globally non-overlapping, freezes source identities
-- and approved calculation artifacts, and couples source changes to the
-- optimistic source_input_version used by close_payroll_week.

-- ---------------------------------------------------------------------------
-- 1. Revision metadata used by reconciliation and close review
-- ---------------------------------------------------------------------------
alter table public.payroll_week_revisions
  add column if not exists blockers jsonb not null default '[]'::jsonb,
  add column if not exists warnings jsonb not null default '[]'::jsonb,
  add column if not exists reconciliation jsonb,
  add column if not exists input_summary jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.payroll_week_revisions'::regclass
      and conname = 'payroll_week_revisions_blockers_array'
  ) then
    alter table public.payroll_week_revisions
      add constraint payroll_week_revisions_blockers_array
      check (jsonb_typeof(blockers) = 'array');
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.payroll_week_revisions'::regclass
      and conname = 'payroll_week_revisions_warnings_array'
  ) then
    alter table public.payroll_week_revisions
      add constraint payroll_week_revisions_warnings_array
      check (jsonb_typeof(warnings) = 'array');
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.payroll_week_revisions'::regclass
      and conname = 'payroll_week_revisions_reconciliation_object'
  ) then
    alter table public.payroll_week_revisions
      add constraint payroll_week_revisions_reconciliation_object
      check (reconciliation is null or jsonb_typeof(reconciliation) = 'object');
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.payroll_week_revisions'::regclass
      and conname = 'payroll_week_revisions_input_summary_object'
  ) then
    alter table public.payroll_week_revisions
      add constraint payroll_week_revisions_input_summary_object
      check (input_summary is null or jsonb_typeof(input_summary) = 'object');
  end if;
end;
$$;

comment on column public.payroll_week_revisions.blockers is
  'Detailed calculation blockers for this revision (JSON array).';
comment on column public.payroll_week_revisions.warnings is
  'Non-blocking calculation warnings for this revision (JSON array).';
comment on column public.payroll_week_revisions.reconciliation is
  'Optional reconciliation result/details (JSON object).';
comment on column public.payroll_week_revisions.input_summary is
  'Optional roster and source-input summary used to produce this revision (JSON object).';

-- ---------------------------------------------------------------------------
-- 2. Globally non-overlapping payroll periods
-- ---------------------------------------------------------------------------
-- Keep one canonical period check. The previous constraint was equivalent, but
-- expressing the invariant in the requested direction avoids two overlapping
-- period constraints with different semantics.
alter table public.payroll_weeks
  drop constraint if exists payroll_weeks_period_valid;

alter table public.payroll_weeks
  add constraint payroll_weeks_period_valid
  check (period_start <= period_end);

-- payroll_weeks has no scope column, so the exclusion is global: two payroll
-- periods cannot overlap even when their period_type differs. Inclusive ranges
-- allow adjacent periods (for example 2027-01-01..2027-01-07 and
-- 2027-01-08..2027-01-14) but reject a shared boundary date.
do $$
begin
  if exists (
    select 1
    from public.payroll_weeks as first_week
    join public.payroll_weeks as second_week
      on first_week.id <> second_week.id
     and daterange(first_week.period_start, first_week.period_end, '[]')
         && daterange(second_week.period_start, second_week.period_end, '[]')
  ) then
    raise exception 'payroll_weeks_period_overlap_detected'
      using
        errcode = '23P01',
        constraint = 'payroll_weeks_period_range_excl',
        detail = 'Existing payroll periods overlap; resolve them before applying this migration.';
  end if;
end;
$$;

-- daterange has a built-in GiST range operator class; btree_gist is not
-- required for this expression-only exclusion constraint.
alter table public.payroll_weeks
  add constraint payroll_weeks_period_range_excl
  exclude using gist (
    (daterange(period_start, period_end, '[]')) with &&
  );

comment on constraint payroll_weeks_period_range_excl on public.payroll_weeks is
  'Globally prevents overlapping payroll periods; adjacent inclusive periods are allowed.';

-- ---------------------------------------------------------------------------
-- 3. Monotonic source versions and an atomic invalidation RPC
-- ---------------------------------------------------------------------------
comment on column public.payroll_weeks.source_input_version is
  'Monotonic optimistic-concurrency version for payroll source inputs.';
comment on column public.payroll_week_revisions.source_input_version is
  'Payroll source version used to calculate this revision.';
comment on column public.payroll_lines.source_input_version is
  'Payroll source version used to calculate this line.';

create or replace function public.guard_payroll_source_input_version()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Never move a source version backwards. If a caller supplies a stale or
  -- clock-skewed value, convert the write into one atomic increment instead.
  if new.source_input_version < old.source_input_version then
    new.source_input_version := old.source_input_version + 1;
  elsif new.source_input_version = old.source_input_version
    and new.stale_at is not null
    and old.stale_at is null
  then
    -- Marking a week stale is itself a source invalidation even if a legacy
    -- caller forgot to provide a new version.
    new.source_input_version := old.source_input_version + 1;
  end if;

  return new;
end;
$$;

revoke all on function public.guard_payroll_source_input_version() from public, anon, authenticated;

drop trigger if exists payroll_weeks_guard_source_input_version on public.payroll_weeks;
create trigger payroll_weeks_guard_source_input_version
before update on public.payroll_weeks
for each row execute function public.guard_payroll_source_input_version();

create or replace function public.increment_payroll_source_input_version(
  p_payroll_week_id uuid,
  p_reason text default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source_input_version bigint;
  v_status public.payroll_week_status;
begin
  if p_payroll_week_id is null then
    raise exception 'payroll_source_increment_invalid' using errcode = '22023';
  end if;

  if not public.has_role(array['admin', 'rh']::public.app_role[]) then
    raise exception 'payroll_source_increment_forbidden' using errcode = '42501';
  end if;

  update public.payroll_weeks
     set source_input_version = source_input_version + 1,
         stale_at = now(),
         stale_reason = coalesce(
           nullif(trim(p_reason), ''),
           'La fuente de entradas de nómina cambió.'
         ),
         updated_at = now()
   where id = p_payroll_week_id
     and status <> 'closed'
  returning source_input_version into v_source_input_version;

  if found then
    return v_source_input_version;
  end if;

  select status into v_status
  from public.payroll_weeks
  where id = p_payroll_week_id;

  if not found then
    raise exception 'payroll_week_not_found' using errcode = 'P0002';
  end if;

  raise exception 'payroll_week_closed' using errcode = '55000';
end;
$$;

revoke all on function public.increment_payroll_source_input_version(uuid, text) from public, anon;
grant execute on function public.increment_payroll_source_input_version(uuid, text) to authenticated;

comment on function public.increment_payroll_source_input_version(uuid, text) is
  'Atomically increments and invalidates an open payroll week source_input_version.';

-- ---------------------------------------------------------------------------
-- 4. Day-entry identity, manual-source protection, and source invalidation
-- ---------------------------------------------------------------------------
create or replace function public.protect_payroll_manual_day()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.payroll_week_id is distinct from old.payroll_week_id then
    raise exception 'payroll_day_entry_week_immutable' using errcode = '55000';
  end if;

  if new.employee_hr_id is distinct from old.employee_hr_id then
    raise exception 'payroll_day_entry_employee_immutable' using errcode = '55000';
  end if;

  if new.work_date is distinct from old.work_date then
    raise exception 'payroll_day_entry_date_immutable' using errcode = '55000';
  end if;

  -- Once RH resolves a day manually, later attendance synchronization may not
  -- overwrite its source. Other manual-review fields remain editable.
  if old.status_source = 'rh_manual'
    and new.status_source is distinct from old.status_source
  then
    raise exception 'payroll_manual_day_immutable_source' using errcode = '55000';
  end if;

  return new;
end;
$$;

drop trigger if exists payroll_day_entries_protect_manual on public.payroll_day_entries;
create trigger payroll_day_entries_protect_manual
before update on public.payroll_day_entries
for each row execute function public.protect_payroll_manual_day();

create or replace function public.bump_payroll_day_entry_source_version()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payroll_week_id uuid;
  v_status public.payroll_week_status;
begin
  v_payroll_week_id := case
    when tg_op = 'DELETE' then old.payroll_week_id
    else new.payroll_week_id
  end;

  -- A payroll-week delete cascades into its day entries. Do not try to update
  -- the parent row that is already being deleted.
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;

  select status into v_status
  from public.payroll_weeks
  where id = v_payroll_week_id;

  if not found then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if v_status = 'closed' then
    raise exception 'payroll_day_entry_closed_week_immutable' using errcode = '55000';
  end if;

  update public.payroll_weeks
     set source_input_version = source_input_version + 1,
         stale_at = now(),
         stale_reason = 'Las entradas de día de nómina cambiaron después de la última revisión.',
         updated_at = now()
   where id = v_payroll_week_id
     and status <> 'closed';

  if not found then
    select status into v_status
    from public.payroll_weeks
    where id = v_payroll_week_id;

    if v_status = 'closed' then
      raise exception 'payroll_day_entry_closed_week_immutable' using errcode = '55000';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.bump_payroll_day_entry_source_version() from public, anon, authenticated;

drop trigger if exists payroll_day_entries_bump_source_input_version on public.payroll_day_entries;
create trigger payroll_day_entries_bump_source_input_version
after insert or update or delete on public.payroll_day_entries
for each row execute function public.bump_payroll_day_entry_source_version();

-- ---------------------------------------------------------------------------
-- 5. Coherent revision, line, and line-item lifecycle
-- ---------------------------------------------------------------------------
create or replace function public.protect_payroll_week_revision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week public.payroll_weeks%rowtype;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft'
      or new.approved_by is not null
      or new.approved_at is not null
    then
      raise exception 'payroll_revision_must_start_draft' using errcode = '55000';
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception 'payroll_revision_immutable' using errcode = '55000';
    end if;
    return old;
  end if;

  if old.status = 'draft' then
    if new.status = 'draft' then
      return new;
    end if;

    if new.status <> 'approved' then
      raise exception 'payroll_revision_invalid_transition' using errcode = '55000';
    end if;

    if new.approved_by is null or new.approved_at is null then
      raise exception 'payroll_revision_metadata_invalid' using errcode = '55000';
    end if;

    if new.blocker_count <> 0 or jsonb_array_length(new.blockers) > 0 then
      raise exception 'payroll_revision_blockers_present' using errcode = '22023';
    end if;

    if new.id is distinct from old.id
      or new.payroll_week_id is distinct from old.payroll_week_id
      or new.calculation_revision is distinct from old.calculation_revision
      or new.parameter_version_id is distinct from old.parameter_version_id
      or new.parameter_checksum is distinct from old.parameter_checksum
      or new.calculation_engine_version is distinct from old.calculation_engine_version
      or new.input_hash is distinct from old.input_hash
      or new.source_input_version is distinct from old.source_input_version
      or new.gross_total is distinct from old.gross_total
      or new.deductions_total is distinct from old.deductions_total
      or new.net_total is distinct from old.net_total
      or new.employee_count is distinct from old.employee_count
      or new.blocker_count is distinct from old.blocker_count
      or new.blockers is distinct from old.blockers
      or new.warnings is distinct from old.warnings
      or new.reconciliation is distinct from old.reconciliation
      or new.input_summary is distinct from old.input_summary
      or new.calculated_by is distinct from old.calculated_by
      or new.calculated_at is distinct from old.calculated_at
      or new.created_at is distinct from old.created_at
    then
      raise exception 'payroll_revision_metadata_invalid' using errcode = '55000';
    end if;

    -- Check the week snapshot used by the revision. The final week-approval
    -- trigger revalidates the source version while locking the revision.
    select * into v_week
    from public.payroll_weeks
    where id = new.payroll_week_id;

    if not found then
      raise exception 'payroll_week_not_found' using errcode = 'P0002';
    end if;
    if v_week.calculation_revision <> new.calculation_revision
      or v_week.source_input_version <> new.source_input_version
      or v_week.stale_at is not null
    then
      raise exception 'payroll_revision_input_changed' using errcode = '22023';
    end if;

    if new.parameter_version_id is null or not exists (
      select 1
      from public.payroll_parameter_versions
      where id = new.parameter_version_id
        and status in ('approved', 'retired')
        and checksum = new.parameter_checksum
    ) then
      raise exception 'payroll_revision_parameter_invalid' using errcode = '22023';
    end if;

    return new;
  end if;

  if old.status = 'approved' then
    -- An approval that was never attached to the week may be rolled back to
    -- draft. Once the week points at the revision, or a snapshot exists, the
    -- revision is permanently immutable.
    if new.status = 'draft'
      and new.approved_by is null
      and new.approved_at is null
      and new.id is not distinct from old.id
      and new.payroll_week_id is not distinct from old.payroll_week_id
      and new.calculation_revision is not distinct from old.calculation_revision
      and new.parameter_version_id is not distinct from old.parameter_version_id
      and new.parameter_checksum is not distinct from old.parameter_checksum
      and new.calculation_engine_version is not distinct from old.calculation_engine_version
      and new.input_hash is not distinct from old.input_hash
      and new.source_input_version is not distinct from old.source_input_version
      and new.gross_total is not distinct from old.gross_total
      and new.deductions_total is not distinct from old.deductions_total
      and new.net_total is not distinct from old.net_total
      and new.employee_count is not distinct from old.employee_count
      and new.blocker_count is not distinct from old.blocker_count
      and new.blockers is not distinct from old.blockers
      and new.warnings is not distinct from old.warnings
      and new.reconciliation is not distinct from old.reconciliation
      and new.input_summary is not distinct from old.input_summary
      and new.calculated_by is not distinct from old.calculated_by
      and new.calculated_at is not distinct from old.calculated_at
      and new.created_at is not distinct from old.created_at
      and not exists (
        select 1
        from public.payroll_snapshots
        where payroll_week_id = old.payroll_week_id
          and calculation_revision = old.calculation_revision
      )
      and not exists (
        select 1
        from public.payroll_weeks
        where id = old.payroll_week_id
          and (
            approved_revision = old.calculation_revision
            or status in ('ready_for_approval', 'closed')
          )
      )
    then
      return new;
    end if;

    -- The only forward transition is approved -> closed, and it requires the
    -- immutable close snapshot to exist first.
    if new.status = 'closed'
      and new.id is not distinct from old.id
      and new.payroll_week_id is not distinct from old.payroll_week_id
      and new.calculation_revision is not distinct from old.calculation_revision
      and new.parameter_version_id is not distinct from old.parameter_version_id
      and new.parameter_checksum is not distinct from old.parameter_checksum
      and new.calculation_engine_version is not distinct from old.calculation_engine_version
      and new.input_hash is not distinct from old.input_hash
      and new.source_input_version is not distinct from old.source_input_version
      and new.gross_total is not distinct from old.gross_total
      and new.deductions_total is not distinct from old.deductions_total
      and new.net_total is not distinct from old.net_total
      and new.employee_count is not distinct from old.employee_count
      and new.blocker_count is not distinct from old.blocker_count
      and new.blockers is not distinct from old.blockers
      and new.warnings is not distinct from old.warnings
      and new.reconciliation is not distinct from old.reconciliation
      and new.input_summary is not distinct from old.input_summary
      and new.calculated_by is not distinct from old.calculated_by
      and new.calculated_at is not distinct from old.calculated_at
      and new.approved_by is not distinct from old.approved_by
      and new.approved_at is not distinct from old.approved_at
      and new.created_at is not distinct from old.created_at
      and exists (
        select 1
        from public.payroll_snapshots
        where payroll_week_id = old.payroll_week_id
          and calculation_revision = old.calculation_revision
      )
    then
      return new;
    end if;

    raise exception 'payroll_revision_immutable' using errcode = '55000';
  end if;

  -- Closed revisions are terminal and cannot be edited or deleted.
  raise exception 'payroll_revision_immutable' using errcode = '55000';
end;
$$;

revoke all on function public.protect_payroll_week_revision() from public, anon, authenticated;

drop trigger if exists payroll_week_revisions_protect_lifecycle on public.payroll_week_revisions;
create trigger payroll_week_revisions_protect_lifecycle
before insert or update or delete on public.payroll_week_revisions
for each row execute function public.protect_payroll_week_revision();

create or replace function public.protect_payroll_line_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_revision_status text;
  v_week_status public.payroll_week_status;
begin
  if tg_op = 'UPDATE' then
    if new.payroll_week_id is distinct from old.payroll_week_id
      or new.employee_hr_id is distinct from old.employee_hr_id
      or new.calculation_revision is distinct from old.calculation_revision
    then
      raise exception 'payroll_line_identity_immutable' using errcode = '55000';
    end if;
  end if;

  select status into v_week_status
  from public.payroll_weeks
  where id = case
    when tg_op = 'DELETE' then old.payroll_week_id
    else new.payroll_week_id
  end;

  if v_week_status = 'closed' then
    raise exception 'payroll_line_closed_week_immutable' using errcode = '55000';
  end if;

  -- Serialize artifact mutation with revision approval. If a line mutation
  -- starts first, approval waits for it; if approval starts first, the line
  -- mutation observes the approved revision and is rejected.
  select revision.status into v_revision_status
  from public.payroll_week_revisions as revision
  where revision.payroll_week_id = case
          when tg_op = 'DELETE' then old.payroll_week_id
          else new.payroll_week_id
        end
    and revision.calculation_revision = case
          when tg_op = 'DELETE' then old.calculation_revision
          else new.calculation_revision
        end
  for share;

  if v_revision_status in ('approved', 'closed') then
    raise exception 'payroll_line_immutable' using errcode = '55000';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.protect_payroll_line_mutation() from public, anon, authenticated;

drop trigger if exists payroll_lines_protect_lifecycle on public.payroll_lines;
create trigger payroll_lines_protect_lifecycle
before insert or update or delete on public.payroll_lines
for each row execute function public.protect_payroll_line_mutation();

create or replace function public.protect_payroll_line_item_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payroll_week_id uuid;
  v_calculation_revision integer;
  v_revision_status text;
  v_week_status public.payroll_week_status;
begin
  if tg_op = 'UPDATE' and new.payroll_line_id is distinct from old.payroll_line_id then
    raise exception 'payroll_line_item_identity_immutable' using errcode = '55000';
  end if;

  select payroll_line.payroll_week_id, payroll_line.calculation_revision
    into v_payroll_week_id, v_calculation_revision
  from public.payroll_lines as payroll_line
  where payroll_line.id = case
          when tg_op = 'DELETE' then old.payroll_line_id
          else new.payroll_line_id
        end;

  select status into v_week_status
  from public.payroll_weeks
  where id = v_payroll_week_id;

  -- Use the same revision lock as payroll_lines so approval cannot race an
  -- item mutation and leave an approved artifact different from the snapshot.
  select status into v_revision_status
  from public.payroll_week_revisions
  where payroll_week_id = v_payroll_week_id
    and calculation_revision = v_calculation_revision
  for share;

  if v_week_status = 'closed' then
    raise exception 'payroll_line_item_closed_week_immutable' using errcode = '55000';
  end if;

  if v_revision_status in ('approved', 'closed') then
    raise exception 'payroll_line_item_immutable' using errcode = '55000';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.protect_payroll_line_item_mutation() from public, anon, authenticated;

drop trigger if exists payroll_line_items_protect_lifecycle on public.payroll_line_items;
create trigger payroll_line_items_protect_lifecycle
before insert or update or delete on public.payroll_line_items
for each row execute function public.protect_payroll_line_item_mutation();

-- A week may become ready_for_approval only when it points at a matching,
-- approved, non-stale revision.
create or replace function public.validate_payroll_week_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_revision public.payroll_week_revisions%rowtype;
  v_approval_identity_changed boolean;
  v_source_invalidated boolean;
begin
  if new.status <> 'ready_for_approval' then
    return new;
  end if;

  -- A source change deliberately invalidates a ready week without changing
  -- its approval identity: source_input_version advances and stale_at is set.
  -- Treat that update as invalidation, not as a second approval attempt.
  -- Unrelated updates to an already-ready week are also allowed as long as
  -- they neither replace the approval identity nor clear stale state without
  -- advancing the source version.
  if tg_op = 'UPDATE' then
    if old.status = 'ready_for_approval' then
      v_approval_identity_changed :=
        new.period_start is distinct from old.period_start
        or new.period_end is distinct from old.period_end
        or new.period_type is distinct from old.period_type
        or new.parameter_version_id is distinct from old.parameter_version_id
        or new.calculation_engine_version is distinct from old.calculation_engine_version
        or new.calculation_revision is distinct from old.calculation_revision
        or new.approved_revision is distinct from old.approved_revision
        or new.approved_input_hash is distinct from old.approved_input_hash
        or new.approved_parameter_version_id is distinct from old.approved_parameter_version_id
        or new.approved_by is distinct from old.approved_by
        or new.approved_at is distinct from old.approved_at;
      v_source_invalidated :=
        new.source_input_version > old.source_input_version
        and new.stale_at is not null;

      if v_approval_identity_changed then
        raise exception 'payroll_week_approval_identity_immutable' using errcode = '55000';
      end if;

      if not v_approval_identity_changed
        and (
          v_source_invalidated
          or (
            new.source_input_version = old.source_input_version
            and new.stale_at is not distinct from old.stale_at
          )
        )
      then
        return new;
      end if;
    end if;
  end if;

  if new.approved_revision is null
    or new.approved_input_hash is null
    or new.approved_parameter_version_id is null
    or new.approved_at is null
    or new.approved_by is null
  then
    raise exception 'payroll_week_approval_metadata_invalid' using errcode = '55000';
  end if;

  select * into v_revision
  from public.payroll_week_revisions
  where payroll_week_id = new.id
    and calculation_revision = new.approved_revision
  for share;

  if not found then
    raise exception 'payroll_revision_not_found' using errcode = 'P0002';
  end if;
  if v_revision.status <> 'approved' then
    raise exception 'payroll_revision_not_approved' using errcode = '22023';
  end if;
  if v_revision.blocker_count <> 0 or jsonb_array_length(v_revision.blockers) > 0 then
    raise exception 'payroll_revision_blockers_present' using errcode = '22023';
  end if;
  if new.calculation_revision <> v_revision.calculation_revision
    or new.parameter_version_id is distinct from v_revision.parameter_version_id
    or new.calculation_engine_version is distinct from v_revision.calculation_engine_version
    or new.source_input_version <> v_revision.source_input_version
    or new.approved_input_hash is distinct from v_revision.input_hash
    or new.approved_parameter_version_id is distinct from v_revision.parameter_version_id
    or new.stale_at is not null
  then
    raise exception 'payroll_week_approval_input_changed' using errcode = '22023';
  end if;

  return new;
end;
$$;

revoke all on function public.validate_payroll_week_approval() from public, anon, authenticated;

drop trigger if exists payroll_weeks_validate_approval on public.payroll_weeks;
create trigger payroll_weeks_validate_approval
before insert or update on public.payroll_weeks
for each row execute function public.validate_payroll_week_approval();

-- Entering or leaving closed state keeps the period and calculation identity
-- represented by the close artifact. Reopening may change workflow state, but
-- not those values.
create or replace function public.protect_closed_payroll_week_identity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'closed' then
      raise exception 'payroll_week_close_snapshot_required' using errcode = '55000';
    end if;
    return new;
  end if;

  -- Closing is only coherent when the approved revision already has its
  -- immutable snapshot. The close RPC inserts that snapshot before changing
  -- the week status in the same transaction.
  if new.status = 'closed' and old.status <> 'closed' then
    if new.approved_revision is null
      or new.approved_revision <> new.calculation_revision
      or new.approved_input_hash is null
      or new.approved_parameter_version_id is null
      or new.approved_by is null
      or new.approved_at is null
      or new.stale_at is not null
    then
      raise exception 'payroll_week_close_metadata_invalid' using errcode = '55000';
    end if;

    if not exists (
      select 1
      from public.payroll_snapshots
      where payroll_week_id = new.id
        and calculation_revision = new.calculation_revision
    ) then
      raise exception 'payroll_week_close_snapshot_required' using errcode = '55000';
    end if;

    if not exists (
      select 1
      from public.payroll_week_revisions
      where payroll_week_id = new.id
        and calculation_revision = new.calculation_revision
        and status in ('approved', 'closed')
        and input_hash = new.approved_input_hash
        and parameter_version_id = new.approved_parameter_version_id
        and calculation_engine_version = new.calculation_engine_version
        and source_input_version = new.source_input_version
        and blocker_count = 0
        and jsonb_array_length(blockers) = 0
    ) then
      raise exception 'payroll_week_close_revision_invalid' using errcode = '55000';
    end if;
  end if;

  if (old.status = 'closed' or new.status = 'closed')
    and (
      new.period_start is distinct from old.period_start
      or new.period_end is distinct from old.period_end
      or new.period_type is distinct from old.period_type
      or new.parameter_version_id is distinct from old.parameter_version_id
      or new.calculation_engine_version is distinct from old.calculation_engine_version
      or new.calculation_revision is distinct from old.calculation_revision
      or new.approved_revision is distinct from old.approved_revision
      or new.approved_input_hash is distinct from old.approved_input_hash
      or new.approved_parameter_version_id is distinct from old.approved_parameter_version_id
      or (
        not (old.status = 'closed' and new.status <> 'closed')
        and new.source_input_version is distinct from old.source_input_version
      )
    )
  then
    raise exception 'payroll_week_closed_identity_immutable' using errcode = '55000';
  end if;

  return new;
end;
$$;

revoke all on function public.protect_closed_payroll_week_identity() from public, anon, authenticated;

drop trigger if exists payroll_weeks_protect_closed_identity on public.payroll_weeks;
create trigger payroll_weeks_protect_closed_identity
before insert or update on public.payroll_weeks
for each row execute function public.protect_closed_payroll_week_identity();

-- ---------------------------------------------------------------------------
-- 6. Monetary adjustment state machine and closed-week protection
-- ---------------------------------------------------------------------------
-- These checks are NOT VALID so legacy rows are not rewritten or silently
-- discarded. They are enforced for every new INSERT and every UPDATE.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.payroll_adjustments'::regclass
      and conname = 'payroll_adjustments_no_self_approved'
  ) then
    alter table public.payroll_adjustments
      add constraint payroll_adjustments_no_self_approved
      check (approved_by is null or approved_by <> created_by) not valid;
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.payroll_adjustments'::regclass
      and conname = 'payroll_adjustments_no_self_rejected'
  ) then
    alter table public.payroll_adjustments
      add constraint payroll_adjustments_no_self_rejected
      check (rejected_by is null or rejected_by <> created_by) not valid;
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.payroll_adjustments'::regclass
      and conname = 'payroll_adjustments_no_self_voided'
  ) then
    alter table public.payroll_adjustments
      add constraint payroll_adjustments_no_self_voided
      check (voided_by is null or voided_by <> created_by) not valid;
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.payroll_adjustments'::regclass
      and conname = 'payroll_adjustments_review_metadata_consistent'
  ) then
    alter table public.payroll_adjustments
      add constraint payroll_adjustments_review_metadata_consistent
      check (
        (
          status = 'pending'
          and approved_by is null
          and approved_at is null
          and rejected_by is null
          and rejected_at is null
          and rejection_reason is null
          and voided_by is null
          and voided_at is null
          and void_reason is null
        )
        or (
          status = 'approved'
          and approved_by is not null
          and approved_at is not null
          and rejected_by is null
          and rejected_at is null
          and rejection_reason is null
          and voided_by is null
          and voided_at is null
          and void_reason is null
        )
        or (
          status = 'rejected'
          and approved_by is null
          and approved_at is null
          and rejected_by is not null
          and rejected_at is not null
          and coalesce(char_length(btrim(rejection_reason)), 0) > 0
          and voided_by is null
          and voided_at is null
          and void_reason is null
        )
        or (
          status = 'voided'
          and voided_by is not null
          and voided_at is not null
          and coalesce(char_length(btrim(void_reason)), 0) > 0
          and (
            (
              approved_by is not null
              and approved_at is not null
              and rejected_by is null
              and rejected_at is null
            )
            or (
              approved_by is null
              and approved_at is null
              and rejected_by is not null
              and rejected_at is not null
              and coalesce(char_length(btrim(rejection_reason)), 0) > 0
            )
          )
        )
      ) not valid;
  end if;
end;
$$;

create or replace function public.protect_payroll_adjustment_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week_status public.payroll_week_status;
begin
  if tg_op = 'INSERT' then
    select status into v_week_status
    from public.payroll_weeks
    where id = new.payroll_week_id;

    if v_week_status = 'closed' then
      raise exception 'payroll_adjustment_closed_week_immutable' using errcode = '55000';
    end if;
    if new.status <> 'pending'
      or new.approved_by is not null
      or new.approved_at is not null
      or new.rejected_by is not null
      or new.rejected_at is not null
      or new.rejection_reason is not null
      or new.voided_by is not null
      or new.voided_at is not null
      or new.void_reason is not null
    then
      raise exception 'payroll_adjustment_must_start_pending' using errcode = '55000';
    end if;
    return new;
  end if;

  select status into v_week_status
  from public.payroll_weeks
  where id = old.payroll_week_id;

  if v_week_status = 'closed' then
    raise exception 'payroll_adjustment_closed_week_immutable' using errcode = '55000';
  end if;

  if tg_op = 'DELETE' then
    if old.status <> 'pending' then
      raise exception 'payroll_adjustment_immutable' using errcode = '55000';
    end if;
    return old;
  end if;

  -- The request, employee, amount, direction, and creator are immutable after
  -- insertion. Corrections require rejection/voiding and a new adjustment.
  if new.id is distinct from old.id
    or new.payroll_week_id is distinct from old.payroll_week_id
    or new.employee_hr_id is distinct from old.employee_hr_id
    or new.concept_code is distinct from old.concept_code
    or new.description is distinct from old.description
    or new.amount is distinct from old.amount
    or new.direction is distinct from old.direction
    or new.reason is distinct from old.reason
    or new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at
  then
    raise exception 'payroll_adjustment_immutable' using errcode = '55000';
  end if;

  if (new.approved_by is not null and new.approved_by = new.created_by)
    or (new.rejected_by is not null and new.rejected_by = new.created_by)
    or (new.voided_by is not null and new.voided_by = new.created_by)
  then
    raise exception 'payroll_adjustment_self_review_forbidden' using errcode = '42501';
  end if;

  if old.status = 'pending' and new.status = 'approved' then
    if new.approved_by is null
      or new.approved_at is null
      or new.rejected_by is not null
      or new.rejected_at is not null
      or new.rejection_reason is not null
      or new.voided_by is not null
      or new.voided_at is not null
      or new.void_reason is not null
    then
      raise exception 'payroll_adjustment_metadata_invalid' using errcode = '55000';
    end if;
    return new;
  end if;

  if old.status = 'pending' and new.status = 'rejected' then
    if new.rejected_by is null
      or new.rejected_at is null
      or new.rejection_reason is null
      or char_length(btrim(new.rejection_reason)) = 0
      or new.approved_by is not null
      or new.approved_at is not null
      or new.voided_by is not null
      or new.voided_at is not null
      or new.void_reason is not null
    then
      raise exception 'payroll_adjustment_metadata_invalid' using errcode = '55000';
    end if;
    return new;
  end if;

  if old.status = 'approved' and new.status = 'voided' then
    if new.approved_by is distinct from old.approved_by
      or new.approved_at is distinct from old.approved_at
      or new.rejected_by is not null
      or new.rejected_at is not null
      or new.rejection_reason is not null
      or new.voided_by is null
      or new.voided_at is null
      or new.void_reason is null
      or char_length(btrim(new.void_reason)) = 0
    then
      raise exception 'payroll_adjustment_metadata_invalid' using errcode = '55000';
    end if;
    return new;
  end if;

  if old.status = 'rejected' and new.status = 'voided' then
    if new.approved_by is not null
      or new.approved_at is not null
      or new.rejected_by is distinct from old.rejected_by
      or new.rejected_at is distinct from old.rejected_at
      or new.rejection_reason is distinct from old.rejection_reason
      or new.voided_by is null
      or new.voided_at is null
      or new.void_reason is null
      or char_length(btrim(new.void_reason)) = 0
    then
      raise exception 'payroll_adjustment_metadata_invalid' using errcode = '55000';
    end if;
    return new;
  end if;

  if old.status = 'pending' and new.status = 'pending' then
    if new.approved_by is distinct from old.approved_by
      or new.approved_at is distinct from old.approved_at
      or new.rejected_by is distinct from old.rejected_by
      or new.rejected_at is distinct from old.rejected_at
      or new.rejection_reason is distinct from old.rejection_reason
      or new.voided_by is distinct from old.voided_by
      or new.voided_at is distinct from old.voided_at
      or new.void_reason is distinct from old.void_reason
    then
      raise exception 'payroll_adjustment_invalid_transition' using errcode = '55000';
    end if;
    return new;
  end if;

  raise exception 'payroll_adjustment_invalid_transition' using errcode = '55000';
end;
$$;

revoke all on function public.protect_payroll_adjustment_lifecycle() from public, anon, authenticated;

drop trigger if exists payroll_adjustments_protect_lifecycle on public.payroll_adjustments;
create trigger payroll_adjustments_protect_lifecycle
before insert or update or delete on public.payroll_adjustments
for each row execute function public.protect_payroll_adjustment_lifecycle();

create or replace function public.bump_payroll_adjustment_source_version()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payroll_week_id uuid;
  v_status public.payroll_week_status;
begin
  v_payroll_week_id := case
    when tg_op = 'DELETE' then old.payroll_week_id
    else new.payroll_week_id
  end;

  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;

  select status into v_status
  from public.payroll_weeks
  where id = v_payroll_week_id;

  if not found then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if v_status = 'closed' then
    raise exception 'payroll_adjustment_closed_week_immutable' using errcode = '55000';
  end if;

  update public.payroll_weeks
     set source_input_version = source_input_version + 1,
         stale_at = now(),
         stale_reason = 'Los ajustes monetarios de nómina cambiaron después de la última revisión.',
         updated_at = now()
   where id = v_payroll_week_id
     and status <> 'closed';

  if not found then
    select status into v_status
    from public.payroll_weeks
    where id = v_payroll_week_id;

    if v_status = 'closed' then
      raise exception 'payroll_adjustment_closed_week_immutable' using errcode = '55000';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.bump_payroll_adjustment_source_version() from public, anon, authenticated;

drop trigger if exists payroll_adjustments_bump_source_input_version on public.payroll_adjustments;
create trigger payroll_adjustments_bump_source_input_version
after insert or update or delete on public.payroll_adjustments
for each row execute function public.bump_payroll_adjustment_source_version();

-- ---------------------------------------------------------------------------
-- 7. Snapshot integrity, sanitization, and close prerequisites
-- ---------------------------------------------------------------------------
-- Snapshots are created only by close_payroll_week (SECURITY DEFINER). Remove
-- the legacy direct-insert policy/grant so a client cannot fabricate a close
-- artifact or pre-empt the unique week/revision snapshot slot.
drop policy if exists payroll_snapshots_insert_admin on public.payroll_snapshots;
revoke insert on public.payroll_snapshots from authenticated;

create or replace function public.validate_payroll_snapshot_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_revision public.payroll_week_revisions%rowtype;
  v_expected_checksum text;
begin
  select * into v_revision
  from public.payroll_week_revisions
  where payroll_week_id = new.payroll_week_id
    and calculation_revision = new.calculation_revision
  for share;

  if not found then
    raise exception 'payroll_revision_not_found' using errcode = 'P0002';
  end if;
  if v_revision.status not in ('approved', 'closed') then
    raise exception 'payroll_revision_not_approved' using errcode = '22023';
  end if;
  if new.parameter_version_id is null
    or new.parameter_version_id is distinct from v_revision.parameter_version_id
    or new.parameter_checksum is distinct from v_revision.parameter_checksum
    or new.engine_version is distinct from v_revision.calculation_engine_version
  then
    raise exception 'payroll_snapshot_revision_metadata_invalid' using errcode = '55000';
  end if;
  if new.snapshot_schema_version <= 0 then
    raise exception 'payroll_snapshot_schema_invalid' using errcode = '55000';
  end if;

  if new.snapshot_data ? 'employees' then
    if jsonb_typeof(new.snapshot_data -> 'employees') <> 'array' then
      raise exception 'payroll_snapshot_employees_invalid' using errcode = '55000';
    end if;
    if exists (
      select 1
      from jsonb_array_elements(new.snapshot_data -> 'employees') as employee(value)
      where jsonb_typeof(employee.value) = 'object'
        and (employee.value ? 'tax_identifier' or employee.value ? 'nss')
    ) then
      raise exception 'payroll_snapshot_sensitive_data_forbidden' using errcode = '42501';
    end if;
  end if;

  v_expected_checksum := encode(
    extensions.digest(convert_to(new.snapshot_data::text, 'UTF8'), 'sha256'),
    'hex'
  );
  if new.snapshot_checksum <> v_expected_checksum then
    raise exception 'payroll_snapshot_checksum_invalid' using errcode = '55000';
  end if;

  return new;
end;
$$;

revoke all on function public.validate_payroll_snapshot_insert() from public, anon, authenticated;

drop trigger if exists payroll_snapshots_validate_insert on public.payroll_snapshots;
create trigger payroll_snapshots_validate_insert
before insert on public.payroll_snapshots
for each row execute function public.validate_payroll_snapshot_insert();

-- Row-level UPDATE/DELETE protection already exists from 0019. Also protect
-- against TRUNCATE, which does not fire row-level triggers.
drop trigger if exists payroll_snapshots_no_truncate on public.payroll_snapshots;
create trigger payroll_snapshots_no_truncate
before truncate on public.payroll_snapshots
for each statement execute function public.prevent_payroll_snapshot_mutation();

-- Replace (rather than duplicate) the close RPC so close snapshots never embed
-- tax_identifier or nss. The checksum is calculated after sanitization, so the
-- stored checksum and returned checksum remain identical.
create or replace function public.close_payroll_week(
  p_week_id uuid,
  p_expected_revision integer,
  p_expected_input_version bigint,
  p_request_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_week public.payroll_weeks%rowtype;
  v_revision public.payroll_week_revisions%rowtype;
  v_parameter public.payroll_parameter_versions%rowtype;
  v_snapshot_id uuid;
  v_snapshot_data jsonb;
  v_snapshot_checksum text;
  v_payload_hash text;
  v_line_count integer;
  v_blocker_count integer;
  v_pending_adjustments integer;
  v_existing public.payroll_idempotency_requests%rowtype;
begin
  if v_uid is null then
    raise exception 'payroll_close_unauthenticated' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = v_uid and active = true and role = 'admin'
  ) then
    raise exception 'payroll_close_forbidden' using errcode = '42501';
  end if;
  if p_week_id is null or p_expected_revision is null or p_expected_input_version is null
    or p_request_key is null or length(trim(p_request_key)) < 16 then
    raise exception 'payroll_close_invalid_request' using errcode = '22023';
  end if;

  v_payload_hash := encode(
    extensions.digest(
      p_week_id::text || ':' || p_expected_revision::text || ':' || p_expected_input_version::text,
      'sha256'
    ),
    'hex'
  );

  select * into v_existing
  from public.payroll_idempotency_requests
  where request_key = p_request_key
  for update;

  if found then
    if v_existing.operation <> 'close'
      or v_existing.payroll_week_id <> p_week_id
      or v_existing.payload_hash <> v_payload_hash then
      raise exception 'payroll_close_request_conflict' using errcode = '22023';
    end if;
    return jsonb_build_object(
      'result', 'already_committed',
      'snapshot_id', v_existing.result_id,
      'payroll_week_id', p_week_id
    );
  end if;

  select * into v_week
  from public.payroll_weeks
  where id = p_week_id
  for update;

  if not found then
    raise exception 'payroll_week_not_found' using errcode = 'P0002';
  end if;
  if v_week.status <> 'ready_for_approval' then
    raise exception 'payroll_week_not_ready' using errcode = '22023';
  end if;
  if v_week.calculation_revision <> p_expected_revision
    or coalesce(v_week.approved_revision, -1) <> p_expected_revision then
    raise exception 'payroll_week_revision_conflict' using errcode = '22023';
  end if;
  if v_week.source_input_version <> p_expected_input_version then
    raise exception 'payroll_week_input_changed' using errcode = '22023';
  end if;
  if v_week.stale_at is not null then
    raise exception 'payroll_week_stale' using errcode = '22023';
  end if;

  select * into v_revision
  from public.payroll_week_revisions
  where payroll_week_id = p_week_id
    and calculation_revision = p_expected_revision
  for update;

  if not found then
    raise exception 'payroll_revision_not_found' using errcode = 'P0002';
  end if;
  if v_revision.status <> 'approved' then
    raise exception 'payroll_revision_not_approved' using errcode = '22023';
  end if;
  if v_revision.input_hash <> v_week.approved_input_hash
    or v_revision.source_input_version <> v_week.source_input_version
    or v_revision.source_input_version <> p_expected_input_version
  then
    raise exception 'payroll_revision_input_changed' using errcode = '22023';
  end if;

  select count(*) into v_line_count
  from public.payroll_lines
  where payroll_week_id = p_week_id
    and calculation_revision = p_expected_revision;
  if v_line_count = 0 then
    raise exception 'payroll_empty_roster' using errcode = '22023';
  end if;

  select count(*) into v_blocker_count
  from public.payroll_day_entries
  where payroll_week_id = p_week_id
    and day_status in ('incomplete_attendance', 'pending_capture', 'manual_review');
  if v_blocker_count > 0 then
    raise exception 'payroll_unresolved_days' using errcode = '22023';
  end if;

  select count(*) into v_pending_adjustments
  from public.payroll_adjustments
  where payroll_week_id = p_week_id
    and status = 'pending';
  if v_pending_adjustments > 0 then
    raise exception 'payroll_pending_adjustments' using errcode = '22023';
  end if;

  if v_revision.parameter_version_id is null then
    raise exception 'payroll_parameter_missing' using errcode = '22023';
  end if;
  select * into v_parameter
  from public.payroll_parameter_versions
  where id = v_revision.parameter_version_id
    and status in ('approved', 'retired');
  if not found then
    raise exception 'payroll_parameter_invalid' using errcode = '22023';
  end if;

  v_snapshot_data := jsonb_build_object(
    'schema_version', 1,
    'week', jsonb_build_object(
      'id', v_week.id,
      'period_start', v_week.period_start,
      'period_end', v_week.period_end,
      'calculation_revision', v_week.calculation_revision,
      'source_input_version', v_week.source_input_version
    ),
    'parameter', jsonb_build_object(
      'id', v_parameter.id,
      'version', v_parameter.version,
      'schema_version', v_parameter.schema_version,
      'effective_start', v_parameter.effective_start,
      'effective_end', v_parameter.effective_end,
      'currency', v_parameter.currency,
      'rounding_mode', v_parameter.rounding_mode,
      'rounding_scale', v_parameter.rounding_scale,
      'configuration', v_parameter.configuration,
      'checksum', v_parameter.checksum
    ),
    'engine_version', v_revision.calculation_engine_version,
    'revision', jsonb_build_object(
      'calculation_revision', v_revision.calculation_revision,
      'input_hash', v_revision.input_hash,
      'gross_total', v_revision.gross_total,
      'deductions_total', v_revision.deductions_total,
      'net_total', v_revision.net_total,
      'employee_count', v_revision.employee_count
    ),
    'employees', coalesce((
      select jsonb_agg(
        to_jsonb(hr) - 'tax_identifier' - 'nss'
        order by hr.employee_code, hr.id
      )
      from public.employee_hr hr
      join public.payroll_lines pl
        on pl.employee_hr_id = hr.id
       and pl.payroll_week_id = p_week_id
       and pl.calculation_revision = p_expected_revision
    ), '[]'::jsonb),
    'lines', coalesce((
      select jsonb_agg(to_jsonb(pl) order by pl.employee_hr_id, pl.id)
      from public.payroll_lines pl
      where pl.payroll_week_id = p_week_id
        and pl.calculation_revision = p_expected_revision
    ), '[]'::jsonb),
    'line_items', coalesce((
      select jsonb_agg(to_jsonb(pli) order by pli.payroll_line_id, pli.concept_code, pli.id)
      from public.payroll_line_items pli
      join public.payroll_lines pl on pl.id = pli.payroll_line_id
      where pl.payroll_week_id = p_week_id
        and pl.calculation_revision = p_expected_revision
    ), '[]'::jsonb),
    'days', coalesce((
      select jsonb_agg(to_jsonb(pde) order by pde.employee_hr_id, pde.work_date, pde.id)
      from public.payroll_day_entries pde
      where pde.payroll_week_id = p_week_id
    ), '[]'::jsonb)
  );

  v_snapshot_checksum := encode(
    extensions.digest(convert_to(v_snapshot_data::text, 'UTF8'), 'sha256'),
    'hex'
  );

  insert into public.payroll_snapshots (
    payroll_week_id,
    calculation_revision,
    snapshot_data,
    snapshot_checksum,
    engine_version,
    parameter_version_id,
    parameter_checksum,
    snapshot_schema_version,
    closed_by,
    closed_at
  ) values (
    p_week_id,
    p_expected_revision,
    v_snapshot_data,
    v_snapshot_checksum,
    v_revision.calculation_engine_version,
    v_parameter.id,
    v_parameter.checksum,
    1,
    v_uid,
    now()
  ) returning id into v_snapshot_id;

  update public.payroll_weeks
  set status = 'closed',
      closed_at = now(),
      closed_by = v_uid,
      updated_at = now()
  where id = p_week_id;

  update public.payroll_week_revisions
  set status = 'closed'
  where id = v_revision.id;

  insert into public.audit_logs (
    actor_id, action, entity_table, entity_id, after_data
  ) values (
    v_uid,
    'payroll_week.closed',
    'payroll_weeks',
    p_week_id,
    jsonb_build_object(
      'snapshot_id', v_snapshot_id,
      'calculation_revision', p_expected_revision,
      'source_input_version', p_expected_input_version,
      'snapshot_checksum', v_snapshot_checksum
    )
  );

  insert into public.payroll_idempotency_requests (
    request_key, operation, payroll_week_id, payload_hash, result_id, created_by
  ) values (
    p_request_key, 'close', p_week_id, v_payload_hash, v_snapshot_id, v_uid
  );

  return jsonb_build_object(
    'result', 'committed',
    'snapshot_id', v_snapshot_id,
    'payroll_week_id', p_week_id,
    'calculation_revision', p_expected_revision,
    'snapshot_checksum', v_snapshot_checksum
  );
end;
$$;

revoke all on function public.close_payroll_week(uuid, integer, bigint, text) from public, anon;
grant execute on function public.close_payroll_week(uuid, integer, bigint, text) to authenticated;

comment on function public.close_payroll_week(uuid, integer, bigint, text) is
  'Atomically closes a ready payroll week after validating revision, source version, lines, days, adjustments, and parameters.';
