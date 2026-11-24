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
    '11111111-1111-4111-8111-111111111111',
    'authenticated',
    'authenticated',
    'employee-one@example.test',
    'test-only',
    now(),
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '22222222-2222-4222-8222-222222222222',
    'authenticated',
    'authenticated',
    'employee-two@example.test',
    'test-only',
    now(),
    now(),
    now()
  );

insert into public.profiles (id, full_name, role, active, must_change_password)
values
  (
    '11111111-1111-4111-8111-111111111111',
    'Employee One',
    'employee',
    true,
    false
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    'Employee Two',
    'employee',
    true,
    false
  );

select plan(8);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '11111111-1111-4111-8111-111111111111',
  true
);
select set_config(
  'request.jwt.claims',
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}',
  true
);

select is(
  (select count(*) from public.profiles where id = '11111111-1111-4111-8111-111111111111'),
  1::bigint,
  'Employee one can read their own profile'
);

select is(
  (select count(*) from public.profiles where id = '22222222-2222-4222-8222-222222222222'),
  0::bigint,
  'Employee one cannot read employee two'
);

update public.profiles
set full_name = 'Unauthorized Change'
where id = '22222222-2222-4222-8222-222222222222';

reset role;

select is(
  (select full_name from public.profiles where id = '22222222-2222-4222-8222-222222222222'),
  'Employee Two',
  'Employee one cannot modify employee two'
);

set local role authenticated;

update public.profiles
set role = 'admin'
where id = '11111111-1111-4111-8111-111111111111';

reset role;

select is(
  (select role from public.profiles where id = '11111111-1111-4111-8111-111111111111'),
  'employee'::public.app_role,
  'Employee one cannot elevate their own role'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '22222222-2222-4222-8222-222222222222',
  true
);
select set_config(
  'request.jwt.claims',
  '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}',
  true
);

select is(
  (select count(*) from public.profiles where id = '22222222-2222-4222-8222-222222222222'),
  1::bigint,
  'Employee two can read their own profile'
);

select is(
  (select count(*) from public.profiles where id = '11111111-1111-4111-8111-111111111111'),
  0::bigint,
  'Employee two cannot read employee one'
);

update public.profiles
set full_name = 'Unauthorized Change'
where id = '11111111-1111-4111-8111-111111111111';

reset role;

select is(
  (select full_name from public.profiles where id = '11111111-1111-4111-8111-111111111111'),
  'Employee One',
  'Employee two cannot modify employee one'
);

set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', '', true);

select throws_ok(
  'select count(*) from public.profiles',
  '42501',
  'Anonymous users cannot read profiles'
);

reset role;

select finish();
rollback;
