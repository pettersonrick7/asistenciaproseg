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
    'admin-one@example.test',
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
    'admin-two@example.test',
    'test-only',
    now(),
    now(),
    now()
  );

insert into public.profiles (id, full_name, role, active, must_change_password)
values
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'Admin One',
    'admin',
    true,
    false
  ),
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'Admin Two',
    'admin',
    true,
    false
  );

select plan(3);

update public.profiles
set active = false
where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

select is(
  (
    select count(*)
    from public.profiles
    where role = 'admin' and active = true
  ),
  1::bigint,
  'one active administrator remains'
);

select throws_ok(
  $$ update public.profiles set active = false where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$,
  '23514',
  'last_active_admin',
  'the last active administrator cannot be deactivated'
);

select throws_ok(
  $$ update public.profiles set role = 'rh' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$,
  '23514',
  'last_active_admin',
  'the last active administrator cannot be demoted'
);

select * from finish();

rollback;
