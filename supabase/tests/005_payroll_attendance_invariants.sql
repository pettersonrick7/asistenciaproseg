begin;

-- Setup identities used by the payroll, sensitive-data, and attendance RLS
-- assertions. Everything is rolled back at the end of the test.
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
    '10000000-0000-4000-8000-000000000001',
    'authenticated',
    'authenticated',
    'admin-hardening@example.test',
    'test-only',
    now(),
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '10000000-0000-4000-8000-000000000002',
    'authenticated',
    'authenticated',
    'rh-hardening@example.test',
    'test-only',
    now(),
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '10000000-0000-4000-8000-000000000003',
    'authenticated',
    'authenticated',
    'supervisor-hardening@example.test',
    'test-only',
    now(),
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '10000000-0000-4000-8000-000000000004',
    'authenticated',
    'authenticated',
    'employee-hardening@example.test',
    'test-only',
    now(),
    now(),
    now()
  );

insert into public.profiles (id, full_name, role, active, must_change_password)
values
  (
    '10000000-0000-4000-8000-000000000001',
    'Hardening Admin',
    'admin',
    true,
    false
  ),
  (
    '10000000-0000-4000-8000-000000000002',
    'Hardening RH',
    'rh',
    true,
    false
  ),
  (
    '10000000-0000-4000-8000-000000000003',
    'Hardening Supervisor',
    'supervisor',
    true,
    false
  ),
  (
    '10000000-0000-4000-8000-000000000004',
    'Hardening Employee',
    'employee',
    true,
    false
  );

insert into public.employee_hr (
  id,
  profile_id,
  employee_code,
  full_name,
  employment_status,
  hire_date,
  weekly_salary,
  shift_hours_per_day,
  tax_identifier,
  nss,
  created_by
)
values
  (
    '30000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000004',
    'EMP-HARDEN-001',
    'Hardening Employee',
    'active',
    '2026-01-01',
    1000.00,
    8,
    'TAX-HARDEN-001',
    'NSS-HARDEN-001',
    '10000000-0000-4000-8000-000000000001'
  ),
  (
    '30000000-0000-4000-8000-000000000002',
    null,
    'EMP-HARDEN-002',
    'Second Hardening Employee',
    'active',
    '2026-01-01',
    1000.00,
    8,
    null,
    null,
    '10000000-0000-4000-8000-000000000001'
  );

insert into public.supervisor_assignments (
  supervisor_id,
  employee_id,
  active_from
)
values (
  '10000000-0000-4000-8000-000000000003',
  '10000000-0000-4000-8000-000000000004',
  current_date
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
  '90000000-0000-4000-8000-000000000001',
  'global',
  99,
  '2027-01-01',
  'MXN',
  '{}'::jsonb,
  'approved',
  'PARAM-HARDEN-CHECKSUM',
  '10000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  now()
);

select plan(51);

-- ---------------------------------------------------------------------------
-- Globally non-overlapping payroll periods
-- ---------------------------------------------------------------------------
insert into public.payroll_weeks (id, period_start, period_end)
values (
  '40000000-0000-4000-8000-000000000001',
  '2027-01-04',
  '2027-01-10'
);

select throws_ok(
  $$
    insert into public.payroll_weeks (id, period_start, period_end)
    values (
      '40000000-0000-4000-8000-000000000002',
      '2027-01-09',
      '2027-01-15'
    )
  $$,
  '23P01',
  null,
  'overlapping payroll periods are rejected'
);

insert into public.payroll_weeks (id, period_start, period_end)
values (
  '40000000-0000-4000-8000-000000000003',
  '2027-01-11',
  '2027-01-17'
);
select pass('adjacent inclusive payroll periods are accepted');

select throws_ok(
  $$
    insert into public.payroll_weeks (id, period_start, period_end)
    values (
      '40000000-0000-4000-8000-000000000099',
      '2027-01-20',
      '2027-01-19'
    )
  $$,
  '23514',
  null,
  'a payroll period cannot end before it starts'
);

-- ---------------------------------------------------------------------------
-- Day-entry identity and rh_manual source protection
-- ---------------------------------------------------------------------------
insert into public.payroll_weeks (id, period_start, period_end)
values (
  '40000000-0000-4000-8000-000000000004',
  '2027-02-01',
  '2027-02-07'
);

insert into public.payroll_weeks (id, period_start, period_end)
values (
  '40000000-0000-4000-8000-000000000005',
  '2027-02-08',
  '2027-02-14'
);

insert into public.payroll_day_entries (
  id,
  payroll_week_id,
  employee_hr_id,
  work_date,
  day_status,
  status_source,
  scheduled_hours,
  worked_hours
)
values (
  'a0000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000004',
  '30000000-0000-4000-8000-000000000001',
  '2027-02-01',
  'worked',
  'rh_manual',
  8,
  8
);

select throws_ok(
  $$
    update public.payroll_day_entries
    set work_date = '2027-02-02'
    where id = 'a0000000-0000-4000-8000-000000000001'
  $$,
  '55000',
  'payroll_day_entry_date_immutable',
  'a payroll day cannot change its work date'
);

select throws_ok(
  $$
    update public.payroll_day_entries
    set payroll_week_id = '40000000-0000-4000-8000-000000000005'
    where id = 'a0000000-0000-4000-8000-000000000001'
  $$,
  '55000',
  'payroll_day_entry_week_immutable',
  'a payroll day cannot move to another payroll week'
);

select throws_ok(
  $$
    update public.payroll_day_entries
    set employee_hr_id = '30000000-0000-4000-8000-000000000002'
    where id = 'a0000000-0000-4000-8000-000000000001'
  $$,
  '55000',
  'payroll_day_entry_employee_immutable',
  'a payroll day cannot change its employee'
);

select throws_ok(
  $$
    update public.payroll_day_entries
    set status_source = 'attendance_sync'
    where id = 'a0000000-0000-4000-8000-000000000001'
  $$,
  '55000',
  'payroll_manual_day_immutable_source',
  'attendance synchronization cannot overwrite an rh_manual source'
);

update public.payroll_day_entries
set notes = 'Reviewed manually by RH.'
where id = 'a0000000-0000-4000-8000-000000000001';

select is(
  (select status_source from public.payroll_day_entries where id = 'a0000000-0000-4000-8000-000000000001'),
  'rh_manual'::public.payroll_day_source,
  'an editable rh_manual day preserves its source'
);

-- ---------------------------------------------------------------------------
-- Revision, line, line-item, and snapshot immutability
-- ---------------------------------------------------------------------------
insert into public.payroll_weeks (
  id,
  period_start,
  period_end,
  calculation_revision
)
values (
  '40000000-0000-4000-8000-000000000006',
  '2027-03-01',
  '2027-03-07',
  1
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
  calculated_by
)
values (
  '50000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000006',
  1,
  '90000000-0000-4000-8000-000000000001',
  'PARAM-HARDEN-CHECKSUM',
  '1.1.0',
  'HASH-ARTIFACT-001',
  0,
  'draft',
  1000,
  0,
  1000,
  1,
  0,
  '10000000-0000-4000-8000-000000000001'
);

insert into public.payroll_lines (
  id,
  payroll_week_id,
  employee_hr_id,
  calculation_revision,
  weekly_salary_snapshot,
  earnings_total,
  deductions_total,
  gross_total,
  net_total,
  calculation_input_hash,
  calculation_engine_version,
  parameter_version_id,
  validation_status,
  source_input_version
)
values (
  '60000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000006',
  '30000000-0000-4000-8000-000000000001',
  1,
  1000,
  1000,
  0,
  1000,
  1000,
  'HASH-LINE-001',
  '1.1.0',
  '90000000-0000-4000-8000-000000000001',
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
  source_type
)
values (
  '70000000-0000-4000-8000-000000000001',
  '60000000-0000-4000-8000-000000000001',
  'WEEKLY_SALARY',
  'Weekly salary',
  1,
  1000,
  1000,
  'calculation'
);

update public.payroll_week_revisions
set status = 'approved',
    approved_by = '10000000-0000-4000-8000-000000000001',
    approved_at = now()
where id = '50000000-0000-4000-8000-000000000001';
select pass('a draft revision can be approved');

select throws_ok(
  $$
    update public.payroll_week_revisions
    set gross_total = 2000
    where id = '50000000-0000-4000-8000-000000000001'
  $$,
  '55000',
  'payroll_revision_immutable',
  'an approved revision cannot change its totals'
);

select throws_ok(
  $$
    delete from public.payroll_week_revisions
    where id = '50000000-0000-4000-8000-000000000001'
  $$,
  '55000',
  'payroll_revision_immutable',
  'an approved revision cannot be deleted'
);

select throws_ok(
  $$
    update public.payroll_lines
    set net_total = 2000
    where id = '60000000-0000-4000-8000-000000000001'
  $$,
  '55000',
  'payroll_line_immutable',
  'a line in an approved revision is immutable'
);

select throws_ok(
  $$
    update public.payroll_line_items
    set amount = 2000
    where id = '70000000-0000-4000-8000-000000000001'
  $$,
  '55000',
  'payroll_line_item_immutable',
  'a line item in an approved revision is immutable'
);

select throws_ok(
  $$
    insert into public.payroll_lines (
      id,
      payroll_week_id,
      employee_hr_id,
      calculation_revision,
      weekly_salary_snapshot,
      calculation_input_hash,
      calculation_engine_version,
      validation_status,
      source_input_version
    )
    values (
      '60000000-0000-4000-8000-000000000002',
      '40000000-0000-4000-8000-000000000006',
      '30000000-0000-4000-8000-000000000002',
      1,
      1000,
      'HASH-LATE-LINE',
      '1.1.0',
      'valid',
      0
    )
  $$,
  '55000',
  'payroll_line_immutable',
  'a line cannot be added to an approved revision'
);

insert into public.payroll_snapshots (
  id,
  payroll_week_id,
  calculation_revision,
  snapshot_data,
  snapshot_checksum,
  engine_version,
  parameter_version_id,
  parameter_checksum,
  closed_by
)
values (
  'b0000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000006',
  1,
  '{"artifact": true}'::jsonb,
  encode(
    extensions.digest(
      convert_to('{"artifact": true}'::jsonb::text, 'UTF8'),
      'sha256'
    ),
    'hex'
  ),
  '1.1.0',
  '90000000-0000-4000-8000-000000000001',
  'PARAM-HARDEN-CHECKSUM',
  '10000000-0000-4000-8000-000000000001'
);
select is(
  (select count(*) from public.payroll_snapshots where id = 'b0000000-0000-4000-8000-000000000001'),
  1::bigint,
  'a checksum-valid snapshot can be inserted for an approved revision'
);

select throws_ok(
  $$
    update public.payroll_snapshots
    set snapshot_checksum = 'tampered'
    where id = 'b0000000-0000-4000-8000-000000000001'
  $$,
  '55000',
  'payroll_snapshot_immutable',
  'a snapshot cannot be updated'
);

select throws_ok(
  $$
    delete from public.payroll_snapshots
    where id = 'b0000000-0000-4000-8000-000000000001'
  $$,
  '55000',
  'payroll_snapshot_immutable',
  'a snapshot cannot be deleted'
);

-- ---------------------------------------------------------------------------
-- Monetary adjustment transitions, reviewer separation, and closed weeks
-- ---------------------------------------------------------------------------
insert into public.payroll_weeks (id, period_start, period_end)
values (
  '40000000-0000-4000-8000-000000000008',
  '2027-07-01',
  '2027-07-07'
);

insert into public.payroll_adjustments (
  id,
  payroll_week_id,
  employee_hr_id,
  concept_code,
  description,
  amount,
  direction,
  status,
  reason,
  created_by
)
values (
  '80000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000008',
  '30000000-0000-4000-8000-000000000001',
  'BONUS',
  'Self approval adjustment',
  100,
  'earning',
  'pending',
  'Created for a self-approval test.',
  '10000000-0000-4000-8000-000000000001'
);

select throws_ok(
  $$
    update public.payroll_adjustments
    set status = 'approved',
        approved_by = '10000000-0000-4000-8000-000000000001',
        approved_at = now()
    where id = '80000000-0000-4000-8000-000000000001'
  $$,
  '42501',
  'payroll_adjustment_self_review_forbidden',
  'the creator cannot approve their own monetary adjustment'
);

insert into public.payroll_adjustments (
  id,
  payroll_week_id,
  employee_hr_id,
  concept_code,
  description,
  amount,
  direction,
  status,
  reason,
  created_by
)
values (
  '80000000-0000-4000-8000-000000000002',
  '40000000-0000-4000-8000-000000000008',
  '30000000-0000-4000-8000-000000000001',
  'BONUS',
  'Self rejection adjustment',
  100,
  'earning',
  'pending',
  'Created for a self-rejection test.',
  '10000000-0000-4000-8000-000000000002'
);

select throws_ok(
  $$
    update public.payroll_adjustments
    set status = 'rejected',
        rejected_by = '10000000-0000-4000-8000-000000000002',
        rejected_at = now(),
        rejection_reason = 'Self rejection is forbidden.'
    where id = '80000000-0000-4000-8000-000000000002'
  $$,
  '42501',
  'payroll_adjustment_self_review_forbidden',
  'the creator cannot reject their own monetary adjustment'
);

insert into public.payroll_adjustments (
  id,
  payroll_week_id,
  employee_hr_id,
  concept_code,
  description,
  amount,
  direction,
  status,
  reason,
  created_by
)
values (
  '80000000-0000-4000-8000-000000000003',
  '40000000-0000-4000-8000-000000000008',
  '30000000-0000-4000-8000-000000000001',
  'BONUS',
  'Self void adjustment',
  100,
  'earning',
  'pending',
  'Created for a self-void test.',
  '10000000-0000-4000-8000-000000000002'
);

update public.payroll_adjustments
set status = 'approved',
    approved_by = '10000000-0000-4000-8000-000000000001',
    approved_at = now()
where id = '80000000-0000-4000-8000-000000000003';

select throws_ok(
  $$
    update public.payroll_adjustments
    set status = 'voided',
        voided_by = '10000000-0000-4000-8000-000000000002',
        voided_at = now(),
        void_reason = 'Self void is forbidden.'
    where id = '80000000-0000-4000-8000-000000000003'
  $$,
  '42501',
  'payroll_adjustment_self_review_forbidden',
  'the creator cannot void their own monetary adjustment'
);

insert into public.payroll_adjustments (
  id,
  payroll_week_id,
  employee_hr_id,
  concept_code,
  description,
  amount,
  direction,
  status,
  reason,
  created_by
)
values (
  '80000000-0000-4000-8000-000000000004',
  '40000000-0000-4000-8000-000000000008',
  '30000000-0000-4000-8000-000000000001',
  'BONUS',
  'Invalid transition adjustment',
  100,
  'earning',
  'pending',
  'Created for an invalid transition test.',
  '10000000-0000-4000-8000-000000000001'
);

select throws_ok(
  $$
    update public.payroll_adjustments
    set status = 'voided',
        voided_by = '10000000-0000-4000-8000-000000000002',
        voided_at = now(),
        void_reason = 'Pending adjustments cannot be voided directly.'
    where id = '80000000-0000-4000-8000-000000000004'
  $$,
  '55000',
  'payroll_adjustment_invalid_transition',
  'a pending monetary adjustment cannot transition directly to voided'
);

insert into public.payroll_adjustments (
  id,
  payroll_week_id,
  employee_hr_id,
  concept_code,
  description,
  amount,
  direction,
  status,
  reason,
  created_by
)
values (
  '80000000-0000-4000-8000-000000000005',
  '40000000-0000-4000-8000-000000000008',
  '30000000-0000-4000-8000-000000000001',
  'BONUS',
  'Missing metadata adjustment',
  100,
  'earning',
  'pending',
  'Created for a metadata consistency test.',
  '10000000-0000-4000-8000-000000000001'
);

select throws_ok(
  $$
    update public.payroll_adjustments
    set status = 'approved',
        approved_at = now()
    where id = '80000000-0000-4000-8000-000000000005'
  $$,
  '55000',
  'payroll_adjustment_metadata_invalid',
  'an approved monetary adjustment requires reviewer metadata'
);

update public.payroll_adjustments
set status = 'approved',
    approved_by = '10000000-0000-4000-8000-000000000002',
    approved_at = now()
where id = '80000000-0000-4000-8000-000000000005';
select is(
  (select status from public.payroll_adjustments where id = '80000000-0000-4000-8000-000000000005'),
  'approved'::public.payroll_adjustment_status,
  'a pending monetary adjustment can be approved by another reviewer'
);

select throws_ok(
  $$
    update public.payroll_adjustments
    set status = 'rejected',
        rejected_by = '10000000-0000-4000-8000-000000000002',
        rejected_at = now(),
        rejection_reason = 'Approved adjustments cannot be rejected.'
    where id = '80000000-0000-4000-8000-000000000005'
  $$,
  '55000',
  'payroll_adjustment_invalid_transition',
  'an approved monetary adjustment cannot transition to rejected'
);

update public.payroll_adjustments
set status = 'voided',
    voided_by = '10000000-0000-4000-8000-000000000002',
    voided_at = now(),
    void_reason = 'Voided after an approved review.'
where id = '80000000-0000-4000-8000-000000000005';
select is(
  (select status from public.payroll_adjustments where id = '80000000-0000-4000-8000-000000000005'),
  'voided'::public.payroll_adjustment_status,
  'an approved monetary adjustment can be voided by another reviewer'
);

select throws_ok(
  $$
    update public.payroll_adjustments
    set status = 'approved',
        approved_by = '10000000-0000-4000-8000-000000000001',
        approved_at = now(),
        voided_by = null,
        voided_at = null,
        void_reason = null
    where id = '80000000-0000-4000-8000-000000000005'
  $$,
  '55000',
  'payroll_adjustment_invalid_transition',
  'a voided monetary adjustment is terminal'
);

insert into public.payroll_weeks (
  id,
  period_start,
  period_end,
  calculation_revision,
  parameter_version_id,
  calculation_engine_version
)
values (
  '40000000-0000-4000-8000-000000000009',
  '2027-07-08',
  '2027-07-14',
  1,
  '90000000-0000-4000-8000-000000000001',
  '1.1.0'
);

insert into public.payroll_adjustments (
  id,
  payroll_week_id,
  employee_hr_id,
  concept_code,
  description,
  amount,
  direction,
  status,
  reason,
  created_by
)
values (
  '80000000-0000-4000-8000-000000000006',
  '40000000-0000-4000-8000-000000000009',
  '30000000-0000-4000-8000-000000000001',
  'BONUS',
  'Closed week pending adjustment',
  100,
  'earning',
  'pending',
  'Created before the payroll week was closed.',
  '10000000-0000-4000-8000-000000000001'
);

-- Build a coherent legacy-style closed week fixture: the pending adjustment
-- predates close, while an approved revision and immutable snapshot already
-- exist. This deliberately exercises the closed-week guard on pending rows.
update public.payroll_weeks
set source_input_version = 1,
    stale_at = null,
    stale_reason = null
where id = '40000000-0000-4000-8000-000000000009';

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
  calculated_by
)
values (
  '50000000-0000-4000-8000-000000000004',
  '40000000-0000-4000-8000-000000000009',
  1,
  '90000000-0000-4000-8000-000000000001',
  'PARAM-HARDEN-CHECKSUM',
  '1.1.0',
  'HASH-CLOSED-PENDING-001',
  1,
  'draft',
  1000,
  0,
  1000,
  1,
  0,
  '10000000-0000-4000-8000-000000000001'
);

update public.payroll_week_revisions
set status = 'approved',
    approved_by = '10000000-0000-4000-8000-000000000001',
    approved_at = now()
where id = '50000000-0000-4000-8000-000000000004';

update public.payroll_weeks
set approved_revision = 1,
    approved_input_hash = 'HASH-CLOSED-PENDING-001',
    approved_parameter_version_id = '90000000-0000-4000-8000-000000000001',
    approved_at = now(),
    approved_by = '10000000-0000-4000-8000-000000000001'
where id = '40000000-0000-4000-8000-000000000009';

insert into public.payroll_snapshots (
  id,
  payroll_week_id,
  calculation_revision,
  snapshot_data,
  snapshot_checksum,
  engine_version,
  parameter_version_id,
  parameter_checksum,
  closed_by
)
values (
  'b0000000-0000-4000-8000-000000000002',
  '40000000-0000-4000-8000-000000000009',
  1,
  '{"artifact": true}'::jsonb,
  encode(
    extensions.digest(
      convert_to('{"artifact": true}'::jsonb::text, 'UTF8'),
      'sha256'
    ),
    'hex'
  ),
  '1.1.0',
  '90000000-0000-4000-8000-000000000001',
  'PARAM-HARDEN-CHECKSUM',
  '10000000-0000-4000-8000-000000000001'
);

update public.payroll_week_revisions
set status = 'closed'
where id = '50000000-0000-4000-8000-000000000004';

update public.payroll_weeks
set status = 'closed',
    closed_at = now(),
    closed_by = '10000000-0000-4000-8000-000000000001'
where id = '40000000-0000-4000-8000-000000000009';

select throws_ok(
  $$
    update public.payroll_adjustments
    set status = 'rejected',
        rejected_by = '10000000-0000-4000-8000-000000000002',
        rejected_at = now(),
        rejection_reason = 'The payroll week is already closed.'
    where id = '80000000-0000-4000-8000-000000000006'
  $$,
  '55000',
  'payroll_adjustment_closed_week_immutable',
  'a pending adjustment cannot change after its payroll week is closed'
);

select throws_ok(
  $$
    insert into public.payroll_adjustments (
      id,
      payroll_week_id,
      employee_hr_id,
      concept_code,
      description,
      amount,
      direction,
      status,
      reason,
      created_by
    )
    values (
      '80000000-0000-4000-8000-000000000007',
      '40000000-0000-4000-8000-000000000009',
      '30000000-0000-4000-8000-000000000001',
      'BONUS',
      'Late closed-week adjustment',
      100,
      'earning',
      'pending',
      'This adjustment was created after close.',
      '10000000-0000-4000-8000-000000000001'
    )
  $$,
  '55000',
  'payroll_adjustment_closed_week_immutable',
  'a pending adjustment cannot be inserted into a closed payroll week'
);

-- ---------------------------------------------------------------------------
-- Close optimistic-concurrency prerequisites and idempotency
-- ---------------------------------------------------------------------------
insert into public.payroll_weeks (id, period_start, period_end)
values (
  '40000000-0000-4000-8000-000000000007',
  '2027-04-01',
  '2027-04-07'
);

insert into public.payroll_day_entries (
  id,
  payroll_week_id,
  employee_hr_id,
  work_date,
  day_status,
  status_source,
  scheduled_hours,
  worked_hours
)
values (
  'a0000000-0000-4000-8000-000000000002',
  '40000000-0000-4000-8000-000000000007',
  '30000000-0000-4000-8000-000000000001',
  '2027-04-01',
  'worked',
  'attendance_sync',
  8,
  8
);

-- Inserting the day atomically incremented source_input_version from 0 to 1.
update public.payroll_weeks
set calculation_revision = 1,
    source_input_version = 1,
    stale_at = null,
    stale_reason = null
where id = '40000000-0000-4000-8000-000000000007';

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
  calculated_by
)
values (
  '50000000-0000-4000-8000-000000000002',
  '40000000-0000-4000-8000-000000000007',
  1,
  '90000000-0000-4000-8000-000000000001',
  'PARAM-HARDEN-CHECKSUM',
  '1.1.0',
  'HASH-CLOSE-001',
  1,
  'draft',
  1000,
  0,
  1000,
  1,
  0,
  '10000000-0000-4000-8000-000000000001'
);

insert into public.payroll_lines (
  id,
  payroll_week_id,
  employee_hr_id,
  calculation_revision,
  weekly_salary_snapshot,
  earnings_total,
  deductions_total,
  gross_total,
  net_total,
  calculation_input_hash,
  calculation_engine_version,
  parameter_version_id,
  validation_status,
  source_input_version
)
values (
  '60000000-0000-4000-8000-000000000003',
  '40000000-0000-4000-8000-000000000007',
  '30000000-0000-4000-8000-000000000001',
  1,
  1000,
  1000,
  0,
  1000,
  1000,
  'HASH-CLOSE-LINE',
  '1.1.0',
  '90000000-0000-4000-8000-000000000001',
  'valid',
  1
);

update public.payroll_week_revisions
set status = 'approved',
    approved_by = '10000000-0000-4000-8000-000000000001',
    approved_at = now()
where id = '50000000-0000-4000-8000-000000000002';

update public.payroll_weeks
set status = 'ready_for_approval',
    parameter_version_id = '90000000-0000-4000-8000-000000000001',
    calculation_engine_version = '1.1.0',
    approved_revision = 1,
    approved_input_hash = 'HASH-CLOSE-001',
    approved_parameter_version_id = '90000000-0000-4000-8000-000000000001',
    approved_at = now(),
    approved_by = '10000000-0000-4000-8000-000000000001'
where id = '40000000-0000-4000-8000-000000000007';

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);

select throws_ok(
  $$
    select public.close_payroll_week(
      '40000000-0000-4000-8000-000000000007',
      1,
      0,
      'close-request-wrong-version-0001'
    )
  $$,
  '22023',
  'payroll_week_input_changed',
  'close rejects a stale expected source_input_version'
);

select is(
  (select public.close_payroll_week(
    '40000000-0000-4000-8000-000000000007',
    1,
    1,
    'close-request-correct-version-0001'
  ) ->> 'result'),
  'committed',
  'close commits when the expected source_input_version is current'
);

select is(
  (select status from public.payroll_weeks where id = '40000000-0000-4000-8000-000000000007'),
  'closed'::public.payroll_week_status,
  'a successful close marks the payroll week closed'
);

select is(
  (select status from public.payroll_week_revisions where id = '50000000-0000-4000-8000-000000000002'),
  'closed'::text,
  'a successful close marks the approved revision closed'
);

select is(
  (select count(*) from public.payroll_snapshots where payroll_week_id = '40000000-0000-4000-8000-000000000007'),
  1::bigint,
  'a successful close creates exactly one immutable snapshot'
);

select is(
  (select public.close_payroll_week(
    '40000000-0000-4000-8000-000000000007',
    1,
    1,
    'close-request-correct-version-0001'
  ) ->> 'result'),
  'already_committed',
  'replaying the same close request is idempotent'
);

select throws_ok(
  $$
    update public.payroll_day_entries
    set notes = 'This must not change a closed week.'
    where id = 'a0000000-0000-4000-8000-000000000002'
  $$,
  '55000',
  'payroll_day_entry_closed_week_immutable',
  'a closed payroll week rejects day-entry changes'
);

select is(
  (
    select public.reopen_payroll_week(
      '40000000-0000-4000-8000-000000000007',
      1,
      'Administrative reopen after the close invariant test.',
      'reopen-request-close-invariant-0001'
    ) ->> 'result'
  ),
  'committed',
  'a closed payroll week can be reopened without corrupting its close identity'
);

reset role;

-- ---------------------------------------------------------------------------
-- Atomic source version increment
-- ---------------------------------------------------------------------------
insert into public.payroll_weeks (id, period_start, period_end)
values (
  '40000000-0000-4000-8000-000000000010',
  '2027-08-01',
  '2027-08-07'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);
select public.increment_payroll_source_input_version(
  '40000000-0000-4000-8000-000000000010',
  'Atomic source invalidation test.'
);
reset role;

select is(
  (select source_input_version from public.payroll_weeks where id = '40000000-0000-4000-8000-000000000010'),
  1::bigint,
  'the source invalidation RPC atomically increments source_input_version'
);

-- A ready week must be invalidated, not rejected, when a source changes.
insert into public.payroll_weeks (
  id,
  period_start,
  period_end,
  calculation_revision
)
values (
  '40000000-0000-4000-8000-000000000011',
  '2027-09-01',
  '2027-09-07',
  1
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
  calculated_by
)
values (
  '50000000-0000-4000-8000-000000000003',
  '40000000-0000-4000-8000-000000000011',
  1,
  '90000000-0000-4000-8000-000000000001',
  'PARAM-HARDEN-CHECKSUM',
  '1.1.0',
  'HASH-READY-INVALIDATION-001',
  0,
  'draft',
  1000,
  0,
  1000,
  1,
  0,
  '10000000-0000-4000-8000-000000000001'
);

insert into public.payroll_lines (
  id,
  payroll_week_id,
  employee_hr_id,
  calculation_revision,
  weekly_salary_snapshot,
  earnings_total,
  deductions_total,
  gross_total,
  net_total,
  calculation_input_hash,
  calculation_engine_version,
  parameter_version_id,
  validation_status,
  source_input_version
)
values (
  '60000000-0000-4000-8000-000000000004',
  '40000000-0000-4000-8000-000000000011',
  '30000000-0000-4000-8000-000000000001',
  1,
  1000,
  1000,
  0,
  1000,
  1000,
  'HASH-READY-INVALIDATION-LINE',
  '1.1.0',
  '90000000-0000-4000-8000-000000000001',
  'valid',
  0
);

update public.payroll_week_revisions
set status = 'approved',
    approved_by = '10000000-0000-4000-8000-000000000001',
    approved_at = now()
where id = '50000000-0000-4000-8000-000000000003';

update public.payroll_weeks
set status = 'ready_for_approval',
    parameter_version_id = '90000000-0000-4000-8000-000000000001',
    calculation_engine_version = '1.1.0',
    approved_revision = 1,
    approved_input_hash = 'HASH-READY-INVALIDATION-001',
    approved_parameter_version_id = '90000000-0000-4000-8000-000000000001',
    approved_at = now(),
    approved_by = '10000000-0000-4000-8000-000000000001'
where id = '40000000-0000-4000-8000-000000000011';

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);
select public.increment_payroll_source_input_version(
  '40000000-0000-4000-8000-000000000011',
  'Invalidate an already-ready payroll week.'
);
reset role;

select is(
  (
    select
      source_input_version = 1
      and stale_at is not null
      and status = 'ready_for_approval'::public.payroll_week_status
    from public.payroll_weeks
    where id = '40000000-0000-4000-8000-000000000011'
  ),
  true,
  'a source change invalidates an already-ready week without corrupting its approval state'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);

select throws_ok(
  $$
    insert into public.payroll_snapshots (
      payroll_week_id,
      calculation_revision,
      snapshot_data,
      snapshot_checksum,
      engine_version,
      parameter_version_id,
      parameter_checksum,
      closed_by
    )
    values (
      '40000000-0000-4000-8000-000000000011',
      1,
      '{"artifact": true}'::jsonb,
      encode(
        extensions.digest(
          convert_to('{"artifact": true}'::jsonb::text, 'UTF8'),
          'sha256'
        ),
        'hex'
      ),
      '1.1.0',
      '90000000-0000-4000-8000-000000000001',
      'PARAM-HARDEN-CHECKSUM',
      '10000000-0000-4000-8000-000000000001'
    )
  $$,
  '42501',
  null,
  'authenticated clients cannot insert payroll snapshots directly'
);

reset role;

-- ---------------------------------------------------------------------------
-- Sensitive HR access and sanitized snapshots
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);

select throws_ok(
  $$
    select tax_identifier
    from public.employee_hr
    where id = '30000000-0000-4000-8000-000000000001'
  $$,
  '42501',
  null,
  'RH cannot select tax_identifier directly'
);

select throws_ok(
  $$
    select public.get_employee_hr_sensitive('30000000-0000-4000-8000-000000000001')
  $$,
  '42501',
  'payroll_sensitive_access_denied',
  'RH cannot call the admin-only sensitive HR RPC'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);

select is(
  (
    select public.get_employee_hr_sensitive(
      '30000000-0000-4000-8000-000000000001'
    ) ->> 'tax_identifier'
  ),
  'TAX-HARDEN-001',
  'an admin can retrieve sensitive HR data through the guarded RPC'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);

select is(
  (
    select count(*)
    from public.payroll_snapshots as snapshot
    cross join lateral jsonb_array_elements(
      snapshot.snapshot_data -> 'employees'
    ) as employee(value)
    where employee.value ? 'tax_identifier'
       or employee.value ? 'nss'
  ),
  0::bigint,
  'RH-visible payroll snapshots do not contain sensitive HR identifiers'
);

reset role;

-- ---------------------------------------------------------------------------
-- Attendance-adjustment RLS
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"10000000-0000-4000-8000-000000000004","role":"authenticated"}',
  true
);

insert into public.attendance_adjustments (
  id,
  employee_id,
  work_date,
  adjustment_kind,
  reason,
  status,
  created_by
)
values (
  'c0000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000004',
  '2027-04-02',
  'justify_absence',
  'Employee requested a justified absence.',
  'pending',
  '10000000-0000-4000-8000-000000000004'
);
select is(
  (select count(*) from public.attendance_adjustments),
  1::bigint,
  'an employee can submit their own attendance adjustment'
);

select is(
  (
    select count(*)
    from public.attendance_adjustments
    where employee_id = '10000000-0000-4000-8000-000000000004'
  ),
  1::bigint,
  'an employee can read their own attendance adjustment'
);

select throws_ok(
  $$
    update public.attendance_adjustments
    set status = 'rejected',
        reviewed_by = '10000000-0000-4000-8000-000000000004',
        reviewed_at = now(),
        review_note = 'Unauthorized self review.'
    where id = 'c0000000-0000-4000-8000-000000000001'
  $$,
  '42501',
  null,
  'an employee cannot review an attendance adjustment'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated"}',
  true
);

select is(
  (
    select count(*)
    from public.attendance_adjustments
    where employee_id = '10000000-0000-4000-8000-000000000004'
  ),
  1::bigint,
  'an assigned supervisor can read the employee attendance adjustment'
);

insert into public.attendance_adjustments (
  id,
  employee_id,
  work_date,
  adjustment_kind,
  reason,
  status,
  created_by
)
values (
  'c0000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000004',
  '2027-04-03',
  'justify_absence',
  'Supervisor requested a justified absence.',
  'pending',
  '10000000-0000-4000-8000-000000000003'
);
select is(
  (
    select count(*)
    from public.attendance_adjustments
    where created_by = '10000000-0000-4000-8000-000000000003'
  ),
  1::bigint,
  'an assigned supervisor can submit an attendance adjustment'
);

select throws_ok(
  $$
    update public.attendance_adjustments
    set status = 'approved',
        reviewed_by = '10000000-0000-4000-8000-000000000003',
        reviewed_at = now(),
        review_note = 'Supervisors cannot perform the final review.'
    where id = 'c0000000-0000-4000-8000-000000000002'
  $$,
  '42501',
  null,
  'a supervisor cannot perform the final attendance-adjustment review'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);

update public.attendance_adjustments
set status = 'approved',
    reviewed_by = '10000000-0000-4000-8000-000000000002',
    reviewed_at = now(),
    review_note = 'Reviewed independently by RH.'
where id = 'c0000000-0000-4000-8000-000000000002';
select is(
  (select status from public.attendance_adjustments where id = 'c0000000-0000-4000-8000-000000000002'),
  'approved'::public.adjustment_status,
  'RH can independently review an attendance adjustment'
);

reset role;
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', '', true);

select throws_ok(
  $$
    select count(*)
    from public.attendance_adjustments
  $$,
  '42501',
  null,
  'anonymous users cannot read attendance adjustments'
);

reset role;
select * from finish();
rollback;
