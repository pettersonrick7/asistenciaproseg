begin;

-- Setup: create test users
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'authenticated', 'authenticated', 'admin@test.com', 'test', now(), now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'authenticated', 'authenticated', 'rh@test.com', 'test', now(), now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'authenticated', 'authenticated', 'supervisor@test.com', 'test', now(), now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'authenticated', 'authenticated', 'employee@test.com', 'test', now(), now(), now());

insert into public.profiles (id, full_name, role, active, must_change_password)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Admin User', 'admin', true, false),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'RH User', 'rh', true, false),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'Supervisor User', 'supervisor', true, false),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'Employee User', 'employee', true, false);

-- Create an employee_hr record
insert into public.employee_hr (id, profile_id, employee_code, full_name, employment_status, hire_date, weekly_salary, shift_hours_per_day, created_by)
values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'EMP-TEST', 'Employee User', 'active', '2025-01-01', 1000.00, 8, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

-- Create a payroll week
insert into public.payroll_weeks (id, period_start, period_end, status)
values ('ffffffff-ffff-4fff-8fff-ffffffffffff', '2026-01-05', '2026-01-11', 'draft');

select plan(8);

-- Test: Supervisor cannot read employee_hr
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-cccc-4ccc-8ccc-cccccccccccc","role":"authenticated"}', true);

select is(
  (select count(*) from public.employee_hr),
  0::bigint,
  'Supervisor cannot read employee_hr'
);

-- Test: Employee cannot read employee_hr
select set_config('request.jwt.claims', '{"sub":"dddddddd-dddd-4ddd-8ddd-dddddddddddd","role":"authenticated"}', true);

select is(
  (select count(*) from public.employee_hr),
  0::bigint,
  'Employee cannot read employee_hr'
);

-- Test: RH can read employee_hr
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}', true);

select is(
  (select count(*) from public.employee_hr),
  1::bigint,
  'RH can read employee_hr'
);

-- Test: Admin can read employee_hr
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}', true);

select is(
  (select count(*) from public.employee_hr),
  1::bigint,
  'Admin can read employee_hr'
);

-- Test: Supervisor cannot read payroll_weeks
select set_config('request.jwt.claims', '{"sub":"cccccccc-cccc-4ccc-8ccc-cccccccccccc","role":"authenticated"}', true);

select is(
  (select count(*) from public.payroll_weeks),
  0::bigint,
  'Supervisor cannot read payroll_weeks'
);

-- Test: Employee cannot read payroll_weeks
select set_config('request.jwt.claims', '{"sub":"dddddddd-dddd-4ddd-8ddd-dddddddddddd","role":"authenticated"}', true);

select is(
  (select count(*) from public.payroll_weeks),
  0::bigint,
  'Employee cannot read payroll_weeks'
);

-- Test: RH can read payroll_weeks
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}', true);

select is(
  (select count(*) from public.payroll_weeks),
  1::bigint,
  'RH can read payroll_weeks'
);

-- Test: Anonymous cannot read payroll tables
set local role anon;
select set_config('request.jwt.claims', '', true);

select throws_ok(
  'select count(*) from public.employee_hr',
  '42501',
  null,
  'Anonymous cannot read employee_hr'
);

reset role;
select finish();
rollback;