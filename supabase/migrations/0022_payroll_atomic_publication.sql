-- Atomic payroll publication and approval.
--
-- This migration is additive. Calculation artifacts are published by one
-- transaction, approval is one transaction, and source changes invalidate
-- open payroll weeks with monotonic optimistic-concurrency versions.

-- ---------------------------------------------------------------------------
-- 1. Idempotency operation vocabulary
-- ---------------------------------------------------------------------------
alter table public.payroll_idempotency_requests
  drop constraint if exists payroll_idempotency_operation_valid;

alter table public.payroll_idempotency_requests
  add constraint payroll_idempotency_operation_valid
  check (operation in ('close', 'reopen', 'calculate', 'approve'));

-- ---------------------------------------------------------------------------
-- 2. Immutable snapshot diagnostics
-- ---------------------------------------------------------------------------
alter table public.payroll_snapshots
  add column if not exists revision_blockers jsonb not null default '[]'::jsonb,
  add column if not exists revision_warnings jsonb not null default '[]'::jsonb,
  add column if not exists reconciliation jsonb,
  add column if not exists input_summary jsonb;

create or replace function public.attach_payroll_snapshot_diagnostics()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_revision public.payroll_week_revisions%rowtype;
begin
  select * into v_revision
  from public.payroll_week_revisions
  where payroll_week_id = new.payroll_week_id
    and calculation_revision = new.calculation_revision;

  if not found then
    raise exception 'payroll_revision_not_found' using errcode = 'P0002';
  end if;

  new.revision_blockers := v_revision.blockers;
  new.revision_warnings := v_revision.warnings;
  new.reconciliation := v_revision.reconciliation;
  new.input_summary := v_revision.input_summary;
  return new;
end;
$$;

revoke all on function public.attach_payroll_snapshot_diagnostics()
  from public, anon, authenticated;

drop trigger if exists payroll_snapshots_attach_revision_diagnostics
  on public.payroll_snapshots;
create trigger payroll_snapshots_attach_revision_diagnostics
  before insert on public.payroll_snapshots
  for each row execute function public.attach_payroll_snapshot_diagnostics();

comment on column public.payroll_snapshots.revision_blockers is
  'Calculation blockers persisted with the immutable close snapshot.';
comment on column public.payroll_snapshots.revision_warnings is
  'Calculation warnings persisted with the immutable close snapshot.';
comment on column public.payroll_snapshots.reconciliation is
  'Structural reconciliation persisted with the immutable close snapshot.';
comment on column public.payroll_snapshots.input_summary is
  'Source-input summary persisted with the immutable close snapshot.';

-- ---------------------------------------------------------------------------
-- 3. Atomic calculation publication
-- ---------------------------------------------------------------------------
create or replace function public.publish_payroll_calculation(
  p_week_id uuid,
  p_expected_revision integer,
  p_expected_input_version bigint,
  p_parameter_version_id uuid,
  p_parameter_checksum text,
  p_engine_version text,
  p_input_hash text,
  p_gross_total numeric,
  p_deductions_total numeric,
  p_net_total numeric,
  p_employee_count integer,
  p_blocker_count integer,
  p_blockers jsonb,
  p_warnings jsonb,
  p_reconciliation jsonb,
  p_input_summary jsonb,
  p_lines jsonb,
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
  v_parameter public.payroll_parameter_versions%rowtype;
  v_existing public.payroll_idempotency_requests%rowtype;
  v_revision_id uuid;
  v_payload_hash text;
  v_line jsonb;
  v_item jsonb;
  v_line_id uuid;
  v_employee_id uuid;
  v_line_earnings numeric := 0;
  v_line_deductions numeric := 0;
  v_item_amount numeric;
  v_direction text;
  v_item_source_id uuid;
  v_seen_employees uuid[] := array[]::uuid[];
  v_total_gross numeric := 0;
  v_total_deductions numeric := 0;
  v_total_net numeric := 0;
  v_line_count integer;
begin
  if v_uid is null then
    raise exception 'payroll_publish_unauthenticated' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = v_uid and active = true and role in ('admin', 'rh')
  ) then
    raise exception 'payroll_publish_forbidden' using errcode = '42501';
  end if;
  if p_week_id is null
    or p_expected_revision is null
    or p_expected_input_version is null
    or p_parameter_version_id is null
    or p_parameter_checksum is null
    or length(trim(p_parameter_checksum)) = 0
    or p_engine_version is null
    or length(trim(p_engine_version)) = 0
    or p_input_hash is null
    or p_input_hash !~ '^[0-9a-f]{64}$'
    or p_gross_total is null
    or p_deductions_total is null
    or p_net_total is null
    or p_employee_count is null
    or p_employee_count <= 0
    or p_blocker_count is null
    or p_blocker_count < 0
    or p_request_key is null
    or length(trim(p_request_key)) < 16 then
    raise exception 'payroll_publish_invalid_request' using errcode = '22023';
  end if;
  if p_gross_total < 0 or p_deductions_total < 0 then
    raise exception 'payroll_publish_negative_total' using errcode = '22023';
  end if;
  if jsonb_typeof(p_blockers) <> 'array'
    or jsonb_typeof(p_warnings) <> 'array'
    or jsonb_typeof(p_reconciliation) <> 'object'
    or jsonb_typeof(p_input_summary) <> 'object'
    or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'payroll_publish_payload_invalid' using errcode = '22023';
  end if;
  if jsonb_array_length(p_blockers) <> p_blocker_count then
    raise exception 'payroll_publish_blocker_count_invalid' using errcode = '22023';
  end if;
  if jsonb_array_length(p_lines) <> p_employee_count then
    raise exception 'payroll_publish_employee_count_invalid' using errcode = '22023';
  end if;

  v_payload_hash := encode(
    extensions.digest(
      convert_to(
        jsonb_build_object(
          'week_id', p_week_id,
          'revision', p_expected_revision,
          'input_version', p_expected_input_version,
          'parameter_id', p_parameter_version_id,
          'parameter_checksum', p_parameter_checksum,
          'engine_version', p_engine_version,
          'input_hash', p_input_hash,
          'gross_total', p_gross_total,
          'deductions_total', p_deductions_total,
          'net_total', p_net_total,
          'employee_count', p_employee_count,
          'blocker_count', p_blocker_count,
          'blockers', p_blockers,
          'warnings', p_warnings,
          'reconciliation', p_reconciliation,
          'input_summary', p_input_summary,
          'lines', p_lines
        )::text,
        'UTF8'
      ),
      'sha256'
    ),
    'hex'
  );

  select * into v_existing
  from public.payroll_idempotency_requests
  where request_key = p_request_key
  for update;

  if found then
    if v_existing.operation <> 'calculate'
      or v_existing.payroll_week_id <> p_week_id
      or v_existing.payload_hash <> v_payload_hash then
      raise exception 'payroll_publish_request_conflict' using errcode = '22023';
    end if;
    return jsonb_build_object(
      'result', 'already_committed',
      'payroll_week_id', p_week_id,
      'revision_id', v_existing.result_id,
      'calculation_revision', p_expected_revision
    );
  end if;

  select * into v_week
  from public.payroll_weeks
  where id = p_week_id
  for update;
  if not found then
    raise exception 'payroll_week_not_found' using errcode = 'P0002';
  end if;
  if v_week.status = 'closed' then
    raise exception 'payroll_week_closed' using errcode = '55000';
  end if;
  if v_week.source_input_version <> p_expected_input_version then
    raise exception 'payroll_week_input_changed' using errcode = '22023';
  end if;
  if p_expected_revision <> v_week.calculation_revision + 1 then
    raise exception 'payroll_week_revision_conflict' using errcode = '22023';
  end if;

  select * into v_parameter
  from public.payroll_parameter_versions
  where id = p_parameter_version_id
    and status in ('approved', 'retired')
  for share;
  if not found then
    raise exception 'payroll_parameter_invalid' using errcode = '22023';
  end if;
  if v_parameter.checksum is distinct from p_parameter_checksum then
    raise exception 'payroll_parameter_checksum_mismatch' using errcode = '22023';
  end if;
  if v_parameter.effective_start > v_week.period_start
    or (v_parameter.effective_end is not null and v_parameter.effective_end < v_week.period_end) then
    raise exception 'payroll_parameter_period_mismatch' using errcode = '22023';
  end if;

  -- Replace only an unpublished next-revision draft left by an older
  -- non-transactional writer.
  if exists (
    select 1
    from public.payroll_week_revisions revision
    where revision.payroll_week_id = p_week_id
      and revision.calculation_revision = p_expected_revision
      and (
        revision.status <> 'draft'
        or exists (
          select 1 from public.payroll_snapshots snapshot
          where snapshot.payroll_week_id = p_week_id
            and snapshot.calculation_revision = p_expected_revision
        )
        or exists (
          select 1 from public.payroll_weeks approved_week
          where approved_week.id = p_week_id
            and (
              approved_week.approved_revision = p_expected_revision
              or approved_week.status in ('ready_for_approval', 'closed')
            )
        )
      )
  ) then
    raise exception 'payroll_revision_conflict' using errcode = '22023';
  end if;

  delete from public.payroll_line_items item
  where item.payroll_line_id in (
    select line.id
    from public.payroll_lines line
    where line.payroll_week_id = p_week_id
      and line.calculation_revision = p_expected_revision
  );
  delete from public.payroll_lines
  where payroll_week_id = p_week_id
    and calculation_revision = p_expected_revision;
  delete from public.payroll_week_revisions
  where payroll_week_id = p_week_id
    and calculation_revision = p_expected_revision;

  select count(*) into v_line_count
  from public.employee_hr employee
  where employee.id in (
    select (line->>'employee_hr_id')::uuid
    from jsonb_array_elements(p_lines) line
  );
  if v_line_count <> p_employee_count then
    raise exception 'payroll_publish_employee_invalid' using errcode = '22023';
  end if;

  for v_line in select value from jsonb_array_elements(p_lines) loop
    if jsonb_typeof(v_line) <> 'object'
      or not (v_line ? 'employee_hr_id')
      or not (v_line ? 'currency')
      or not (v_line ? 'weekly_salary_snapshot')
      or not (v_line ? 'earnings_total')
      or not (v_line ? 'deductions_total')
      or not (v_line ? 'gross_total')
      or not (v_line ? 'net_total')
      or not (v_line ? 'calculation_input_hash')
      or not (v_line ? 'calculation_engine_version')
      or not (v_line ? 'parameter_version_id')
      or not (v_line ? 'parameter_checksum')
      or not (v_line ? 'validation_status')
      or not (v_line ? 'source_input_version')
      or not (v_line ? 'input_snapshot')
      or not (v_line ? 'line_items') then
      raise exception 'payroll_publish_line_invalid' using errcode = '22023';
    end if;

    v_employee_id := (v_line->>'employee_hr_id')::uuid;
    if v_employee_id = any(v_seen_employees) then
      raise exception 'payroll_publish_employee_duplicate' using errcode = '22023';
    end if;
    v_seen_employees := array_append(v_seen_employees, v_employee_id);

    if (v_line->>'currency') <> v_parameter.currency then
      raise exception 'payroll_publish_currency_mismatch' using errcode = '22023';
    end if;
    if (v_line->>'parameter_version_id')::uuid <> p_parameter_version_id
      or (v_line->>'parameter_checksum') <> p_parameter_checksum then
      raise exception 'payroll_publish_line_parameter_mismatch' using errcode = '22023';
    end if;
    if (v_line->>'calculation_engine_version') <> p_engine_version then
      raise exception 'payroll_publish_line_engine_mismatch' using errcode = '22023';
    end if;
    if (v_line->>'source_input_version')::bigint <> p_expected_input_version then
      raise exception 'payroll_publish_line_input_version_mismatch' using errcode = '22023';
    end if;
    if (v_line->>'validation_status') not in ('valid', 'blocked') then
      raise exception 'payroll_publish_line_validation_invalid' using errcode = '22023';
    end if;
    if jsonb_typeof(v_line->'input_snapshot') <> 'object' then
      raise exception 'payroll_publish_input_snapshot_invalid' using errcode = '22023';
    end if;
    if (v_line->'input_snapshot') ? 'tax_identifier'
      or (v_line->'input_snapshot') ? 'nss'
      or (v_line->'input_snapshot'->'input'->'employee') ? 'tax_identifier'
      or (v_line->'input_snapshot'->'input'->'employee') ? 'nss' then
      raise exception 'payroll_publish_sensitive_data_forbidden' using errcode = '42501';
    end if;
    if (v_line->>'weekly_salary_snapshot')::numeric < 0
      or (v_line->>'earnings_total')::numeric < 0
      or (v_line->>'deductions_total')::numeric < 0 then
      raise exception 'payroll_publish_line_amount_invalid' using errcode = '22023';
    end if;
    if (v_line->>'gross_total')::numeric <> (v_line->>'earnings_total')::numeric then
      raise exception 'payroll_publish_line_gross_invalid' using errcode = '22023';
    end if;
    if (v_line->>'net_total')::numeric
      <> (v_line->>'gross_total')::numeric - (v_line->>'deductions_total')::numeric then
      raise exception 'payroll_publish_line_net_invalid' using errcode = '22023';
    end if;
    if jsonb_typeof(v_line->'line_items') <> 'array' then
      raise exception 'payroll_publish_line_items_invalid' using errcode = '22023';
    end if;

    insert into public.payroll_lines (
      payroll_week_id,
      employee_hr_id,
      calculation_revision,
      currency,
      weekly_salary_snapshot,
      earnings_total,
      deductions_total,
      gross_total,
      net_total,
      calculation_input_hash,
      calculation_engine_version,
      parameter_version_id,
      input_snapshot,
      parameter_checksum,
      validation_status,
      source_input_version,
      calculated_at
    ) values (
      p_week_id,
      v_employee_id,
      p_expected_revision,
      v_line->>'currency',
      (v_line->>'weekly_salary_snapshot')::numeric,
      (v_line->>'earnings_total')::numeric,
      (v_line->>'deductions_total')::numeric,
      (v_line->>'gross_total')::numeric,
      (v_line->>'net_total')::numeric,
      v_line->>'calculation_input_hash',
      v_line->>'calculation_engine_version',
      p_parameter_version_id,
      v_line->'input_snapshot',
      p_parameter_checksum,
      v_line->>'validation_status',
      p_expected_input_version,
      now()
    ) returning id into v_line_id;

    v_line_earnings := 0;
    v_line_deductions := 0;
    for v_item in select value from jsonb_array_elements(v_line->'line_items') loop
      if jsonb_typeof(v_item) <> 'object'
        or not (v_item ? 'concept_code')
        or not (v_item ? 'description')
        or not (v_item ? 'quantity')
        or not (v_item ? 'rate')
        or not (v_item ? 'amount')
        or not (v_item ? 'source_type')
        or not (v_item ? 'metadata') then
        raise exception 'payroll_publish_line_item_invalid' using errcode = '22023';
      end if;
      if length(trim(v_item->>'concept_code')) = 0
        or length(trim(v_item->>'description')) = 0
        or length(trim(v_item->>'source_type')) = 0 then
        raise exception 'payroll_publish_line_item_text_invalid' using errcode = '22023';
      end if;
      if jsonb_typeof(v_item->'metadata') <> 'object' then
        raise exception 'payroll_publish_line_item_metadata_invalid' using errcode = '22023';
      end if;

      v_direction := v_item->'metadata'->>'direction';
      if v_direction not in ('earning', 'deduction') then
        raise exception 'payroll_publish_line_item_direction_invalid' using errcode = '22023';
      end if;
      v_item_amount := (v_item->>'amount')::numeric;
      perform (v_item->>'quantity')::numeric;
      perform (v_item->>'rate')::numeric;
      if v_direction = 'earning' then
        v_line_earnings := v_line_earnings + v_item_amount;
      else
        if v_item_amount < 0 then
          raise exception 'payroll_publish_deduction_negative' using errcode = '22023';
        end if;
        v_line_deductions := v_line_deductions + v_item_amount;
      end if;

      if v_item->>'source_id' is not null and v_item->>'source_id' <> '' then
        v_item_source_id := (v_item->>'source_id')::uuid;
      else
        v_item_source_id := null;
      end if;

      insert into public.payroll_line_items (
        payroll_line_id,
        concept_code,
        description,
        quantity,
        rate,
        amount,
        source_type,
        source_id,
        metadata
      ) values (
        v_line_id,
        v_item->>'concept_code',
        v_item->>'description',
        (v_item->>'quantity')::numeric,
        (v_item->>'rate')::numeric,
        v_item_amount,
        v_item->>'source_type',
        v_item_source_id,
        v_item->'metadata'
      );
    end loop;

    if v_line_earnings <> (v_line->>'earnings_total')::numeric
      or v_line_deductions <> (v_line->>'deductions_total')::numeric then
      raise exception 'payroll_publish_line_items_total_mismatch' using errcode = '22023';
    end if;

    v_total_gross := v_total_gross + (v_line->>'gross_total')::numeric;
    v_total_deductions := v_total_deductions + (v_line->>'deductions_total')::numeric;
    v_total_net := v_total_net + (v_line->>'net_total')::numeric;
  end loop;

  if v_total_gross <> p_gross_total
    or v_total_deductions <> p_deductions_total
    or v_total_net <> p_net_total then
    raise exception 'payroll_publish_total_mismatch' using errcode = '22023';
  end if;
  if p_net_total <> p_gross_total - p_deductions_total then
    raise exception 'payroll_publish_net_total_invalid' using errcode = '22023';
  end if;
  if coalesce((p_input_summary->>'employeeCount')::integer, -1) <> p_employee_count
    or coalesce((p_input_summary->>'sourceInputVersion')::bigint, -1) <> p_expected_input_version then
    raise exception 'payroll_publish_input_summary_invalid' using errcode = '22023';
  end if;
  if coalesce((p_reconciliation->>'varianceCount')::integer, -1) < 0 then
    raise exception 'payroll_publish_reconciliation_invalid' using errcode = '22023';
  end if;

  insert into public.payroll_week_revisions (
    payroll_week_id,
    calculation_revision,
    parameter_version_id,
    parameter_checksum,
    calculation_engine_version,
    input_hash,
    source_input_version,
    status,
    gross_total,
    deductions_total,
    net_total,
    employee_count,
    blocker_count,
    blockers,
    warnings,
    reconciliation,
    input_summary,
    calculated_by,
    calculated_at
  ) values (
    p_week_id,
    p_expected_revision,
    p_parameter_version_id,
    p_parameter_checksum,
    p_engine_version,
    p_input_hash,
    p_expected_input_version,
    'draft',
    p_gross_total,
    p_deductions_total,
    p_net_total,
    p_employee_count,
    p_blocker_count,
    p_blockers,
    p_warnings,
    p_reconciliation,
    p_input_summary,
    v_uid,
    now()
  ) returning id into v_revision_id;

  update public.payroll_weeks
  set status = case when p_blocker_count > 0 then 'calculating' else 'reconciling' end,
      parameter_version_id = p_parameter_version_id,
      calculation_engine_version = p_engine_version,
      calculation_revision = p_expected_revision,
      calculated_at = now(),
      calculated_by = v_uid,
      source_input_version = p_expected_input_version,
      stale_at = null,
      stale_reason = null,
      approved_revision = null,
      approved_input_hash = null,
      approved_parameter_version_id = null,
      approved_at = null,
      approved_by = null,
      updated_at = now()
  where id = p_week_id
    and source_input_version = p_expected_input_version
    and status <> 'closed';

  if not found then
    raise exception 'payroll_week_input_changed' using errcode = '22023';
  end if;

  insert into public.payroll_idempotency_requests (
    request_key, operation, payroll_week_id, payload_hash, result_id, created_by
  ) values (
    p_request_key, 'calculate', p_week_id, v_payload_hash, v_revision_id, v_uid
  );

  insert into public.audit_logs (
    actor_id, action, entity_table, entity_id, after_data
  ) values (
    v_uid,
    'payroll_week.calculated',
    'payroll_weeks',
    p_week_id,
    jsonb_build_object(
      'calculation_revision', p_expected_revision,
      'revision_id', v_revision_id,
      'input_hash', p_input_hash,
      'source_input_version', p_expected_input_version,
      'blocker_count', p_blocker_count
    )
  );

  return jsonb_build_object(
    'result', 'committed',
    'payroll_week_id', p_week_id,
    'revision_id', v_revision_id,
    'calculation_revision', p_expected_revision,
    'source_input_version', p_expected_input_version,
    'blocker_count', p_blocker_count
  );
end;
$$;

revoke all on function public.publish_payroll_calculation(
  uuid, integer, bigint, uuid, text, text, text, numeric, numeric, numeric,
  integer, integer, jsonb, jsonb, jsonb, jsonb, jsonb, text
) from public, anon;
grant execute on function public.publish_payroll_calculation(
  uuid, integer, bigint, uuid, text, text, text, numeric, numeric, numeric,
  integer, integer, jsonb, jsonb, jsonb, jsonb, jsonb, text
) to authenticated;

comment on function public.publish_payroll_calculation(
  uuid, integer, bigint, uuid, text, text, text, numeric, numeric, numeric,
  integer, integer, jsonb, jsonb, jsonb, jsonb, jsonb, text
) is
  'Validates and publishes one payroll revision, lines, and concepts atomically.';

-- ---------------------------------------------------------------------------
-- 4. Atomic approval
-- ---------------------------------------------------------------------------
create or replace function public.approve_payroll_calculation(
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
  v_existing public.payroll_idempotency_requests%rowtype;
  v_payload_hash text;
  v_line_count integer;
  v_unresolved_days integer;
  v_pending_adjustments integer;
begin
  if v_uid is null then
    raise exception 'payroll_approve_unauthenticated' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = v_uid and active = true and role in ('admin', 'rh')
  ) then
    raise exception 'payroll_approve_forbidden' using errcode = '42501';
  end if;
  if p_week_id is null
    or p_expected_revision is null
    or p_expected_input_version is null
    or p_request_key is null
    or length(trim(p_request_key)) < 16 then
    raise exception 'payroll_approve_invalid_request' using errcode = '22023';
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
    if v_existing.operation <> 'approve'
      or v_existing.payroll_week_id <> p_week_id
      or v_existing.payload_hash <> v_payload_hash then
      raise exception 'payroll_approve_request_conflict' using errcode = '22023';
    end if;
    return jsonb_build_object(
      'result', 'already_committed',
      'payroll_week_id', p_week_id,
      'revision_id', v_existing.result_id
    );
  end if;

  select * into v_week
  from public.payroll_weeks
  where id = p_week_id
  for update;
  if not found then
    raise exception 'payroll_week_not_found' using errcode = 'P0002';
  end if;
  if v_week.status = 'closed' then
    raise exception 'payroll_week_closed' using errcode = '55000';
  end if;
  if v_week.status <> 'reconciling' then
    raise exception 'payroll_week_not_reconciling' using errcode = '22023';
  end if;
  if v_week.calculation_revision <> p_expected_revision
    or v_week.source_input_version <> p_expected_input_version then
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
  if v_revision.status <> 'draft' then
    raise exception 'payroll_revision_not_draft' using errcode = '22023';
  end if;
  if v_revision.blocker_count <> 0
    or jsonb_array_length(v_revision.blockers) <> 0 then
    raise exception 'payroll_revision_blocked' using errcode = '22023';
  end if;
  if coalesce((v_revision.reconciliation->>'varianceCount')::integer, 0) <> 0 then
    raise exception 'payroll_reconciliation_variance' using errcode = '22023';
  end if;
  if v_revision.source_input_version <> p_expected_input_version then
    raise exception 'payroll_revision_input_changed' using errcode = '22023';
  end if;
  if v_revision.parameter_version_id is null
    or v_revision.parameter_checksum is null then
    raise exception 'payroll_parameter_missing' using errcode = '22023';
  end if;

  select count(*) into v_unresolved_days
  from public.payroll_day_entries
  where payroll_week_id = p_week_id
    and day_status in ('incomplete_attendance', 'pending_capture', 'manual_review');
  if v_unresolved_days > 0 then
    raise exception 'payroll_unresolved_days' using errcode = '22023';
  end if;

  select count(*) into v_pending_adjustments
  from public.payroll_adjustments
  where payroll_week_id = p_week_id
    and status = 'pending';
  if v_pending_adjustments > 0 then
    raise exception 'payroll_pending_adjustments' using errcode = '22023';
  end if;

  select count(*) into v_line_count
  from public.payroll_lines
  where payroll_week_id = p_week_id
    and calculation_revision = p_expected_revision;
  if v_line_count = 0 or v_line_count <> v_revision.employee_count then
    raise exception 'payroll_line_count_invalid' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.payroll_lines
    where payroll_week_id = p_week_id
      and calculation_revision = p_expected_revision
      and validation_status <> 'valid'
  ) then
    raise exception 'payroll_line_validation_invalid' using errcode = '22023';
  end if;
  if coalesce((
    select sum(gross_total) from public.payroll_lines
    where payroll_week_id = p_week_id
      and calculation_revision = p_expected_revision
  ), 0) <> v_revision.gross_total
    or coalesce((
      select sum(deductions_total) from public.payroll_lines
      where payroll_week_id = p_week_id
        and calculation_revision = p_expected_revision
    ), 0) <> v_revision.deductions_total
    or coalesce((
      select sum(net_total) from public.payroll_lines
      where payroll_week_id = p_week_id
        and calculation_revision = p_expected_revision
    ), 0) <> v_revision.net_total then
    raise exception 'payroll_line_total_mismatch' using errcode = '22023';
  end if;

  update public.payroll_week_revisions
  set status = 'approved',
      approved_by = v_uid,
      approved_at = now()
  where id = v_revision.id
    and status = 'draft';
  if not found then
    raise exception 'payroll_revision_conflict' using errcode = '22023';
  end if;

  update public.payroll_weeks
  set status = 'ready_for_approval',
      approved_revision = p_expected_revision,
      approved_input_hash = v_revision.input_hash,
      approved_parameter_version_id = v_revision.parameter_version_id,
      approved_at = now(),
      approved_by = v_uid,
      updated_at = now()
  where id = p_week_id
    and source_input_version = p_expected_input_version
    and status = 'reconciling';
  if not found then
    raise exception 'payroll_week_input_changed' using errcode = '22023';
  end if;

  insert into public.payroll_idempotency_requests (
    request_key, operation, payroll_week_id, payload_hash, result_id, created_by
  ) values (
    p_request_key, 'approve', p_week_id, v_payload_hash, v_revision.id, v_uid
  );

  insert into public.audit_logs (
    actor_id, action, entity_table, entity_id, after_data
  ) values (
    v_uid,
    'payroll_week.approved',
    'payroll_weeks',
    p_week_id,
    jsonb_build_object(
      'calculation_revision', p_expected_revision,
      'revision_id', v_revision.id,
      'input_hash', v_revision.input_hash,
      'source_input_version', p_expected_input_version
    )
  );

  return jsonb_build_object(
    'result', 'committed',
    'payroll_week_id', p_week_id,
    'revision_id', v_revision.id,
    'calculation_revision', p_expected_revision
  );
end;
$$;

revoke all on function public.approve_payroll_calculation(uuid, integer, bigint, text)
  from public, anon;
grant execute on function public.approve_payroll_calculation(uuid, integer, bigint, text)
  to authenticated;

comment on function public.approve_payroll_calculation(uuid, integer, bigint, text) is
  'Approves one current payroll revision atomically after unresolved-day and line validation.';

-- Direct artifact writes are no longer a supported calculation path. The
-- transactional RPCs above are the only writers for revisions, lines, concepts,
-- and lifecycle idempotency records.
revoke insert, update, delete on table public.payroll_week_revisions from authenticated;
revoke insert, update, delete on table public.payroll_lines from authenticated;
revoke insert, update, delete on table public.payroll_line_items from authenticated;
revoke insert on table public.payroll_idempotency_requests from authenticated;

-- ---------------------------------------------------------------------------
-- 5. Provisional rule-set close guard
-- ---------------------------------------------------------------------------
create or replace function public.prevent_provisional_payroll_close()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_configuration jsonb;
begin
  if new.status <> 'closed' or old.status = 'closed' then
    return new;
  end if;

  select configuration into v_configuration
  from public.payroll_parameter_versions
  where id = new.parameter_version_id;

  if not found then
    raise exception 'payroll_parameter_missing' using errcode = '22023';
  end if;
  if coalesce((v_configuration->>'provisional')::boolean, false) then
    raise exception 'payroll_parameter_provisional' using errcode = '22023';
  end if;

  return new;
end;
$$;

revoke all on function public.prevent_provisional_payroll_close()
  from public, anon, authenticated;

drop trigger if exists payroll_weeks_prevent_provisional_close
  on public.payroll_weeks;
create trigger payroll_weeks_prevent_provisional_close
  before update of status on public.payroll_weeks
  for each row execute function public.prevent_provisional_payroll_close();

comment on function public.prevent_provisional_payroll_close() is
  'Prevents closing payroll with a parameter set explicitly marked provisional.';

-- ---------------------------------------------------------------------------
-- 6. Atomic account and labor-state synchronization
-- ---------------------------------------------------------------------------
create or replace function public.set_employee_account_active(
  p_profile_id uuid,
  p_active boolean,
  p_expected_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_hr_ids uuid[];
begin
  if v_uid is null then
    raise exception 'employee_account_update_unauthenticated' using errcode = '42501';
  end if;
  if not public.has_role(array['admin', 'rh']::public.app_role[]) then
    raise exception 'employee_account_update_forbidden' using errcode = '42501';
  end if;
  if p_profile_id is null or p_active is null or p_expected_active is null then
    raise exception 'employee_account_update_invalid' using errcode = '22023';
  end if;

  select * into v_profile
  from public.profiles
  where id = p_profile_id
  for update;
  if not found then
    raise exception 'profile_not_found' using errcode = 'P0002';
  end if;
  if v_profile.active <> p_expected_active then
    raise exception 'employee_account_state_conflict' using errcode = '22023';
  end if;

  update public.profiles
  set active = p_active,
      updated_at = now()
  where id = p_profile_id;
  if not found then
    raise exception 'profile_not_found' using errcode = 'P0002';
  end if;

  v_hr_ids := array[]::uuid[];
  if v_profile.role = 'employee' then
    with updated_hr as (
      update public.employee_hr
      set employment_status = case
            when p_active and employment_status = 'inactive' then 'active'::public.employment_status
            when not p_active and employment_status = 'active' then 'inactive'::public.employment_status
            else employment_status
          end,
          updated_at = now()
      where profile_id = p_profile_id
        and (
          (p_active and employment_status = 'inactive')
          or (not p_active and employment_status = 'active')
        )
      returning id
    )
    select coalesce(array_agg(id), array[]::uuid[])
      into v_hr_ids
    from updated_hr;

    insert into public.audit_logs (
      actor_id, action, entity_table, entity_id, before_data, after_data
    )
    select
      v_uid,
      case when p_active then 'employee_hr.activated' else 'employee_hr.deactivated' end,
      'employee_hr',
      employee_hr.id,
      null,
      jsonb_build_object(
        'employment_status',
        case when p_active then 'active' else 'inactive' end
      )
    from public.employee_hr employee_hr
    where employee_hr.id = any(v_hr_ids);
  end if;

  insert into public.audit_logs (
    actor_id, action, entity_table, entity_id, before_data, after_data
  ) values (
    v_uid,
    case when p_active then 'employee.activated' else 'employee.deactivated' end,
    'profiles',
    p_profile_id,
    jsonb_build_object('active', v_profile.active, 'role', v_profile.role),
    jsonb_build_object('active', p_active, 'role', v_profile.role)
  );

  return jsonb_build_object(
    'result', 'committed',
    'profile_id', p_profile_id,
    'active', p_active,
    'employee_hr_ids', to_jsonb(v_hr_ids)
  );
end;
$$;

revoke all on function public.set_employee_account_active(uuid, boolean, boolean)
  from public, anon;
grant execute on function public.set_employee_account_active(uuid, boolean, boolean)
  to authenticated;

comment on function public.set_employee_account_active(uuid, boolean, boolean) is
  'Updates account access and linked labor status atomically with optimistic concurrency.';

-- ---------------------------------------------------------------------------
-- 7. Transactional invalidation for labor terms and employment state
-- ---------------------------------------------------------------------------
create or replace function public.invalidate_payroll_weeks_for_employee_term(
  p_employee_hr_id uuid,
  p_effective_from date,
  p_effective_to date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_employee_hr_id is null or p_effective_from is null then
    return;
  end if;

  update public.payroll_weeks week
     set source_input_version = week.source_input_version + 1,
         stale_at = now(),
         stale_reason = 'Cambió una condición laboral aplicable al periodo.',
         updated_at = now()
   where week.status <> 'closed'
     and daterange(week.period_start, week.period_end, '[]')
         && daterange(
           p_effective_from,
           coalesce(p_effective_to, 'infinity'::date),
           '[]'
         )
     and exists (
       select 1
       from public.payroll_day_entries entry
       where entry.payroll_week_id = week.id
         and entry.employee_hr_id = p_employee_hr_id
     );
end;
$$;

revoke all on function public.invalidate_payroll_weeks_for_employee_term(uuid, date, date)
  from public, anon, authenticated;

create or replace function public.bump_payroll_source_for_employee_hr_term()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.invalidate_payroll_weeks_for_employee_term(
      new.employee_hr_id,
      new.effective_from,
      new.effective_to
    );
    return new;
  end if;

  if tg_op = 'DELETE' then
    perform public.invalidate_payroll_weeks_for_employee_term(
      old.employee_hr_id,
      old.effective_from,
      old.effective_to
    );
    return old;
  end if;

  if new.employee_hr_id is distinct from old.employee_hr_id
    or new.effective_from is distinct from old.effective_from
    or new.effective_to is distinct from old.effective_to
    or new.position_id is distinct from old.position_id
    or new.job_title is distinct from old.job_title
    or new.weekly_salary is distinct from old.weekly_salary
    or new.salary_basis is distinct from old.salary_basis
    or new.shift_type is distinct from old.shift_type
    or new.shift_hours_per_day is distinct from old.shift_hours_per_day
    or new.fixed_rest_day is distinct from old.fixed_rest_day then
    perform public.invalidate_payroll_weeks_for_employee_term(
      old.employee_hr_id,
      old.effective_from,
      old.effective_to
    );
    if new.employee_hr_id is distinct from old.employee_hr_id
      or new.effective_from is distinct from old.effective_from
      or new.effective_to is distinct from old.effective_to then
      perform public.invalidate_payroll_weeks_for_employee_term(
        new.employee_hr_id,
        new.effective_from,
        new.effective_to
      );
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.bump_payroll_source_for_employee_hr_term()
  from public, anon, authenticated;

drop trigger if exists employee_hr_terms_bump_source_input_version
  on public.employee_hr_terms;
create trigger employee_hr_terms_bump_source_input_version
  after insert or update or delete on public.employee_hr_terms
  for each row execute function public.bump_payroll_source_for_employee_hr_term();

create or replace function public.bump_payroll_source_for_employee_hr_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    update public.payroll_weeks week
       set source_input_version = week.source_input_version + 1,
           stale_at = now(),
           stale_reason = 'Cambió el estado laboral de un empleado.',
           updated_at = now()
     where week.status <> 'closed'
       and exists (
         select 1
         from public.payroll_day_entries entry
         where entry.payroll_week_id = week.id
           and entry.employee_hr_id = old.id
       );
    return old;
  end if;

  if new.employment_status is distinct from old.employment_status
    or new.hire_date is distinct from old.hire_date
    or new.termination_date is distinct from old.termination_date
    or new.weekly_salary is distinct from old.weekly_salary
    or new.shift_type is distinct from old.shift_type
    or new.shift_hours_per_day is distinct from old.shift_hours_per_day
    or new.fixed_rest_day is distinct from old.fixed_rest_day
    or new.position_id is distinct from old.position_id
    or new.job_title is distinct from old.job_title then
    update public.payroll_weeks week
       set source_input_version = week.source_input_version + 1,
           stale_at = now(),
           stale_reason = 'Cambió el estado o las condiciones laborales de un empleado.',
           updated_at = now()
     where week.status <> 'closed'
       and (
         exists (
           select 1
           from public.payroll_day_entries entry
           where entry.payroll_week_id = week.id
             and entry.employee_hr_id = new.id
         )
         or daterange(week.period_start, week.period_end, '[]')
             && daterange(
               new.hire_date,
               coalesce(new.termination_date, 'infinity'::date),
               '[]'
             )
       );
  end if;

  return new;
end;
$$;

revoke all on function public.bump_payroll_source_for_employee_hr_change()
  from public, anon, authenticated;

drop trigger if exists employee_hr_bump_source_input_version on public.employee_hr;
create trigger employee_hr_bump_source_input_version
  after update or delete on public.employee_hr
  for each row execute function public.bump_payroll_source_for_employee_hr_change();
