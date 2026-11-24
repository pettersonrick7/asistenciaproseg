begin;

-- Setup identities and payroll fixtures for the atomic publication/approval
-- regression tests. Every row is local to this transaction and is rolled back
-- at the end of the test.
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
    '61000000-0000-4000-8000-000000000001',
    'authenticated',
    'authenticated',
    'atomic-admin@example.test',
    'test-only',
    now(),
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '61000000-0000-4000-8000-000000000002',
    'authenticated',
    'authenticated',
    'atomic-rh@example.test',
    'test-only',
    now(),
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '61000000-0000-4000-8000-000000000003',
    'authenticated',
    'authenticated',
    'atomic-employee@example.test',
    'test-only',
    now(),
    now(),
    now()
  );

insert into public.profiles (id, full_name, role, active, must_change_password)
values
  (
    '61000000-0000-4000-8000-000000000001',
    'Atomic Publication Admin',
    'admin',
    true,
    false
  ),
  (
    '61000000-0000-4000-8000-000000000002',
    'Atomic Publication RH',
    'rh',
    true,
    false
  ),
  (
    '61000000-0000-4000-8000-000000000003',
    'Atomic Publication Employee',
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
  created_by
)
values
  (
    '62000000-0000-4000-8000-000000000001',
    '61000000-0000-4000-8000-000000000003',
    'EMP-ATOMIC-001',
    'Atomic Employee One',
    'active',
    '2028-03-01',
    1000.00,
    8,
    '61000000-0000-4000-8000-000000000001'
  ),
  (
    '62000000-0000-4000-8000-000000000002',
    null,
    'EMP-ATOMIC-002',
    'Atomic Employee Two',
    'active',
    '2027-01-01',
    1000.00,
    8,
    '61000000-0000-4000-8000-000000000001'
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
values
  (
    '67000000-0000-4000-8000-000000000001',
    'atomic-publication',
    6001,
    '2028-01-01',
    'MXN',
    '{}'::jsonb,
    'approved',
    'ATOMIC-PARAM-CHECKSUM',
    '61000000-0000-4000-8000-000000000001',
    '61000000-0000-4000-8000-000000000001',
    now()
  ),
  (
    '67000000-0000-4000-8000-000000000002',
    'atomic-provisional',
    6002,
    '2028-01-01',
    'MXN',
    '{"provisional": true}'::jsonb,
    'approved',
    'ATOMIC-PROVISIONAL-CHECKSUM',
    '61000000-0000-4000-8000-000000000001',
    '61000000-0000-4000-8000-000000000001',
    now()
  );

-- The periods are globally non-overlapping under the 0021 exclusion
-- constraint. Weeks 5 and 6 receive one source-invalidating input below;
-- week 9 receives one for labor-term/state invalidation coverage.
insert into public.payroll_weeks (
  id,
  period_start,
  period_end,
  parameter_version_id
)
values
  (
    '63000000-0000-4000-8000-000000000001',
    '2028-01-01',
    '2028-01-07',
    '67000000-0000-4000-8000-000000000001'
  ),
  (
    '63000000-0000-4000-8000-000000000002',
    '2028-01-08',
    '2028-01-14',
    '67000000-0000-4000-8000-000000000001'
  ),
  (
    '63000000-0000-4000-8000-000000000003',
    '2028-01-15',
    '2028-01-21',
    '67000000-0000-4000-8000-000000000001'
  ),
  (
    '63000000-0000-4000-8000-000000000004',
    '2028-01-22',
    '2028-01-28',
    '67000000-0000-4000-8000-000000000001'
  ),
  (
    '63000000-0000-4000-8000-000000000005',
    '2028-02-01',
    '2028-02-07',
    '67000000-0000-4000-8000-000000000001'
  ),
  (
    '63000000-0000-4000-8000-000000000006',
    '2028-02-08',
    '2028-02-14',
    '67000000-0000-4000-8000-000000000001'
  ),
  (
    '63000000-0000-4000-8000-000000000007',
    '2028-02-15',
    '2028-02-21',
    '67000000-0000-4000-8000-000000000001'
  ),
  (
    '63000000-0000-4000-8000-000000000008',
    '2028-02-22',
    '2028-02-28',
    '67000000-0000-4000-8000-000000000002'
  ),
  (
    '63000000-0000-4000-8000-000000000009',
    '2028-03-01',
    '2028-03-07',
    '67000000-0000-4000-8000-000000000001'
  );

-- This unresolved day increments week 5's source_input_version to 1.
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
  '65000000-0000-4000-8000-000000000001',
  '63000000-0000-4000-8000-000000000005',
  '62000000-0000-4000-8000-000000000002',
  '2028-02-01',
  'manual_review',
  'rh_manual',
  8,
  0
);

-- This pending adjustment increments week 6's source_input_version to 1.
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
  '64000000-0000-4000-8000-000000000001',
  '63000000-0000-4000-8000-000000000006',
  '62000000-0000-4000-8000-000000000002',
  'BONUS',
  'Pending adjustment used by the approval guard test',
  100.00,
  'earning',
  'pending',
  'The adjustment must block final payroll approval.',
  '61000000-0000-4000-8000-000000000002'
);

-- This day increments week 9's source_input_version to 1 and links it to the
-- employee whose labor term and employment state are changed later.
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
  '65000000-0000-4000-8000-000000000002',
  '63000000-0000-4000-8000-000000000009',
  '62000000-0000-4000-8000-000000000001',
  '2028-03-01',
  'worked',
  'attendance_sync',
  8,
  8
);

-- Test-only bridge for the service-only publication boundary. The production
-- RPC is executable only by service_role; this temporary security-definer
-- helper lets the existing atomic-publication fixtures exercise it without
-- weakening database grants.
create function public.atomic_test_publish_payroll_calculation_as_service(
  p_actor_id uuid,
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
begin
  perform set_config('request.jwt.claim.sub', p_actor_id::text, true);
  perform set_config('request.jwt.claim.role', 'service_role', true);
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', p_actor_id::text,
      'role', 'service_role'
    )::text,
    true
  );

  return public.publish_payroll_calculation(
    p_actor_id,
    p_week_id,
    p_expected_revision,
    p_expected_input_version,
    p_parameter_version_id,
    p_parameter_checksum,
    p_engine_version,
    p_input_hash,
    p_gross_total,
    p_deductions_total,
    p_net_total,
    p_employee_count,
    p_blocker_count,
    p_blockers,
    p_warnings,
    p_reconciliation,
    p_input_summary,
    p_lines,
    p_request_key
  );
end;
$$;

grant execute on function public.atomic_test_publish_payroll_calculation_as_service(
  uuid, uuid, integer, bigint, uuid, text, text, text, numeric, numeric,
  numeric, integer, integer, jsonb, jsonb, jsonb, jsonb, jsonb, text
) to authenticated;

select plan(58);

select is(
  has_function_privilege(
    'authenticated',
    'public.publish_payroll_calculation(uuid,uuid,integer,bigint,uuid,text,text,text,numeric,numeric,numeric,integer,integer,jsonb,jsonb,jsonb,jsonb,jsonb,text)',
    'EXECUTE'
  ),
  false,
  'an authenticated browser role cannot execute payroll publication directly'
);

select is(
  has_function_privilege(
    'service_role',
    'public.publish_payroll_calculation(uuid,uuid,integer,bigint,uuid,text,text,text,numeric,numeric,numeric,integer,integer,jsonb,jsonb,jsonb,jsonb,jsonb,text)',
    'EXECUTE'
  ),
  true,
  'the trusted server role can execute payroll publication'
);

-- ---------------------------------------------------------------------------
-- Role authorization and successful Admin/RH publication
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '61000000-0000-4000-8000-000000000003', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"61000000-0000-4000-8000-000000000003","role":"authenticated"}',
  true
);

select throws_ok(
  $$
    select public.atomic_test_publish_payroll_calculation_as_service(
      '61000000-0000-4000-8000-000000000003',
      '63000000-0000-4000-8000-000000000003',
      1,
      0,
      '67000000-0000-4000-8000-000000000001',
      'ATOMIC-PARAM-CHECKSUM',
      'atomic-engine-1.0.0',
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      1000.00,
      0.00,
      1000.00,
      1,
      0,
      '[]'::jsonb,
      '[]'::jsonb,
      '{"varianceCount": 0}'::jsonb,
      '{"employeeCount": 1, "sourceInputVersion": 0}'::jsonb,
      '[
        {
          "employee_hr_id": "62000000-0000-4000-8000-000000000002",
          "currency": "MXN",
          "weekly_salary_snapshot": 1000.00,
          "earnings_total": 1000.00,
          "deductions_total": 0.00,
          "gross_total": 1000.00,
          "net_total": 1000.00,
          "calculation_input_hash": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "calculation_engine_version": "atomic-engine-1.0.0",
          "parameter_version_id": "67000000-0000-4000-8000-000000000001",
          "parameter_checksum": "ATOMIC-PARAM-CHECKSUM",
          "validation_status": "valid",
          "source_input_version": 0,
          "input_snapshot": {},
          "line_items": [
            {
              "concept_code": "WEEKLY_SALARY",
              "description": "Weekly salary",
              "quantity": 1,
              "rate": 1000.00,
              "amount": 1000.00,
              "source_type": "calculation",
              "metadata": {"direction": "earning"}
            }
          ]
        }
      ]'::jsonb,
      'atomic-calculate-employee-forbidden-0003'
    )
  $$,
  '42501',
  'payroll_publish_actor_forbidden',
  'the server-only publication wrapper rejects an employee actor'
);

reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '61000000-0000-4000-8000-000000000001', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"61000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);

select is(
  (
    select public.atomic_test_publish_payroll_calculation_as_service(
      '61000000-0000-4000-8000-000000000001',
      '63000000-0000-4000-8000-000000000001',
      1,
      0,
      '67000000-0000-4000-8000-000000000001',
      'ATOMIC-PARAM-CHECKSUM',
      'atomic-engine-1.0.0',
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      1000.00,
      0.00,
      1000.00,
      1,
      0,
      '[]'::jsonb,
      '["rounding_rule_review"]'::jsonb,
      '{"varianceCount": 0, "checkedRecords": 1}'::jsonb,
      '{"employeeCount": 1, "sourceInputVersion": 0, "attendanceDays": 5}'::jsonb,
      '[
        {
          "employee_hr_id": "62000000-0000-4000-8000-000000000002",
          "currency": "MXN",
          "weekly_salary_snapshot": 1000.00,
          "earnings_total": 1000.00,
          "deductions_total": 0.00,
          "gross_total": 1000.00,
          "net_total": 1000.00,
          "calculation_input_hash": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "calculation_engine_version": "atomic-engine-1.0.0",
          "parameter_version_id": "67000000-0000-4000-8000-000000000001",
          "parameter_checksum": "ATOMIC-PARAM-CHECKSUM",
          "validation_status": "valid",
          "source_input_version": 0,
          "input_snapshot": {"attendanceDays": 5},
          "line_items": [
            {
              "concept_code": "WEEKLY_SALARY",
              "description": "Weekly salary",
              "quantity": 1,
              "rate": 1000.00,
              "amount": 1000.00,
              "source_type": "calculation",
              "metadata": {"direction": "earning"}
            }
          ]
        }
      ]'::jsonb,
      'atomic-calculate-admin-success-0001'
    ) ->> 'result'
  ),
  'committed',
  'the server publication path records an Admin actor'
);

select is(
  (
    select
      status = 'reconciling'::public.payroll_week_status
      and calculation_revision = 1
      and source_input_version = 0
      and stale_at is null
      and parameter_version_id = '67000000-0000-4000-8000-000000000001'
    from public.payroll_weeks
    where id = '63000000-0000-4000-8000-000000000001'
  ),
  true,
  'an Admin publication advances the week to its reconciling revision'
);

select is(
  (
    select status
    from public.payroll_week_revisions
    where payroll_week_id = '63000000-0000-4000-8000-000000000001'
      and calculation_revision = 1
  ),
  'draft'::text,
  'an Admin publication creates one draft revision'
);

select is(
  (
    select
      status = 'draft'
      and calculated_by = '61000000-0000-4000-8000-000000000001'
      and gross_total = 1000.00
      and deductions_total = 0.00
      and net_total = 1000.00
      and employee_count = 1
      and blocker_count = 0
    from public.payroll_week_revisions
    where payroll_week_id = '63000000-0000-4000-8000-000000000001'
      and calculation_revision = 1
  ),
  true,
  'the Admin-published revision records its actor and canonical totals'
);

reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '61000000-0000-4000-8000-000000000002', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"61000000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);

select is(
  (
    select public.atomic_test_publish_payroll_calculation_as_service(
      '61000000-0000-4000-8000-000000000002',
      '63000000-0000-4000-8000-000000000002',
      1,
      0,
      '67000000-0000-4000-8000-000000000001',
      'ATOMIC-PARAM-CHECKSUM',
      'atomic-engine-1.0.0',
      'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      1000.00,
      0.00,
      1000.00,
      1,
      0,
      '[]'::jsonb,
      '[]'::jsonb,
      '{"varianceCount": 0}'::jsonb,
      '{"employeeCount": 1, "sourceInputVersion": 0}'::jsonb,
      '[
        {
          "employee_hr_id": "62000000-0000-4000-8000-000000000002",
          "currency": "MXN",
          "weekly_salary_snapshot": 1000.00,
          "earnings_total": 1000.00,
          "deductions_total": 0.00,
          "gross_total": 1000.00,
          "net_total": 1000.00,
          "calculation_input_hash": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
          "calculation_engine_version": "atomic-engine-1.0.0",
          "parameter_version_id": "67000000-0000-4000-8000-000000000001",
          "parameter_checksum": "ATOMIC-PARAM-CHECKSUM",
          "validation_status": "valid",
          "source_input_version": 0,
          "input_snapshot": {},
          "line_items": [
            {
              "concept_code": "WEEKLY_SALARY",
              "description": "Weekly salary",
              "quantity": 1,
              "rate": 1000.00,
              "amount": 1000.00,
              "source_type": "calculation",
              "metadata": {"direction": "earning"}
            }
          ]
        }
      ]'::jsonb,
      'atomic-calculate-rh-success-0002'
    ) ->> 'result'
  ),
  'committed',
  'the server publication path records an RH actor'
);

select is(
  (
    select
      status = 'draft'
      and calculated_by = '61000000-0000-4000-8000-000000000002'
    from public.payroll_week_revisions
    where payroll_week_id = '63000000-0000-4000-8000-000000000002'
      and calculation_revision = 1
  ),
  true,
  'the RH-published revision records RH as its calculation actor'
);

select is(
  (
    select status
    from public.payroll_weeks
    where id = '63000000-0000-4000-8000-000000000002'
  ),
  'reconciling'::public.payroll_week_status,
  'an RH publication advances its payroll week to reconciling'
);

reset role;

-- ---------------------------------------------------------------------------
-- Invalid payload rolls back every part of publication
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '61000000-0000-4000-8000-000000000001', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"61000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);

select throws_ok(
  $$
    select public.atomic_test_publish_payroll_calculation_as_service(
      '61000000-0000-4000-8000-000000000001',
      '63000000-0000-4000-8000-000000000003',
      1,
      0,
      '67000000-0000-4000-8000-000000000001',
      'ATOMIC-PARAM-CHECKSUM',
      'atomic-engine-1.0.0',
      'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
      1000.00,
      0.00,
      1000.00,
      1,
      0,
      '[]'::jsonb,
      '[]'::jsonb,
      '{"varianceCount": 0}'::jsonb,
      '{"employeeCount": 1, "sourceInputVersion": 0}'::jsonb,
      '[
        {
          "employee_hr_id": "62000000-0000-4000-8000-000000000002",
          "currency": "MXN",
          "weekly_salary_snapshot": 1000.00,
          "earnings_total": 1000.00,
          "deductions_total": 0.00,
          "gross_total": 1000.00,
          "net_total": 1000.00,
          "calculation_input_hash": "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
          "calculation_engine_version": "atomic-engine-1.0.0",
          "parameter_version_id": "67000000-0000-4000-8000-000000000001",
          "parameter_checksum": "ATOMIC-PARAM-CHECKSUM",
          "validation_status": "valid",
          "source_input_version": 0,
          "input_snapshot": {},
          "line_items": [
            {
              "concept_code": "WEEKLY_SALARY",
              "description": "Weekly salary",
              "quantity": 1,
              "rate": 900.00,
              "amount": 900.00,
              "source_type": "calculation",
              "metadata": {"direction": "earning"}
            }
          ]
        }
      ]'::jsonb,
      'atomic-calculate-invalid-rollback-0003'
    )
  $$,
  '22023',
  'payroll_publish_line_items_total_mismatch',
  'an invalid line-item payload is rejected after line artifacts are staged'
);

reset role;

select is(
  (
    select count(*)
    from public.payroll_week_revisions
    where payroll_week_id = '63000000-0000-4000-8000-000000000003'
  ),
  0::bigint,
  'an invalid publication rolls back the revision insert'
);

select is(
  (
    select count(*)
    from public.payroll_lines
    where payroll_week_id = '63000000-0000-4000-8000-000000000003'
  ),
  0::bigint,
  'an invalid publication rolls back the line insert'
);

select is(
  (
    select count(*)
    from public.payroll_line_items item
    join public.payroll_lines line on line.id = item.payroll_line_id
    where line.payroll_week_id = '63000000-0000-4000-8000-000000000003'
  ),
  0::bigint,
  'an invalid publication rolls back the staged line item'
);

select is(
  (
    select count(*)
    from public.payroll_idempotency_requests
    where request_key = 'atomic-calculate-invalid-rollback-0003'
  ),
  0::bigint,
  'an invalid publication does not reserve its idempotency key'
);

select is(
  (
    select
      status = 'draft'::public.payroll_week_status
      and calculation_revision = 0
      and source_input_version = 0
    from public.payroll_weeks
    where id = '63000000-0000-4000-8000-000000000003'
  ),
  true,
  'an invalid publication leaves the payroll week unchanged'
);

-- ---------------------------------------------------------------------------
-- Calculate replay and request-key conflict
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '61000000-0000-4000-8000-000000000001', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"61000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);

select is(
  (
    select public.atomic_test_publish_payroll_calculation_as_service(
      '61000000-0000-4000-8000-000000000001',
      '63000000-0000-4000-8000-000000000001',
      1,
      0,
      '67000000-0000-4000-8000-000000000001',
      'ATOMIC-PARAM-CHECKSUM',
      'atomic-engine-1.0.0',
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      1000.00,
      0.00,
      1000.00,
      1,
      0,
      '[]'::jsonb,
      '["rounding_rule_review"]'::jsonb,
      '{"varianceCount": 0, "checkedRecords": 1}'::jsonb,
      '{"employeeCount": 1, "sourceInputVersion": 0, "attendanceDays": 5}'::jsonb,
      '[
        {
          "employee_hr_id": "62000000-0000-4000-8000-000000000002",
          "currency": "MXN",
          "weekly_salary_snapshot": 1000.00,
          "earnings_total": 1000.00,
          "deductions_total": 0.00,
          "gross_total": 1000.00,
          "net_total": 1000.00,
          "calculation_input_hash": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "calculation_engine_version": "atomic-engine-1.0.0",
          "parameter_version_id": "67000000-0000-4000-8000-000000000001",
          "parameter_checksum": "ATOMIC-PARAM-CHECKSUM",
          "validation_status": "valid",
          "source_input_version": 0,
          "input_snapshot": {"attendanceDays": 5},
          "line_items": [
            {
              "concept_code": "WEEKLY_SALARY",
              "description": "Weekly salary",
              "quantity": 1,
              "rate": 1000.00,
              "amount": 1000.00,
              "source_type": "calculation",
              "metadata": {"direction": "earning"}
            }
          ]
        }
      ]'::jsonb,
      'atomic-calculate-admin-success-0001'
    ) ->> 'result'
  ),
  'already_committed',
  'replaying the same calculate request is idempotent'
);

select is(
  (
    select count(*)
    from public.payroll_week_revisions
    where payroll_week_id = '63000000-0000-4000-8000-000000000001'
  ),
  1::bigint,
  'a calculate replay does not create another revision'
);

select is(
  (
    select count(*)
    from public.payroll_lines
    where payroll_week_id = '63000000-0000-4000-8000-000000000001'
      and calculation_revision = 1
  ),
  1::bigint,
  'a calculate replay does not create another payroll line'
);

select is(
  (
    select count(*)
    from public.payroll_idempotency_requests
    where request_key = 'atomic-calculate-admin-success-0001'
      and operation = 'calculate'
  ),
  1::bigint,
  'a calculate replay retains exactly one idempotency record'
);

select throws_ok(
  $$
    select public.atomic_test_publish_payroll_calculation_as_service(
      '61000000-0000-4000-8000-000000000001',
      '63000000-0000-4000-8000-000000000001',
      1,
      0,
      '67000000-0000-4000-8000-000000000001',
      'ATOMIC-PARAM-CHECKSUM',
      'atomic-engine-1.0.0',
      'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd',
      1000.00,
      0.00,
      1000.00,
      1,
      0,
      '[]'::jsonb,
      '["rounding_rule_review"]'::jsonb,
      '{"varianceCount": 0, "checkedRecords": 1}'::jsonb,
      '{"employeeCount": 1, "sourceInputVersion": 0, "attendanceDays": 5}'::jsonb,
      '[
        {
          "employee_hr_id": "62000000-0000-4000-8000-000000000002",
          "currency": "MXN",
          "weekly_salary_snapshot": 1000.00,
          "earnings_total": 1000.00,
          "deductions_total": 0.00,
          "gross_total": 1000.00,
          "net_total": 1000.00,
          "calculation_input_hash": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "calculation_engine_version": "atomic-engine-1.0.0",
          "parameter_version_id": "67000000-0000-4000-8000-000000000001",
          "parameter_checksum": "ATOMIC-PARAM-CHECKSUM",
          "validation_status": "valid",
          "source_input_version": 0,
          "input_snapshot": {"attendanceDays": 5},
          "line_items": [
            {
              "concept_code": "WEEKLY_SALARY",
              "description": "Weekly salary",
              "quantity": 1,
              "rate": 1000.00,
              "amount": 1000.00,
              "source_type": "calculation",
              "metadata": {"direction": "earning"}
            }
          ]
        }
      ]'::jsonb,
      'atomic-calculate-admin-success-0001'
    )
  $$,
  '22023',
  'payroll_publish_request_conflict',
  'reusing a calculate key with a different payload is rejected'
);

reset role;

select is(
  (
    select count(*)
    from public.payroll_week_revisions
    where payroll_week_id = '63000000-0000-4000-8000-000000000001'
  ),
  1::bigint,
  'a calculate request-key conflict creates no additional revision'
);

-- ---------------------------------------------------------------------------
-- Blocked revision cannot be approved
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '61000000-0000-4000-8000-000000000001', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"61000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);

select is(
  (
    select public.atomic_test_publish_payroll_calculation_as_service(
      '61000000-0000-4000-8000-000000000001',
      '63000000-0000-4000-8000-000000000004',
      1,
      0,
      '67000000-0000-4000-8000-000000000001',
      'ATOMIC-PARAM-CHECKSUM',
      'atomic-engine-1.0.0',
      'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
      1000.00,
      0.00,
      1000.00,
      1,
      1,
      '[{"code": "missing_attendance", "message": "One day is unresolved"}]'::jsonb,
      '[]'::jsonb,
      '{"varianceCount": 0}'::jsonb,
      '{"employeeCount": 1, "sourceInputVersion": 0}'::jsonb,
      '[
        {
          "employee_hr_id": "62000000-0000-4000-8000-000000000002",
          "currency": "MXN",
          "weekly_salary_snapshot": 1000.00,
          "earnings_total": 1000.00,
          "deductions_total": 0.00,
          "gross_total": 1000.00,
          "net_total": 1000.00,
          "calculation_input_hash": "eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee",
          "calculation_engine_version": "atomic-engine-1.0.0",
          "parameter_version_id": "67000000-0000-4000-8000-000000000001",
          "parameter_checksum": "ATOMIC-PARAM-CHECKSUM",
          "validation_status": "valid",
          "source_input_version": 0,
          "input_snapshot": {},
          "line_items": [
            {
              "concept_code": "WEEKLY_SALARY",
              "description": "Weekly salary",
              "quantity": 1,
              "rate": 1000.00,
              "amount": 1000.00,
              "source_type": "calculation",
              "metadata": {"direction": "earning"}
            }
          ]
        }
      ]'::jsonb,
      'atomic-calculate-blocked-0004'
    ) ->> 'result'
  ),
  'committed',
  'a calculation with blockers can be published as a blocked draft'
);

select is(
  (
    select status
    from public.payroll_weeks
    where id = '63000000-0000-4000-8000-000000000004'
  ),
  'calculating'::public.payroll_week_status,
  'a blocked publication leaves its week in calculating status'
);

select throws_ok(
  $$
    select public.approve_payroll_calculation(
      '63000000-0000-4000-8000-000000000004',
      1,
      0,
      'atomic-approve-blocked-state-0004'
    )
  $$,
  '22023',
  'payroll_week_not_reconciling',
  'a blocked calculation cannot be approved from calculating status'
);

reset role;

-- Exercise the revision-level blocker guard itself. The normal public path
-- above stops at the week-state guard, so the privileged fixture repair is
-- deliberately limited to this one blocked week.
update public.payroll_weeks
set status = 'reconciling'
where id = '63000000-0000-4000-8000-000000000004';

set local role authenticated;
select set_config('request.jwt.claim.sub', '61000000-0000-4000-8000-000000000001', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"61000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);

select throws_ok(
  $$
    select public.approve_payroll_calculation(
      '63000000-0000-4000-8000-000000000004',
      1,
      0,
      'atomic-approve-blocked-revision-0004'
    )
  $$,
  '22023',
  'payroll_revision_blocked',
  'a revision carrying calculation blockers cannot be approved'
);

reset role;

select is(
  (
    select
      status = 'draft'
      and blocker_count = 1
      and jsonb_array_length(blockers) = 1
    from public.payroll_week_revisions
    where payroll_week_id = '63000000-0000-4000-8000-000000000004'
      and calculation_revision = 1
  ),
  true,
  'a blocked approval leaves the draft revision unchanged'
);

-- ---------------------------------------------------------------------------
-- Unresolved attendance day prevents approval
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '61000000-0000-4000-8000-000000000002', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"61000000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);

select is(
  (
    select public.atomic_test_publish_payroll_calculation_as_service(
      '61000000-0000-4000-8000-000000000002',
      '63000000-0000-4000-8000-000000000005',
      1,
      1,
      '67000000-0000-4000-8000-000000000001',
      'ATOMIC-PARAM-CHECKSUM',
      'atomic-engine-1.0.0',
      'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
      1000.00,
      0.00,
      1000.00,
      1,
      0,
      '[]'::jsonb,
      '[]'::jsonb,
      '{"varianceCount": 0}'::jsonb,
      '{"employeeCount": 1, "sourceInputVersion": 1}'::jsonb,
      '[
        {
          "employee_hr_id": "62000000-0000-4000-8000-000000000002",
          "currency": "MXN",
          "weekly_salary_snapshot": 1000.00,
          "earnings_total": 1000.00,
          "deductions_total": 0.00,
          "gross_total": 1000.00,
          "net_total": 1000.00,
          "calculation_input_hash": "ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff",
          "calculation_engine_version": "atomic-engine-1.0.0",
          "parameter_version_id": "67000000-0000-4000-8000-000000000001",
          "parameter_checksum": "ATOMIC-PARAM-CHECKSUM",
          "validation_status": "valid",
          "source_input_version": 1,
          "input_snapshot": {},
          "line_items": [
            {
              "concept_code": "WEEKLY_SALARY",
              "description": "Weekly salary",
              "quantity": 1,
              "rate": 1000.00,
              "amount": 1000.00,
              "source_type": "calculation",
              "metadata": {"direction": "earning"}
            }
          ]
        }
      ]'::jsonb,
      'atomic-calculate-unresolved-day-0005'
    ) ->> 'result'
  ),
  'committed',
  'a calculation can be published with its current unresolved-day source version'
);

select throws_ok(
  $$
    select public.approve_payroll_calculation(
      '63000000-0000-4000-8000-000000000005',
      1,
      1,
      'atomic-approve-unresolved-day-0005'
    )
  $$,
  '22023',
  'payroll_unresolved_days',
  'an unresolved attendance day prevents payroll approval'
);

reset role;

select is(
  (
    select status
    from public.payroll_week_revisions
    where payroll_week_id = '63000000-0000-4000-8000-000000000005'
      and calculation_revision = 1
  ),
  'draft'::text,
  'an unresolved-day approval failure leaves the revision draft'
);

-- ---------------------------------------------------------------------------
-- Pending monetary adjustment prevents approval
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '61000000-0000-4000-8000-000000000002', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"61000000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);

select is(
  (
    select public.atomic_test_publish_payroll_calculation_as_service(
      '61000000-0000-4000-8000-000000000002',
      '63000000-0000-4000-8000-000000000006',
      1,
      1,
      '67000000-0000-4000-8000-000000000001',
      'ATOMIC-PARAM-CHECKSUM',
      'atomic-engine-1.0.0',
      '1111111111111111111111111111111111111111111111111111111111111111',
      1000.00,
      0.00,
      1000.00,
      1,
      0,
      '[]'::jsonb,
      '[]'::jsonb,
      '{"varianceCount": 0}'::jsonb,
      '{"employeeCount": 1, "sourceInputVersion": 1}'::jsonb,
      '[
        {
          "employee_hr_id": "62000000-0000-4000-8000-000000000002",
          "currency": "MXN",
          "weekly_salary_snapshot": 1000.00,
          "earnings_total": 1000.00,
          "deductions_total": 0.00,
          "gross_total": 1000.00,
          "net_total": 1000.00,
          "calculation_input_hash": "1111111111111111111111111111111111111111111111111111111111111111",
          "calculation_engine_version": "atomic-engine-1.0.0",
          "parameter_version_id": "67000000-0000-4000-8000-000000000001",
          "parameter_checksum": "ATOMIC-PARAM-CHECKSUM",
          "validation_status": "valid",
          "source_input_version": 1,
          "input_snapshot": {},
          "line_items": [
            {
              "concept_code": "WEEKLY_SALARY",
              "description": "Weekly salary",
              "quantity": 1,
              "rate": 1000.00,
              "amount": 1000.00,
              "source_type": "calculation",
              "metadata": {"direction": "earning"}
            }
          ]
        }
      ]'::jsonb,
      'atomic-calculate-pending-adjustment-0006'
    ) ->> 'result'
  ),
  'committed',
  'a calculation can be published with its current pending-adjustment source version'
);

select throws_ok(
  $$
    select public.approve_payroll_calculation(
      '63000000-0000-4000-8000-000000000006',
      1,
      1,
      'atomic-approve-pending-adjustment-0006'
    )
  $$,
  '22023',
  'payroll_pending_adjustments',
  'a pending monetary adjustment prevents payroll approval'
);

reset role;

select is(
  (
    select status
    from public.payroll_week_revisions
    where payroll_week_id = '63000000-0000-4000-8000-000000000006'
      and calculation_revision = 1
  ),
  'draft'::text,
  'a pending-adjustment approval failure leaves the revision draft'
);

-- ---------------------------------------------------------------------------
-- Reconciliation variance prevents approval
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '61000000-0000-4000-8000-000000000002', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"61000000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);

select is(
  (
    select public.atomic_test_publish_payroll_calculation_as_service(
      '61000000-0000-4000-8000-000000000002',
      '63000000-0000-4000-8000-000000000007',
      1,
      0,
      '67000000-0000-4000-8000-000000000001',
      'ATOMIC-PARAM-CHECKSUM',
      'atomic-engine-1.0.0',
      '2222222222222222222222222222222222222222222222222222222222222222',
      1000.00,
      0.00,
      1000.00,
      1,
      0,
      '[]'::jsonb,
      '[]'::jsonb,
      '{"varianceCount": 1, "details": ["attendance total differs"]}'::jsonb,
      '{"employeeCount": 1, "sourceInputVersion": 0}'::jsonb,
      '[
        {
          "employee_hr_id": "62000000-0000-4000-8000-000000000002",
          "currency": "MXN",
          "weekly_salary_snapshot": 1000.00,
          "earnings_total": 1000.00,
          "deductions_total": 0.00,
          "gross_total": 1000.00,
          "net_total": 1000.00,
          "calculation_input_hash": "2222222222222222222222222222222222222222222222222222222222222222",
          "calculation_engine_version": "atomic-engine-1.0.0",
          "parameter_version_id": "67000000-0000-4000-8000-000000000001",
          "parameter_checksum": "ATOMIC-PARAM-CHECKSUM",
          "validation_status": "valid",
          "source_input_version": 0,
          "input_snapshot": {},
          "line_items": [
            {
              "concept_code": "WEEKLY_SALARY",
              "description": "Weekly salary",
              "quantity": 1,
              "rate": 1000.00,
              "amount": 1000.00,
              "source_type": "calculation",
              "metadata": {"direction": "earning"}
            }
          ]
        }
      ]'::jsonb,
      'atomic-calculate-reconciliation-variance-0007'
    ) ->> 'result'
  ),
  'committed',
  'a calculation with reconciliation variance can be published as a draft'
);

select throws_ok(
  $$
    select public.approve_payroll_calculation(
      '63000000-0000-4000-8000-000000000007',
      1,
      0,
      'atomic-approve-reconciliation-variance-0007'
    )
  $$,
  '22023',
  'payroll_reconciliation_variance',
  'a reconciliation variance prevents payroll approval'
);

reset role;

select is(
  (
    select status
    from public.payroll_week_revisions
    where payroll_week_id = '63000000-0000-4000-8000-000000000007'
      and calculation_revision = 1
  ),
  'draft'::text,
  'a reconciliation-variance approval failure leaves the revision draft'
);

-- ---------------------------------------------------------------------------
-- Approval transition, idempotent replay, and approval request conflict
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '61000000-0000-4000-8000-000000000002', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"61000000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);

select is(
  (
    select public.approve_payroll_calculation(
      '63000000-0000-4000-8000-000000000001',
      1,
      0,
      'atomic-approve-admin-published-0001'
    ) ->> 'result'
  ),
  'committed',
  'an authenticated RH can approve a current reconciling calculation'
);

select is(
  (
    select status
    from public.payroll_week_revisions
    where payroll_week_id = '63000000-0000-4000-8000-000000000001'
      and calculation_revision = 1
  ),
  'approved'::text,
  'a successful approval transitions the revision to approved'
);

select is(
  (
    select
      approved_by = '61000000-0000-4000-8000-000000000002'
      and approved_at is not null
    from public.payroll_week_revisions
    where payroll_week_id = '63000000-0000-4000-8000-000000000001'
      and calculation_revision = 1
  ),
  true,
  'a successful approval records its actor and approval timestamp'
);

select is(
  (
    select status
    from public.payroll_weeks
    where id = '63000000-0000-4000-8000-000000000001'
  ),
  'ready_for_approval'::public.payroll_week_status,
  'a successful approval transitions the week to ready_for_approval'
);

select is(
  (
    select
      approved_revision = 1
      and approved_input_hash = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
      and approved_parameter_version_id = '67000000-0000-4000-8000-000000000001'
      and approved_by = '61000000-0000-4000-8000-000000000002'
      and approved_at is not null
    from public.payroll_weeks
    where id = '63000000-0000-4000-8000-000000000001'
  ),
  true,
  'a successful approval attaches the complete approval identity to the week'
);

select is(
  (
    select public.approve_payroll_calculation(
      '63000000-0000-4000-8000-000000000001',
      1,
      0,
      'atomic-approve-admin-published-0001'
    ) ->> 'result'
  ),
  'already_committed',
  'replaying the same approval request is idempotent'
);

select is(
  (
    select count(*)
    from public.payroll_idempotency_requests
    where request_key = 'atomic-approve-admin-published-0001'
      and operation = 'approve'
  ),
  1::bigint,
  'an approval replay retains exactly one idempotency record'
);

select is(
  (
    select count(*)
    from public.audit_logs
    where action = 'payroll_week.approved'
      and entity_table = 'payroll_weeks'
      and entity_id = '63000000-0000-4000-8000-000000000001'
  ),
  1::bigint,
  'an approval replay does not duplicate the approval audit log'
);

select throws_ok(
  $$
    select public.approve_payroll_calculation(
      '63000000-0000-4000-8000-000000000001',
      2,
      0,
      'atomic-approve-admin-published-0001'
    )
  $$,
  '22023',
  'payroll_approve_request_conflict',
  'reusing an approval key with a different payload is rejected'
);

reset role;

select is(
  (
    select count(*)
    from public.payroll_week_revisions
    where payroll_week_id = '63000000-0000-4000-8000-000000000001'
      and status = 'approved'
  ),
  1::bigint,
  'an approval request-key conflict creates no additional approved revision'
);

-- ---------------------------------------------------------------------------
-- Snapshot diagnostics are attached from the approved revision
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '61000000-0000-4000-8000-000000000001', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"61000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);

select is(
  (
    select public.close_payroll_week(
      '63000000-0000-4000-8000-000000000001',
      1,
      0,
      'atomic-close-diagnostics-0001'
    ) ->> 'result'
  ),
  'committed',
  'an approved payroll week can be closed to persist its snapshot'
);

reset role;

select is(
  (
    select count(*)
    from public.payroll_snapshots
    where payroll_week_id = '63000000-0000-4000-8000-000000000001'
      and calculation_revision = 1
  ),
  1::bigint,
  'a successful close creates exactly one immutable snapshot'
);

select is(
  (
    select snapshot.revision_blockers = revision.blockers
    from public.payroll_snapshots snapshot
    join public.payroll_week_revisions revision
      on revision.payroll_week_id = snapshot.payroll_week_id
     and revision.calculation_revision = snapshot.calculation_revision
    where snapshot.payroll_week_id = '63000000-0000-4000-8000-000000000001'
      and snapshot.calculation_revision = 1
  ),
  true,
  'the snapshot attaches the approved revision blockers'
);

select is(
  (
    select snapshot.revision_warnings = revision.warnings
    from public.payroll_snapshots snapshot
    join public.payroll_week_revisions revision
      on revision.payroll_week_id = snapshot.payroll_week_id
     and revision.calculation_revision = snapshot.calculation_revision
    where snapshot.payroll_week_id = '63000000-0000-4000-8000-000000000001'
      and snapshot.calculation_revision = 1
  ),
  true,
  'the snapshot attaches the approved revision warnings'
);

select is(
  (
    select snapshot.reconciliation = revision.reconciliation
    from public.payroll_snapshots snapshot
    join public.payroll_week_revisions revision
      on revision.payroll_week_id = snapshot.payroll_week_id
     and revision.calculation_revision = snapshot.calculation_revision
    where snapshot.payroll_week_id = '63000000-0000-4000-8000-000000000001'
      and snapshot.calculation_revision = 1
  ),
  true,
  'the snapshot attaches the approved revision reconciliation'
);

select is(
  (
    select snapshot.input_summary = revision.input_summary
    from public.payroll_snapshots snapshot
    join public.payroll_week_revisions revision
      on revision.payroll_week_id = snapshot.payroll_week_id
     and revision.calculation_revision = snapshot.calculation_revision
    where snapshot.payroll_week_id = '63000000-0000-4000-8000-000000000001'
      and snapshot.calculation_revision = 1
  ),
  true,
  'the snapshot attaches the approved revision input summary'
);

-- ---------------------------------------------------------------------------
-- Provisional parameter set cannot close a payroll week
-- ---------------------------------------------------------------------------
select throws_ok(
  $$
    update public.payroll_weeks
    set status = 'closed'
    where id = '63000000-0000-4000-8000-000000000008'
  $$,
  '22023',
  'payroll_parameter_provisional',
  'a payroll week cannot close with a provisional parameter set'
);

select is(
  (
    select status
    from public.payroll_weeks
    where id = '63000000-0000-4000-8000-000000000008'
  ),
  'draft'::public.payroll_week_status,
  'the provisional close guard leaves the payroll week open'
);

-- ---------------------------------------------------------------------------
-- Labor term and employment-state changes invalidate open payroll weeks
-- ---------------------------------------------------------------------------
select is(
  (
    select
      source_input_version = 1
      and stale_at is not null
    from public.payroll_weeks
    where id = '63000000-0000-4000-8000-000000000009'
  ),
  true,
  'an attendance source change initially invalidates the labor-invalidation week'
);

insert into public.employee_hr_terms (
  id,
  employee_hr_id,
  effective_from,
  effective_to,
  job_title,
  weekly_salary,
  salary_basis,
  shift_hours_per_day,
  created_by
)
values (
  '66000000-0000-4000-8000-000000000001',
  '62000000-0000-4000-8000-000000000001',
  '2028-03-01',
  '2028-03-07',
  'Payroll Analyst',
  1200.00,
  'weekly',
  8,
  '61000000-0000-4000-8000-000000000001'
);

select is(
  (
    select
      source_input_version = 2
      and stale_at is not null
      and stale_reason = 'Cambió una condición laboral aplicable al periodo.'
    from public.payroll_weeks
    where id = '63000000-0000-4000-8000-000000000009'
  ),
  true,
  'inserting an overlapping labor term invalidates the affected payroll week'
);

update public.employee_hr_terms
set weekly_salary = 1250.00
where id = '66000000-0000-4000-8000-000000000001';

select is(
  (
    select
      source_input_version = 3
      and stale_at is not null
    from public.payroll_weeks
    where id = '63000000-0000-4000-8000-000000000009'
  ),
  true,
  'updating a labor term invalidates the affected payroll week again'
);

update public.employee_hr
set employment_status = 'inactive'
where id = '62000000-0000-4000-8000-000000000001';

select is(
  (
    select
      source_input_version = 4
      and stale_at is not null
      and stale_reason = 'Cambió el estado o las condiciones laborales de un empleado.'
    from public.payroll_weeks
    where id = '63000000-0000-4000-8000-000000000009'
  ),
  true,
  'changing employment state invalidates the affected payroll week'
);

reset role;
select * from finish();
rollback;
