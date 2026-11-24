-- Server-side device binding with collision-safe token generation.
--
-- bind_device consumes the enrollment code before checking for an existing
-- active device, so a token-hash collision can burn the code. This additive
-- helper generates and checks the token before consuming the code.

create or replace function public.bind_device_safe(
  p_enrollment_code text,
  p_label text default null,
  p_user_agent text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code public.device_enrollment_codes%rowtype;
  v_device_id uuid;
  v_employee_id uuid;
  v_candidate text;
  v_attempt integer;
begin
  if v_uid is null then
    return jsonb_build_object('result', 'inactive');
  end if;

  select * into v_code
    from public.device_enrollment_codes
   where code_hash = public.hash_secret(p_enrollment_code)
     and used_at is null
     and expires_at > now()
   limit 1;

  if v_code.id is null then
    return jsonb_build_object('result', 'invalid_code');
  end if;

  v_employee_id := v_code.employee_id;

  if not exists (
    select 1
      from public.profiles
     where id = v_employee_id
       and role = 'employee'
       and active = true
  ) then
    return jsonb_build_object('result', 'employee_inactive');
  end if;

  if exists (
    select 1
      from public.devices
     where employee_id = v_employee_id
       and revoked_at is null
  ) then
    return jsonb_build_object('result', 'device_active');
  end if;

  for v_attempt in 1..5 loop
    v_candidate := replace(gen_random_uuid()::text, '-', '') ||
                   replace(gen_random_uuid()::text, '-', '');

    if exists (
      select 1
        from public.devices
       where token_hash = public.hash_secret(v_candidate)
    ) then
      continue;
    end if;

    begin
      insert into public.devices (
        employee_id, token_hash, label, user_agent
      ) values (
        v_employee_id,
        public.hash_secret(v_candidate),
        nullif(trim(coalesce(p_label, '')), ''),
        left(p_user_agent, 300)
      )
      returning id into v_device_id;
    exception when unique_violation then
      continue;
    end;

    update public.device_enrollment_codes
       set used_at = now()
     where id = v_code.id
       and used_at is null;

    return jsonb_build_object(
      'result', 'ok',
      'device_id', v_device_id,
      'employee_id', v_employee_id,
      'device_token', v_candidate
    );
  end loop;

  return jsonb_build_object('result', 'token_collision');
end;
$$;

revoke all on function public.bind_device_safe(text, text, text) from public, anon;
grant execute on function public.bind_device_safe(text, text, text) to authenticated, service_role;

comment on function public.bind_device_safe(text, text, text) is
  'Collision-safe device binding; generates and returns the device secret.';
