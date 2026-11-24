-- Atomic payroll lifecycle RPCs.
-- The RPCs are the only supported write path for close/reopen. Client code may
-- request an operation, but cannot provide totals, actor, snapshot contents, or
-- the final week status.

-- Resolve exactly one approved parameter version for a complete period.
create or replace function public.resolve_payroll_parameter_version(
  p_period_start date,
  p_period_end date
)
returns table (
  id uuid,
  scope text,
  version integer,
  schema_version integer,
  effective_start date,
  effective_end date,
  currency text,
  rounding_mode text,
  rounding_scale integer,
  configuration jsonb,
  checksum text
)
language plpgsql
security invoker
stable
set search_path = ''
as $$
declare
  v_count integer;
  v_row public.payroll_parameter_versions%rowtype;
begin
  if p_period_start is null or p_period_end is null or p_period_start > p_period_end then
    raise exception 'payroll_parameter_period_invalid' using errcode = '22023';
  end if;

  select count(*) into v_count
  from public.payroll_parameter_versions p
  where p.scope = 'global'
    and p.status = 'approved'
    and p.effective_start <= p_period_start
    and (p.effective_end is null or p.effective_end >= p_period_end);

  if v_count = 0 then
    raise exception 'payroll_parameter_not_found' using errcode = 'P0002';
  end if;
  if v_count > 1 then
    raise exception 'payroll_parameter_ambiguous' using errcode = '22023';
  end if;

  select * into v_row
  from public.payroll_parameter_versions p
  where p.scope = 'global'
    and p.status = 'approved'
    and p.effective_start <= p_period_start
    and (p.effective_end is null or p.effective_end >= p_period_end);

  return query
    select v_row.id, v_row.scope, v_row.version, v_row.schema_version,
      v_row.effective_start, v_row.effective_end, v_row.currency,
      v_row.rounding_mode, v_row.rounding_scale, v_row.configuration,
      v_row.checksum;
end;
$$;

grant execute on function public.resolve_payroll_parameter_version(date, date) to authenticated;
revoke all on function public.resolve_payroll_parameter_version(date, date) from public, anon;

-- Close a ready-for-approval week in one transaction.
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
  v_actor_name text;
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
  if v_revision.input_hash <> v_week.approved_input_hash then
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

  -- Build the complete canonical snapshot from persisted rows. No client totals
  -- or identifiers are accepted by this function.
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
      select jsonb_agg(to_jsonb(hr) order by hr.employee_code, hr.id)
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

-- Reopen is also transactional and preserves the original snapshot.
create or replace function public.reopen_payroll_week(
  p_week_id uuid,
  p_expected_revision integer,
  p_reason text,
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
  v_payload_hash text;
  v_existing public.payroll_idempotency_requests%rowtype;
begin
  if v_uid is null then
    raise exception 'payroll_reopen_unauthenticated' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = v_uid and active = true and role = 'admin'
  ) then
    raise exception 'payroll_reopen_forbidden' using errcode = '42501';
  end if;
  if p_week_id is null or p_expected_revision is null
    or p_reason is null or length(trim(p_reason)) < 10
    or p_request_key is null or length(trim(p_request_key)) < 16 then
    raise exception 'payroll_reopen_invalid_request' using errcode = '22023';
  end if;

  v_payload_hash := encode(
    extensions.digest(
      p_week_id::text || ':' || p_expected_revision::text || ':' || trim(p_reason),
      'sha256'
    ),
    'hex'
  );

  select * into v_existing
  from public.payroll_idempotency_requests
  where request_key = p_request_key
  for update;
  if found then
    if v_existing.operation <> 'reopen'
      or v_existing.payroll_week_id <> p_week_id
      or v_existing.payload_hash <> v_payload_hash then
      raise exception 'payroll_reopen_request_conflict' using errcode = '22023';
    end if;
    return jsonb_build_object('result', 'already_committed', 'payroll_week_id', p_week_id);
  end if;

  select * into v_week
  from public.payroll_weeks
  where id = p_week_id
  for update;
  if not found then
    raise exception 'payroll_week_not_found' using errcode = 'P0002';
  end if;
  if v_week.status <> 'closed' then
    raise exception 'payroll_week_not_closed' using errcode = '22023';
  end if;
  if v_week.calculation_revision <> p_expected_revision then
    raise exception 'payroll_week_revision_conflict' using errcode = '22023';
  end if;

  update public.payroll_weeks
  set status = 'reconciling',
      reopened_at = now(),
      reopened_by = v_uid,
      reopen_reason = trim(p_reason),
      stale_at = now(),
      stale_reason = 'Reapertura administrativa: se requiere una nueva revisión.',
      updated_at = now()
  where id = p_week_id;

  insert into public.audit_logs (
    actor_id, action, entity_table, entity_id, after_data
  ) values (
    v_uid,
    'payroll_week.reopened',
    'payroll_weeks',
    p_week_id,
    jsonb_build_object('reason', trim(p_reason), 'calculation_revision', p_expected_revision)
  );

  insert into public.payroll_idempotency_requests (
    request_key, operation, payroll_week_id, payload_hash, created_by
  ) values (
    p_request_key, 'reopen', p_week_id, v_payload_hash, v_uid
  );

  return jsonb_build_object('result', 'committed', 'payroll_week_id', p_week_id);
end;
$$;

revoke all on function public.reopen_payroll_week(uuid, integer, text, text) from public, anon;
grant execute on function public.reopen_payroll_week(uuid, integer, text, text) to authenticated;
