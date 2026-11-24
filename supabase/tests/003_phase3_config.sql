begin;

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
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'authenticated',
    'authenticated',
    'config-admin@example.test',
    'test-only',
    now(),
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'authenticated',
    'authenticated',
    'config-supervisor@example.test',
    'test-only',
    now(),
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'authenticated',
    'authenticated',
    'config-employee-one@example.test',
    'test-only',
    now(),
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    'authenticated',
    'authenticated',
    'config-employee-two@example.test',
    'test-only',
    now(),
    now(),
    now()
  );

insert into public.profiles (id, full_name, role, active, must_change_password)
values
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'Config Admin',
    'admin',
    true,
    false
  ),
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'Config Supervisor',
    'supervisor',
    true,
    false
  ),
  (
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'Config Employee One',
    'employee',
    true,
    false
  ),
  (
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    'Config Employee Two',
    'employee',
    true,
    false
  );

insert into public.work_sites (id, name, lat, lng, radius_m)
values
  (
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    'Config Site A',
    29.0729,
    -110.9559,
    80
  ),
  (
    'ffffffff-ffff-4fff-8fff-ffffffffffff',
    'Config Site B',
    29.0740,
    -110.9540,
    80
  );

insert into public.employee_sites (employee_id, site_id)
values (
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
);

select plan(9);

select throws_ok(
  $$
    insert into public.schedules
      (employee_id, weekday, site_id, start_time, end_time, grace_minutes)
    values
      (
        'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        1,
        'ffffffff-ffff-4fff-8fff-ffffffffffff',
        '08:00',
        '17:00',
        10
      )
  $$,
  '23514',
  'schedule_site_not_assigned',
  'a schedule cannot use a site that is not assigned to the employee'
);

insert into public.schedules
  (employee_id, weekday, site_id, start_time, end_time, grace_minutes)
values
  (
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    1,
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    '08:00',
    '17:00',
    10
  );

select pass('a schedule can use an assigned site');

select throws_ok(
  $$
    delete from public.employee_sites
    where employee_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
      and site_id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
  $$,
  '23503',
  'employee_site_in_use_by_schedule',
  'an employee-site link in use by a schedule cannot be removed'
);

select throws_ok(
  $$
    insert into public.supervisor_assignments
      (supervisor_id, employee_id, active_from)
    values
      (
        'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
        'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        current_date
      )
  $$,
  '23514',
  'supervisor_invalid',
  'only an active supervisor can receive an assignment'
);

insert into public.supervisor_assignments
  (supervisor_id, employee_id, active_from)
values
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    current_date
  );

select pass('an active supervisor can be assigned an active employee');

select throws_ok(
  $$
    insert into public.supervisor_assignments
      (supervisor_id, employee_id, active_from)
    values
      (
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        current_date
      )
  $$,
  '23505',
  null,
  'duplicate open assignments are rejected'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  true
);
select set_config(
  'request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}',
  true
);

select public.set_employee_sites(
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  array[
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    'ffffffff-ffff-4fff-8fff-ffffffffffff'
  ]::uuid[]
);

select is(
  (
    select count(*)
    from public.employee_sites
    where employee_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
  ),
  2::bigint,
  'set_employee_sites adds the requested sites without removing linked ones'
);

update public.work_sites
set active = false
where id = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

select throws_ok(
  $$
    select public.set_employee_sites(
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      array['ffffffff-ffff-4fff-8fff-ffffffffffff']::uuid[]
    )
  $$,
  '23503',
  'site_invalid',
  'an inactive site cannot be assigned'
);

reset role;

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  true
);
select set_config(
  'request.jwt.claims',
  '{"sub":"cccccccc-cccc-4ccc-8ccc-cccccccccccc","role":"authenticated"}',
  true
);

select throws_ok(
  $$
    select public.set_employee_sites(
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      array['eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee']::uuid[]
    )
  $$,
  '42501',
  'not_authorized',
  'an employee cannot replace site assignments'
);

reset role;

select * from finish();

rollback;
