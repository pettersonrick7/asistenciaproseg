-- Payroll snapshot schema v2 and immutable artifact manifests.
--
-- This migration is additive. Existing v1 snapshots remain untouched. Newly
-- closed weeks capture the employee/site identity available at close time and
-- explicitly record fields that are not available instead of inventing them.
-- Artifact manifests keep the generated-file checksum separate from the
-- immutable payroll snapshot checksum.

-- ---------------------------------------------------------------------------
-- 1. Canonical snapshot payload builder (schema v2)
-- ---------------------------------------------------------------------------
create or replace function public.build_payroll_snapshot_v2(
  p_week_id uuid,
  p_calculation_revision integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week public.payroll_weeks%rowtype;
  v_revision public.payroll_week_revisions%rowtype;
  v_parameter public.payroll_parameter_versions%rowtype;
begin
  if p_week_id is null or p_calculation_revision is null then
    raise exception 'payroll_snapshot_invalid_request' using errcode = '22023';
  end if;

  select * into v_week
  from public.payroll_weeks
  where id = p_week_id;
  if not found then
    raise exception 'payroll_week_not_found' using errcode = 'P0002';
  end if;

  select * into v_revision
  from public.payroll_week_revisions
  where payroll_week_id = p_week_id
    and calculation_revision = p_calculation_revision;
  if not found then
    raise exception 'payroll_revision_not_found' using errcode = 'P0002';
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

  return jsonb_build_object(
    'schema_version', 2,
    'week', jsonb_build_object(
      'id', v_week.id,
      'period_start', v_week.period_start,
      'period_end', v_week.period_end,
      'calculation_revision', v_week.calculation_revision,
      'source_input_version', v_week.source_input_version
    ),
    -- There is no approved employer or payment-date source in the current
    -- domain. Schema v2 records the absence explicitly instead of guessing.
    'employer', jsonb_build_object(
      'display_name', null
    ),
    'payment', jsonb_build_object(
      'date', null,
      'verified', false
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
        (
          to_jsonb(hr) - 'tax_identifier' - 'nss'
        ) || jsonb_build_object(
          'site_id', primary_site.site_id,
          'site_name', primary_site.site_name,
          'position', case
            when job_position.id is null then null
            else jsonb_build_object(
              'id', job_position.id,
              'name', job_position.title
            )
          end
        )
        order by hr.employee_code, hr.id
      )
      from public.employee_hr hr
      join public.payroll_lines pl
        on pl.employee_hr_id = hr.id
       and pl.payroll_week_id = p_week_id
       and pl.calculation_revision = p_calculation_revision
      left join public.job_positions job_position
        on job_position.id = hr.position_id
      left join lateral (
        select assignment.site_id, site.name as site_name
        from public.employee_sites assignment
        join public.work_sites site on site.id = assignment.site_id
        where assignment.employee_id = hr.profile_id
        order by site.name, assignment.site_id
        limit 1
      ) primary_site on true
    ), '[]'::jsonb),
    'site_assignments', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'employee_hr_id', hr.id,
          'profile_id', hr.profile_id,
          'site_id', assignment.site_id,
          'site_name', site.name
        )
        order by hr.employee_code, hr.id, site.name, assignment.site_id
      )
      from public.employee_hr hr
      join public.payroll_lines pl
        on pl.employee_hr_id = hr.id
       and pl.payroll_week_id = p_week_id
       and pl.calculation_revision = p_calculation_revision
      join public.employee_sites assignment
        on assignment.employee_id = hr.profile_id
      join public.work_sites site on site.id = assignment.site_id
    ), '[]'::jsonb),
    'lines', coalesce((
      select jsonb_agg(to_jsonb(pl) order by pl.employee_hr_id, pl.id)
      from public.payroll_lines pl
      where pl.payroll_week_id = p_week_id
        and pl.calculation_revision = p_calculation_revision
    ), '[]'::jsonb),
    'line_items', coalesce((
      select jsonb_agg(to_jsonb(pli) order by pli.payroll_line_id, pli.concept_code, pli.id)
      from public.payroll_line_items pli
      join public.payroll_lines pl on pl.id = pli.payroll_line_id
      where pl.payroll_week_id = p_week_id
        and pl.calculation_revision = p_calculation_revision
    ), '[]'::jsonb),
    'days', coalesce((
      select jsonb_agg(to_jsonb(pde) order by pde.employee_hr_id, pde.work_date, pde.id)
      from public.payroll_day_entries pde
      where pde.payroll_week_id = p_week_id
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.build_payroll_snapshot_v2(uuid, integer)
  from public, anon, authenticated;

comment on function public.build_payroll_snapshot_v2(uuid, integer) is
  'Builds the sanitized schema-v2 payroll payload from persisted close-time rows.';

-- ---------------------------------------------------------------------------
-- 2. Close RPC using snapshot schema v2
-- ---------------------------------------------------------------------------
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

  v_snapshot_data := public.build_payroll_snapshot_v2(
    p_week_id,
    p_expected_revision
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
    2,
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
      'snapshot_checksum', v_snapshot_checksum,
      'snapshot_schema_version', 2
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
    'snapshot_checksum', v_snapshot_checksum,
    'snapshot_schema_version', 2
  );
end;
$$;

revoke all on function public.close_payroll_week(uuid, integer, bigint, text) from public, anon;
grant execute on function public.close_payroll_week(uuid, integer, bigint, text) to authenticated;

comment on function public.close_payroll_week(uuid, integer, bigint, text) is
  'Atomically closes a ready payroll week using the sanitized snapshot schema v2.';

-- ---------------------------------------------------------------------------
-- 3. Immutable artifact manifests
-- ---------------------------------------------------------------------------
create table if not exists public.payroll_artifact_manifests (
  id uuid primary key default gen_random_uuid(),
  snapshot_id uuid not null references public.payroll_snapshots(id) on delete restrict,
  artifact_type text not null,
  scope_key text not null,
  renderer_version text not null,
  template_version text not null,
  artifact_checksum text not null,
  snapshot_checksum text not null,
  employee_count integer not null default 0,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamp with time zone not null default now(),
  constraint payroll_artifact_manifests_type_valid
    check (artifact_type in (
      'payroll-xlsx',
      'payroll-summary-pdf',
      'receipt-pdf',
      'receipt-batch-pdf'
    )),
  constraint payroll_artifact_manifests_scope_valid
    check (length(trim(scope_key)) between 1 and 200),
  constraint payroll_artifact_manifests_checksum_valid
    check (artifact_checksum ~ '^[0-9a-f]{64}$'),
  constraint payroll_artifact_manifests_snapshot_checksum_valid
    check (snapshot_checksum ~ '^[0-9a-f]{64}$'),
  constraint payroll_artifact_manifests_employee_count_valid
    check (employee_count >= 0 and employee_count <= 1000),
  constraint payroll_artifact_manifests_unique
    unique (
      snapshot_id,
      artifact_type,
      scope_key,
      renderer_version,
      template_version,
      artifact_checksum
    )
);

create index if not exists payroll_artifact_manifests_snapshot_idx
  on public.payroll_artifact_manifests(snapshot_id, created_at desc);

alter table public.payroll_artifact_manifests enable row level security;

drop policy if exists payroll_artifact_manifests_select_admin_rh
  on public.payroll_artifact_manifests;
create policy payroll_artifact_manifests_select_admin_rh
  on public.payroll_artifact_manifests
  for select
  to authenticated
  using (public.has_role(array['admin', 'rh']::public.app_role[]));

revoke all on table public.payroll_artifact_manifests from anon, authenticated;
grant select on table public.payroll_artifact_manifests to authenticated;

create or replace function public.prevent_payroll_artifact_manifest_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'payroll_artifact_manifest_immutable' using errcode = '55000';
end;
$$;

revoke all on function public.prevent_payroll_artifact_manifest_mutation()
  from public, anon, authenticated;

drop trigger if exists payroll_artifact_manifests_immutable
  on public.payroll_artifact_manifests;
create trigger payroll_artifact_manifests_immutable
  before update or delete on public.payroll_artifact_manifests
  for each row execute function public.prevent_payroll_artifact_manifest_mutation();

drop trigger if exists payroll_artifact_manifests_no_truncate
  on public.payroll_artifact_manifests;
create trigger payroll_artifact_manifests_no_truncate
  before truncate on public.payroll_artifact_manifests
  for each statement execute function public.prevent_payroll_artifact_manifest_mutation();

create or replace function public.record_payroll_artifact_manifest(
  p_snapshot_id uuid,
  p_artifact_type text,
  p_scope_key text,
  p_renderer_version text,
  p_template_version text,
  p_artifact_checksum text,
  p_snapshot_checksum text,
  p_employee_count integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_snapshot public.payroll_snapshots%rowtype;
  v_manifest_id uuid;
begin
  if v_uid is null then
    raise exception 'payroll_artifact_manifest_unauthenticated' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = v_uid and active = true and role in ('admin', 'rh')
  ) then
    raise exception 'payroll_artifact_manifest_forbidden' using errcode = '42501';
  end if;
  if p_snapshot_id is null
    or p_artifact_type is null
    or p_artifact_type not in (
      'payroll-xlsx',
      'payroll-summary-pdf',
      'receipt-pdf',
      'receipt-batch-pdf'
    )
    or p_scope_key is null
    or length(trim(p_scope_key)) not between 1 and 200
    or p_renderer_version is null
    or length(trim(p_renderer_version)) not between 1 and 100
    or p_template_version is null
    or length(trim(p_template_version)) not between 1 and 100
    or p_artifact_checksum is null
    or p_artifact_checksum !~ '^[0-9a-f]{64}$'
    or p_snapshot_checksum is null
    or p_snapshot_checksum !~ '^[0-9a-f]{64}$'
    or p_employee_count is null
    or p_employee_count < 0
    or p_employee_count > 1000 then
    raise exception 'payroll_artifact_manifest_invalid' using errcode = '22023';
  end if;

  select * into v_snapshot
  from public.payroll_snapshots
  where id = p_snapshot_id;
  if not found then
    raise exception 'payroll_snapshot_not_found' using errcode = 'P0002';
  end if;
  if v_snapshot.snapshot_checksum <> p_snapshot_checksum then
    raise exception 'payroll_artifact_snapshot_checksum_mismatch' using errcode = '22023';
  end if;
  if v_snapshot.closed_at is null or v_snapshot.closed_by is null then
    raise exception 'payroll_artifact_snapshot_not_closed' using errcode = '22023';
  end if;

  insert into public.payroll_artifact_manifests (
    snapshot_id,
    artifact_type,
    scope_key,
    renderer_version,
    template_version,
    artifact_checksum,
    snapshot_checksum,
    employee_count,
    created_by
  ) values (
    p_snapshot_id,
    p_artifact_type,
    trim(p_scope_key),
    trim(p_renderer_version),
    trim(p_template_version),
    p_artifact_checksum,
    p_snapshot_checksum,
    p_employee_count,
    v_uid
  )
  on conflict do nothing
  returning id into v_manifest_id;

  if v_manifest_id is null then
    select id into v_manifest_id
    from public.payroll_artifact_manifests
    where snapshot_id = p_snapshot_id
      and artifact_type = p_artifact_type
      and scope_key = trim(p_scope_key)
      and renderer_version = trim(p_renderer_version)
      and template_version = trim(p_template_version)
      and artifact_checksum = p_artifact_checksum;
  end if;

  insert into public.audit_logs (
    actor_id, action, entity_table, entity_id, after_data
  ) values (
    v_uid,
    'payroll_artifact.generated',
    'payroll_snapshots',
    p_snapshot_id,
    jsonb_build_object(
      'manifest_id', v_manifest_id,
      'artifact_type', p_artifact_type,
      'scope_key', trim(p_scope_key),
      'renderer_version', trim(p_renderer_version),
      'template_version', trim(p_template_version),
      'artifact_checksum', p_artifact_checksum,
      'snapshot_checksum', p_snapshot_checksum,
      'employee_count', p_employee_count
    )
  );

  return jsonb_build_object(
    'result', 'committed',
    'manifest_id', v_manifest_id,
    'artifact_checksum', p_artifact_checksum,
    'snapshot_checksum', p_snapshot_checksum
  );
end;
$$;

revoke all on function public.record_payroll_artifact_manifest(
  uuid, text, text, text, text, text, text, integer
) from public, anon;
grant execute on function public.record_payroll_artifact_manifest(
  uuid, text, text, text, text, text, text, integer
) to authenticated;

comment on function public.record_payroll_artifact_manifest(
  uuid, text, text, text, text, text, text, integer
) is
  'Records an immutable checksum manifest for a successfully rendered closed-payroll artifact.';
