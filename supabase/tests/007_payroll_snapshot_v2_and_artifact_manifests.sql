begin;

-- Snapshot schema v2 and immutable artifact-manifest regression coverage.
-- All fixtures are local to this transaction and are rolled back at the end.

insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  created_at,
  updated_at
)
values
  (
    '00000000-0000-0000-0000-000000000000',
    '71000000-0000-4000-8000-000000000001',
    'authenticated',
    'authenticated',
    'snapshot-v2-admin@example.test',
    'test-only',
    now(),
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '71000000-0000-4000-8000-000000000002',
    'authenticated',
    'authenticated',
    'snapshot-v2-rh@example.test',
    'test-only',
    now(),
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '71000000-0000-4000-8000-000000000003',
    'authenticated',
    'authenticated',
    'snapshot-v2-employee@example.test',
    'test-only',
    now(),
    now(),
    now()
  );

insert into public.profiles (id, full_name, role, active, must_change_password)
values
  (
    '71000000-0000-4000-8000-000000000001',
    'Snapshot V2 Admin',
    'admin',
    true,
    false
  ),
  (
    '71000000-0000-4000-8000-000000000002',
    'Snapshot V2 RH',
    'rh',
    true,
    false
  ),
  (
    '71000000-0000-4000-8000-000000000003',
    'Snapshot V2 Employee',
    'employee',
    true,
    false
  );

insert into public.work_sites (id, name, lat, lng, radius_m)
values (
  '73000000-0000-4000-8000-000000000001',
  'Estación Snapshot V2',
  29.0729,
  -110.9559,
  100
);

insert into public.job_positions (id, code, title, created_by)
values (
  '75000000-0000-4000-8000-000000000001',
  'SNAPSHOT-V2-ANALYST',
  'Analista Snapshot V2',
  '71000000-0000-4000-8000-000000000001'
);

insert into public.employee_hr (
  id,
  profile_id,
  employee_code,
  full_name,
  position_id,
  job_title,
  employment_status,
  hire_date,
  weekly_salary,
  shift_hours_per_day,
  tax_identifier,
  nss,
  created_by
)
values (
  '72000000-0000-4000-8000-000000000001',
  '71000000-0000-4000-8000-000000000003',
  'EMP-SNAPSHOT-V2-001',
  'Empleado Snapshot V2',
  '75000000-0000-4000-8000-000000000001',
  'Analista Snapshot V2',
  'active',
  '2030-01-01',
  1000.00,
  8,
  'TAX-MUST-NOT-LEAK',
  'NSS-MUST-NOT-LEAK',
  '71000000-0000-4000-8000-000000000001'
);

insert into public.employee_sites (employee_id, site_id)
values (
  '71000000-0000-4000-8000-000000000003',
  '73000000-0000-4000-8000-000000000001'
);

insert into public.payroll_parameter_versions (
  id,
  scope,
  version,
  effective_start,
  currency,
  configuration,
  status,
  checksum,
  created_by,
  approved_by,
  approved_at
)
values (
  '76000000-0000-4000-8000-000000000001',
  'snapshot-v2-test',
  9101,
  '2030-01-01',
  'MXN',
  '{"provisional": false}'::jsonb,
  'approved',
  '2222222222222222222222222222222222222222222222222222222222222222',
  '71000000-0000-4000-8000-000000000001',
  '71000000-0000-4000-8000-000000000001',
  now()
);

insert into public.payroll_weeks (
  id,
  period_start,
  period_end,
  parameter_version_id
)
values (
  '77000000-0000-4000-8000-000000000001',
  '2030-01-07',
  '2030-01-13',
  '76000000-0000-4000-8000-000000000001'
);

insert into public.payroll_week_revisions (
  id,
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
  calculated_by
)
values (
  '78000000-0000-4000-8000-000000000001',
  '77000000-0000-4000-8000-000000000001',
  1,
  '76000000-0000-4000-8000-000000000001',
  '2222222222222222222222222222222222222222222222222222222222222222',
  '1.1.0',
  '1111111111111111111111111111111111111111111111111111111111111111',
  0,
  'draft',
  1000.00,
  0.00,
  1000.00,
  1,
  0,
  '[]'::jsonb,
  '[]'::jsonb,
  '{"varianceCount": 0}'::jsonb,
  '{"employeeCount": 1, "sourceInputVersion": 0}'::jsonb,
  '71000000-0000-4000-8000-000000000001'
);

insert into public.payroll_lines (
  id,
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
  source_input_version
)
values (
  '79000000-0000-4000-8000-000000000001',
  '77000000-0000-4000-8000-000000000001',
  '72000000-0000-4000-8000-000000000001',
  1,
  'MXN',
  1000.00,
  1000.00,
  0.00,
  1000.00,
  1000.00,
  '1111111111111111111111111111111111111111111111111111111111111111',
  '1.1.0',
  '76000000-0000-4000-8000-000000000001',
  '{"input": {"employee": {"employee_code": "EMP-SNAPSHOT-V2-001"}}}'::jsonb,
  '2222222222222222222222222222222222222222222222222222222222222222',
  'valid',
  0
);

insert into public.payroll_line_items (
  id,
  payroll_line_id,
  concept_code,
  description,
  quantity,
  rate,
  amount,
  source_type,
  metadata
)
values (
  '7a000000-0000-4000-8000-000000000001',
  '79000000-0000-4000-8000-000000000001',
  'WEEKLY_SALARY',
  'Salario semanal',
  1,
  1000.00,
  1000.00,
  'calculation',
  '{"direction": "earning", "documented_reason": "Regla semanal vigente"}'::jsonb
);

update public.payroll_weeks
set status = 'reconciling',
    calculation_revision = 1,
    calculation_engine_version = '1.1.0',
    calculated_by = '71000000-0000-4000-8000-000000000001',
    calculated_at = now()
where id = '77000000-0000-4000-8000-000000000001';

update public.payroll_week_revisions
set status = 'approved',
    approved_by = '71000000-0000-4000-8000-000000000001',
    approved_at = now()
where id = '78000000-0000-4000-8000-000000000001';

update public.payroll_weeks
set status = 'ready_for_approval',
    approved_revision = 1,
    approved_input_hash = '1111111111111111111111111111111111111111111111111111111111111111',
    approved_parameter_version_id = '76000000-0000-4000-8000-000000000001',
    approved_by = '71000000-0000-4000-8000-000000000001',
    approved_at = now()
where id = '77000000-0000-4000-8000-000000000001';

select plan(19);

-- ---------------------------------------------------------------------------
-- Schema-v2 close captures identity and keeps a deterministic checksum
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '71000000-0000-4000-8000-000000000001', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"71000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);

select is(
  (
    select public.close_payroll_week(
      '77000000-0000-4000-8000-000000000001',
      1,
      0,
      'snapshot-v2-close-0001'
    ) ->> 'result'
  ),
  'committed',
  'an approved payroll week closes with the schema-v2 snapshot RPC'
);

reset role;

select is(
  (
    select
      snapshot_schema_version = 2
      and snapshot_data ->> 'schema_version' = '2'
    from public.payroll_snapshots
    where payroll_week_id = '77000000-0000-4000-8000-000000000001'
      and calculation_revision = 1
  ),
  true,
  'the close stores schema version v2 in metadata and payload'
);

select is(
  (
    select
      employee ->> 'site_id' = '73000000-0000-4000-8000-000000000001'
      and employee ->> 'site_name' = 'Estación Snapshot V2'
    from public.payroll_snapshots,
      lateral jsonb_array_elements(snapshot_data -> 'employees') employee
    where payroll_week_id = '77000000-0000-4000-8000-000000000001'
      and calculation_revision = 1
  ),
  true,
  'the schema-v2 snapshot captures the assigned site identity'
);

select is(
  (
    select
      employee -> 'position' ->> 'id' = '75000000-0000-4000-8000-000000000001'
      and employee -> 'position' ->> 'name' = 'Analista Snapshot V2'
    from public.payroll_snapshots,
      lateral jsonb_array_elements(snapshot_data -> 'employees') employee
    where payroll_week_id = '77000000-0000-4000-8000-000000000001'
      and calculation_revision = 1
  ),
  true,
  'the schema-v2 snapshot captures the job-position identity'
);

select is(
  (
    select
      not (employee ? 'tax_identifier')
      and not (employee ? 'nss')
    from public.payroll_snapshots,
      lateral jsonb_array_elements(snapshot_data -> 'employees') employee
    where payroll_week_id = '77000000-0000-4000-8000-000000000001'
      and calculation_revision = 1
  ),
  true,
  'the schema-v2 snapshot excludes fiscal and social-security identifiers'
);

select is(
  (
    select
      snapshot_checksum = encode(
        extensions.digest(convert_to(snapshot_data::text, 'UTF8'), 'sha256'),
        'hex'
      )
    from public.payroll_snapshots
    where payroll_week_id = '77000000-0000-4000-8000-000000000001'
      and calculation_revision = 1
  ),
  true,
  'the schema-v2 snapshot checksum matches its canonical payload'
);

-- ---------------------------------------------------------------------------
-- Artifact manifests are authorized, immutable, and keep separate checksums
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '71000000-0000-4000-8000-000000000003', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"71000000-0000-4000-8000-000000000003","role":"authenticated"}',
  true
);

select throws_ok(
  $$
    select public.record_payroll_artifact_manifest(
      (
        select id
        from public.payroll_snapshots
        where payroll_week_id = '77000000-0000-4000-8000-000000000001'
          and calculation_revision = 1
      ),
      'payroll-xlsx',
      'all',
      'payroll-artifact-v2',
      'registro-nomina-v1',
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      (
        select snapshot_checksum
        from public.payroll_snapshots
        where payroll_week_id = '77000000-0000-4000-8000-000000000001'
          and calculation_revision = 1
      ),
      1
    )
  $$,
  '42501',
  'payroll_artifact_manifest_forbidden',
  'an employee cannot record a payroll artifact manifest'
);

reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '71000000-0000-4000-8000-000000000001', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"71000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);

select throws_ok(
  $$
    select public.record_payroll_artifact_manifest(
      (
        select id
        from public.payroll_snapshots
        where payroll_week_id = '77000000-0000-4000-8000-000000000001'
          and calculation_revision = 1
      ),
      'payroll-xlsx',
      'all',
      'payroll-artifact-v2',
      'registro-nomina-v1',
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      1
    )
  $$,
  '22023',
  'payroll_artifact_snapshot_checksum_mismatch',
  'an artifact manifest cannot claim a different snapshot checksum'
);

select is(
  (
    select public.record_payroll_artifact_manifest(
      (
        select id
        from public.payroll_snapshots
        where payroll_week_id = '77000000-0000-4000-8000-000000000001'
          and calculation_revision = 1
      ),
      'payroll-xlsx',
      'all',
      'payroll-artifact-v2',
      'registro-nomina-v1',
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      (
        select snapshot_checksum
        from public.payroll_snapshots
        where payroll_week_id = '77000000-0000-4000-8000-000000000001'
          and calculation_revision = 1
      ),
      1
    ) ->> 'result'
  ),
  'committed',
  'an authorized Admin records a closed-snapshot artifact manifest'
);

select is(
  (
    select public.record_payroll_artifact_manifest(
      (
        select id
        from public.payroll_snapshots
        where payroll_week_id = '77000000-0000-4000-8000-000000000001'
          and calculation_revision = 1
      ),
      'payroll-xlsx',
      'all',
      'payroll-artifact-v2',
      'registro-nomina-v1',
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      (
        select snapshot_checksum
        from public.payroll_snapshots
        where payroll_week_id = '77000000-0000-4000-8000-000000000001'
          and calculation_revision = 1
      ),
      1
    ) ->> 'result'
  ),
  'committed',
  'replaying the same artifact manifest is idempotent'
);

reset role;

select is(
  (
    select
      manifest.artifact_checksum = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
      and manifest.snapshot_checksum = snapshot.snapshot_checksum
      and manifest.artifact_checksum <> manifest.snapshot_checksum
      and manifest.employee_count = 1
      and manifest.created_by = '71000000-0000-4000-8000-000000000001'
    from public.payroll_artifact_manifests manifest
    join public.payroll_snapshots snapshot on snapshot.id = manifest.snapshot_id
    where manifest.snapshot_id = (
        select id
        from public.payroll_snapshots
        where payroll_week_id = '77000000-0000-4000-8000-000000000001'
          and calculation_revision = 1
      )
      and manifest.artifact_type = 'payroll-xlsx'
  ),
  true,
  'the manifest stores artifact and snapshot checksums as separate values'
);

select is(
  (
    select count(*)
    from public.payroll_artifact_manifests
    where snapshot_id = (
        select id
        from public.payroll_snapshots
        where payroll_week_id = '77000000-0000-4000-8000-000000000001'
          and calculation_revision = 1
      )
      and artifact_type = 'payroll-xlsx'
      and scope_key = 'all'
  ),
  1::bigint,
  'replaying the same artifact manifest is idempotent'
);

select is(
  has_table_privilege(
    'authenticated',
    'public.payroll_artifact_manifests',
    'INSERT'
  ),
  false,
  'an authenticated role cannot insert artifact manifests directly'
);

select throws_ok(
  $$
    update public.payroll_artifact_manifests
    set employee_count = 2
    where snapshot_id = (
        select id
        from public.payroll_snapshots
        where payroll_week_id = '77000000-0000-4000-8000-000000000001'
          and calculation_revision = 1
      )
  $$,
  '55000',
  'payroll_artifact_manifest_immutable',
  'an artifact manifest cannot be updated'
);

select throws_ok(
  $$
    delete from public.payroll_artifact_manifests
    where snapshot_id = (
        select id
        from public.payroll_snapshots
        where payroll_week_id = '77000000-0000-4000-8000-000000000001'
          and calculation_revision = 1
      )
  $$,
  '55000',
  'payroll_artifact_manifest_immutable',
  'an artifact manifest cannot be deleted'
);

select throws_ok(
  $$ truncate public.payroll_artifact_manifests $$,
  '55000',
  'payroll_artifact_manifest_immutable',
  'artifact manifests cannot be truncated'
);

-- ---------------------------------------------------------------------------
-- Reopening a week preserves its historical closed snapshot
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '71000000-0000-4000-8000-000000000001', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"71000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);

select is(
  (
    select public.reopen_payroll_week(
      '77000000-0000-4000-8000-000000000001',
      1,
      'Corrección posterior validada por el responsable contable',
      'snapshot-v2-reopen-0001'
    ) ->> 'result'
  ),
  'committed',
  'an Admin can reopen a week after preserving its closed snapshot'
);

reset role;

select is(
  (
    select count(*)
    from public.payroll_snapshots
    where payroll_week_id = '77000000-0000-4000-8000-000000000001'
      and calculation_revision = 1
  ),
  1::bigint,
  'reopening a payroll week preserves its historical snapshot'
);

select is(
  (
    select
      closed_at is not null
      and closed_by = '71000000-0000-4000-8000-000000000001'
      and snapshot_schema_version = 2
    from public.payroll_snapshots
    where payroll_week_id = '77000000-0000-4000-8000-000000000001'
      and calculation_revision = 1
  ),
  true,
  'the preserved snapshot retains its closed identity after reopening'
);

reset role;
select * from finish();
rollback;
