begin;

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
)
values
  ('00000000-0000-0000-0000-000000000000', '81000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'hold-admin@example.test', 'test-only', now(), now(), now()),
  ('00000000-0000-0000-0000-000000000000', '81000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'hold-employee@example.test', 'test-only', now(), now(), now());

insert into public.profiles (id, full_name, role, active, must_change_password)
values
  ('81000000-0000-4000-8000-000000000001', 'Hold Admin', 'admin', true, false),
  ('81000000-0000-4000-8000-000000000002', 'Hold Employee', 'employee', true, false);

insert into public.employee_hr (
  id, profile_id, employee_code, full_name, employment_status, hire_date,
  weekly_salary, shift_hours_per_day, created_by
)
values (
  '82000000-0000-4000-8000-000000000001',
  '81000000-0000-4000-8000-000000000002',
  'HOLD-EMP-001',
  'Hold Employee',
  'active',
  '2030-01-01',
  1000.00,
  8,
  '81000000-0000-4000-8000-000000000001'
);

insert into public.payroll_weeks (id, period_start, period_end, status)
values
  ('83000000-0000-4000-8000-000000000001', '2030-01-07', '2030-01-13', 'draft'),
  ('83000000-0000-4000-8000-000000000002', '2030-01-14', '2030-01-20', 'closed');

select plan(7);

select is(
  has_table_privilege('authenticated', 'public.payroll_week_holds', 'SELECT'),
  true,
  'authenticated can read payroll holds through RLS'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '81000000-0000-4000-8000-000000000002', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"81000000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);

select throws_ok(
  $$
    insert into public.payroll_week_holds (
      payroll_week_id, employee_hr_id, reason, created_by
    )
    values (
      '83000000-0000-4000-8000-000000000001',
      '82000000-0000-4000-8000-000000000001',
      'Bloqueo de prueba',
      '81000000-0000-4000-8000-000000000002'
    )
  $$,
  '42501',
  null,
  'an employee cannot insert a payroll hold'
);

reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '81000000-0000-4000-8000-000000000001', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"81000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);

insert into public.payroll_week_holds (
  payroll_week_id, employee_hr_id, reason, created_by
)
values (
  '83000000-0000-4000-8000-000000000001',
  '82000000-0000-4000-8000-000000000001',
  'Bloqueo de prueba',
  '81000000-0000-4000-8000-000000000001'
);

select is(
  (
    select count(*)
    from public.payroll_week_holds
    where payroll_week_id = '83000000-0000-4000-8000-000000000001'
  ),
  1::bigint,
  'an admin can insert an open-week payroll hold'
);

select throws_ok(
  $$
    insert into public.payroll_week_holds (
      payroll_week_id, employee_hr_id, reason, created_by
    )
    values (
      '83000000-0000-4000-8000-000000000002',
      '82000000-0000-4000-8000-000000000001',
      'Bloqueo de prueba',
      '81000000-0000-4000-8000-000000000001'
    )
  $$,
  '55000',
  'payroll_week_closed',
  'a closed week rejects payroll holds'
);

delete from public.payroll_week_holds
where payroll_week_id = '83000000-0000-4000-8000-000000000001';

select is(
  (
    select count(*)
    from public.payroll_week_holds
    where payroll_week_id = '83000000-0000-4000-8000-000000000001'
  ),
  0::bigint,
  'an admin can delete an open-week payroll hold'
);

select throws_ok(
  $$
    delete from public.payroll_week_holds
    where payroll_week_id = '83000000-0000-4000-8000-000000000002'
  $$,
  '55000',
  'payroll_week_closed',
  'a closed week rejects payroll hold deletion'
);

select is(
  has_table_privilege('authenticated', 'public.payroll_week_holds', 'UPDATE'),
  false,
  'authenticated cannot update payroll holds'
);

reset role;
select * from finish();
rollback;
