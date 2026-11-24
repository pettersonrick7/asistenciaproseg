-- Phase 4: vinculación de dispositivo y motor de asistencia.
--
-- Todos los parámetros sensibles se derivan dentro de la función PostgreSQL.
-- El navegador nunca envía employee_id, server_time, work_date, site_id,
-- distance_m, lat/lng de confianza ni el resultado como autoridad.

-- Hash SHA-256 hex para códigos de vinculación y secretos de dispositivo.
create or replace function public.hash_secret(p_secret text)
returns text
language sql
immutable
security invoker
set search_path = ''
as $$
  select encode(extensions.digest(p_secret, 'sha256'), 'hex');
$$;

revoke all on function public.hash_secret(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Registro de intento rechazado (append-only, auditoría)
-- ---------------------------------------------------------------------------
create or replace function public.record_rejected_attempt(
  p_employee_id uuid,
  p_work_date date,
  p_kind public.attendance_kind,
  p_reason text,
  p_idempotency_key uuid,
  p_lat double precision default null,
  p_lng double precision default null,
  p_accuracy_m double precision default null,
  p_device_id uuid default null,
  p_site_id uuid default null,
  p_distance_m double precision default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.attendance_events (
    employee_id, work_date, kind, result, server_time,
    site_id, device_id, lat, lng, accuracy_m, distance_m,
    reason, idempotency_key
  ) values (
    p_employee_id, p_work_date, p_kind, 'rejected', now(),
    p_site_id, p_device_id, p_lat, p_lng, p_accuracy_m, p_distance_m,
    p_reason, p_idempotency_key
  );
$$;

revoke all on function public.record_rejected_attempt(
  uuid, date, public.attendance_kind, text, uuid,
  double precision, double precision, double precision,
  uuid, uuid, double precision
) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- bind_device: vincula un dispositivo usando un código temporal de un solo uso.
-- ---------------------------------------------------------------------------
create or replace function public.bind_device(
  p_enrollment_code text,
  p_device_token text,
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
begin
  if v_uid is null then
    return jsonb_build_object('result', 'inactive');
  end if;

  if p_device_token is null or char_length(trim(p_device_token)) < 32 then
    return jsonb_build_object('result', 'invalid_token');
  end if;

  -- Consumir el código de forma atómica: solo una petición gana.
  update public.device_enrollment_codes
     set used_at = now()
   where code_hash = public.hash_secret(p_enrollment_code)
     and used_at is null
     and expires_at > now()
  returning * into v_code;

  if v_code.id is null then
    return jsonb_build_object('result', 'invalid_code');
  end if;

  if not exists (
    select 1
      from public.profiles
     where id = v_code.employee_id
       and role = 'employee'
       and active = true
  ) then
    return jsonb_build_object('result', 'employee_inactive');
  end if;

  -- Un solo dispositivo activo por empleado.
  if exists (
    select 1
      from public.devices
     where employee_id = v_code.employee_id
       and revoked_at is null
  ) then
    return jsonb_build_object('result', 'device_active');
  end if;

  insert into public.devices (employee_id, token_hash, label, user_agent)
  values (
    v_code.employee_id,
    public.hash_secret(p_device_token),
    nullif(trim(coalesce(p_label, '')), ''),
    left(p_user_agent, 300)
  )
  returning id into v_device_id;

  return jsonb_build_object(
    'result', 'ok',
    'device_id', v_device_id,
    'employee_id', v_code.employee_id
  );
end;
$$;

revoke all on function public.bind_device(text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.bind_device(text, text, text, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- revoke_device: revocación administrativa de dispositivo (reset).
-- ---------------------------------------------------------------------------
create or replace function public.revoke_device(p_device_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_device public.devices%rowtype;
begin
  if not public.has_role(array['admin', 'rh']::public.app_role[]) then
    return jsonb_build_object('result', 'not_authorized');
  end if;

  select * into v_device
    from public.devices
   where id = p_device_id;

  if v_device.id is null then
    return jsonb_build_object('result', 'device_not_found');
  end if;

  if v_device.revoked_at is not null then
    return jsonb_build_object('result', 'ok', 'revoked_at', v_device.revoked_at);
  end if;

  update public.devices
     set revoked_at = now(),
         revoked_by = v_uid
   where id = v_device.id;

  insert into public.audit_logs (actor_id, action, entity_table, entity_id, before_data, after_data)
  values (
    v_uid,
    'device.revoked',
    'devices',
    v_device.id,
    jsonb_build_object('employee_id', v_device.employee_id, 'revoked_at', null),
    jsonb_build_object('employee_id', v_device.employee_id, 'revoked_at', now())
  );

  return jsonb_build_object('result', 'ok');
end;
$$;

revoke all on function public.revoke_device(uuid) from public, anon, authenticated;
grant execute on function public.revoke_device(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- register_attendance: acepta o rechaza una entrada/salida de forma atómica.
-- ---------------------------------------------------------------------------
create or replace function public.register_attendance(
  p_kind public.attendance_kind,
  p_lat double precision,
  p_lng double precision,
  p_accuracy_m double precision,
  p_device_token text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_local timestamptz := now();
  v_work_date date := (now() at time zone 'America/Hermosillo')::date;
  v_weekday smallint := extract(dow from now() at time zone 'America/Hermosillo')::smallint;
  v_site_id uuid;
  v_site public.work_sites%rowtype;
  v_distance_m double precision;
  v_result public.attendance_result := 'rejected';
  v_reason text;
  v_rejected boolean := true;
  v_device public.devices%rowtype;
  v_exception public.schedule_exceptions%rowtype;
  v_schedule public.schedules%rowtype;
  v_holiday public.holidays%rowtype;
  v_profile public.profiles%rowtype;
  v_server_time timestamptz;
  v_late_minutes integer := 0;
begin
  -- 1. Identidad y perfil activo
  if v_uid is null then
    return jsonb_build_object('result', 'inactive');
  end if;

  select * into v_profile
    from public.profiles
   where id = v_uid
   for update;

  if not v_profile.active or v_profile.role <> 'employee' then
    return jsonb_build_object('result', 'inactive');
  end if;

  -- 2. Idempotencia: reconocer petición ya procesada
  if exists (
    select 1
      from public.attendance_events
     where employee_id = v_profile.id
       and idempotency_key = p_idempotency_key
  ) then
    return jsonb_build_object(
      'result', 'request_replayed',
      'work_date', v_work_date
    );
  end if;

  -- 3. Coordenadas no nulas y rangos válidos
  if p_lat is null or p_lng is null then
    v_reason := 'No se recibió una ubicación válida.';
    perform public.record_rejected_attempt(
      v_profile.id, v_work_date, p_kind, v_reason, p_idempotency_key,
      p_lat, p_lng, p_accuracy_m
    );
    return jsonb_build_object('result', 'invalid_coordinates', 'work_date', v_work_date);
  end if;

  if p_lat < -90 or p_lat > 90 or p_lng < -180 or p_lng > 180 then
    v_reason := 'Coordenadas fuera de rango válido.';
    perform public.record_rejected_attempt(
      v_profile.id, v_work_date, p_kind, v_reason, p_idempotency_key,
      p_lat, p_lng, p_accuracy_m
    );
    return jsonb_build_object('result', 'invalid_coordinates', 'work_date', v_work_date);
  end if;

  -- 4. Dispositivo activo y token coincidente
  select * into v_device
    from public.devices
   where employee_id = v_profile.id
     and revoked_at is null;

  if not found then
    v_reason := 'Este dispositivo no está vinculado a tu cuenta.';
    perform public.record_rejected_attempt(
      v_profile.id, v_work_date, p_kind, v_reason, p_idempotency_key,
      p_lat, p_lng, p_accuracy_m
    );
    return jsonb_build_object('result', 'no_device', 'work_date', v_work_date);
  end if;

  if v_device.token_hash <> public.hash_secret(p_device_token) then
    v_reason := 'El dispositivo no coincide con el vinculado.';
    perform public.record_rejected_attempt(
      v_profile.id, v_work_date, p_kind, v_reason, p_idempotency_key,
      p_lat, p_lng, p_accuracy_m, v_device.id
    );
    return jsonb_build_object('result', 'device_mismatch', 'work_date', v_work_date);
  end if;

  -- 5. Precisión GPS: filtro independiente de calidad, no se descuenta al radio.
  if p_accuracy_m is null or p_accuracy_m > 50 then
    v_reason := 'La ubicación es imprecisa. Intenta de nuevo en un lugar abierto.';
    perform public.record_rejected_attempt(
      v_profile.id, v_work_date, p_kind, v_reason, p_idempotency_key,
      p_lat, p_lng, p_accuracy_m, v_device.id
    );
    return jsonb_build_object('result', 'low_accuracy', 'work_date', v_work_date);
  end if;

  -- 6. Resolver turno aplicable usando zona operativa y calendario.
  select * into v_holiday
    from public.holidays
   where date = v_work_date
   limit 1;

  if found then
    v_reason := 'Hoy es día de descanso o feriado.';
    perform public.record_rejected_attempt(
      v_profile.id, v_work_date, p_kind, v_reason, p_idempotency_key,
      p_lat, p_lng, p_accuracy_m, v_device.id
    );
    return jsonb_build_object('result', 'day_off', 'work_date', v_work_date);
  end if;

  select * into v_exception
    from public.schedule_exceptions
   where employee_id = v_profile.id
     and work_date = v_work_date
     and kind = 'day_off'
   limit 1;

  if found then
    v_reason := 'Hoy es día de descanso o feriado.';
    perform public.record_rejected_attempt(
      v_profile.id, v_work_date, p_kind, v_reason, p_idempotency_key,
      p_lat, p_lng, p_accuracy_m, v_device.id
    );
    return jsonb_build_object('result', 'day_off', 'work_date', v_work_date);
  end if;

  select * into v_exception
    from public.schedule_exceptions
   where employee_id = v_profile.id
     and work_date = v_work_date
     and kind = 'override'
   limit 1;

  if found then
    v_site_id := v_exception.site_id;
  else
    select * into v_schedule
      from public.schedules
     where employee_id = v_profile.id
       and weekday = v_weekday
     limit 1;

    if not found then
      v_reason := 'No hay un turno aplicable para hoy.';
      perform public.record_rejected_attempt(
        v_profile.id, v_work_date, p_kind, v_reason, p_idempotency_key,
        p_lat, p_lng, p_accuracy_m, v_device.id
      );
      return jsonb_build_object('result', 'no_scheduled_shift', 'work_date', v_work_date);
    end if;

    v_site_id := v_schedule.site_id;
  end if;

  -- 7. Verificar estación asignada al empleado (prevenir huérfanos).
  if not exists (
    select 1
      from public.employee_sites
     where employee_id = v_profile.id
       and site_id = v_site_id
  ) then
    v_reason := 'No estás asignado a la estación del turno.';
    perform public.record_rejected_attempt(
      v_profile.id, v_work_date, p_kind, v_reason, p_idempotency_key,
      p_lat, p_lng, p_accuracy_m, v_device.id
    );
    return jsonb_build_object('result', 'site_not_assigned', 'work_date', v_work_date);
  end if;

  -- 8. Calcular distancia con PostGIS (geografía, metros), sin restar precisión GPS.
  select * into v_site
    from public.work_sites
   where id = v_site_id;

  v_distance_m := extensions.st_distance(
    v_site.location::extensions.geography,
    extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography
  );

  if v_distance_m > v_site.radius_m then
    v_reason := 'Estás fuera del radio permitido de la estación.';
    perform public.record_rejected_attempt(
      v_profile.id, v_work_date, p_kind, v_reason, p_idempotency_key,
      p_lat, p_lng, p_accuracy_m, v_device.id, v_site.id, v_distance_m
    );
    return jsonb_build_object(
      'result', 'out_of_range',
      'work_date', v_work_date,
      'distance_m', round(v_distance_m::numeric, 2)
    );
  end if;

  -- 9. Secuencia: para OUT, exigir entrada aceptada previa.
  if p_kind = 'out' then
    if not exists (
      select 1
        from public.attendance_events
       where employee_id = v_profile.id
         and kind = 'in'
         and work_date = v_work_date
         and result = 'accepted'
    ) then
      v_reason := 'Primero debes registrar tu entrada.';
      perform public.record_rejected_attempt(
        v_profile.id, v_work_date, p_kind, v_reason, p_idempotency_key,
        p_lat, p_lng, p_accuracy_m, v_device.id, v_site.id, v_distance_m
      );
      return jsonb_build_object('result', 'clock_in_required', 'work_date', v_work_date);
    end if;

    -- Si ya hay salida aceptada, la jornada está cerrada.
    if exists (
      select 1
        from public.attendance_events
       where employee_id = v_profile.id
         and kind = 'out'
         and work_date = v_work_date
         and result = 'accepted'
    ) then
      v_reason := 'La jornada ya está cerrada.';
      perform public.record_rejected_attempt(
        v_profile.id, v_work_date, p_kind, v_reason, p_idempotency_key,
        p_lat, p_lng, p_accuracy_m, v_device.id, v_site.id, v_distance_m
      );
      return jsonb_build_object('result', 'shift_already_closed', 'work_date', v_work_date);
    end if;
  end if;

  -- 10. No aceptar segunda entrada ni segunda salida del mismo tipo.
  if exists (
    select 1
      from public.attendance_events
     where employee_id = v_profile.id
       and kind = p_kind
       and work_date = v_work_date
       and result = 'accepted'
  ) then
    v_reason := 'Ya registraste este tipo de evento hoy.';
    perform public.record_rejected_attempt(
      v_profile.id, v_work_date, p_kind, v_reason, p_idempotency_key,
      p_lat, p_lng, p_accuracy_m, v_device.id, v_site.id, v_distance_m
    );
    return jsonb_build_object('result', 'already_registered', 'work_date', v_work_date);
  end if;

  -- 11. Retardo para entrada con la hora del servidor y tolerancia del turno.
  if p_kind = 'in' then
    declare
      v_start_time time := coalesce(v_exception.start_time, v_schedule.start_time);
      v_grace_minutes integer := coalesce(v_exception.grace_minutes, v_schedule.grace_minutes);
      v_local_time time := (now() at time zone 'America/Hermosillo')::time;
    begin
      if v_local_time > v_start_time then
        v_late_minutes := extract(minute from (v_local_time - v_start_time))::integer;
        if v_late_minutes <= v_grace_minutes then
          v_late_minutes := 0;
        end if;
      end if;
    end;
  end if;

  -- 12. Insertar evento aceptado (hora del servidor, sin sobrescribir original).
  v_server_time := now() at time zone 'America/Hermosillo';

  insert into public.attendance_events (
    employee_id, work_date, kind, result, server_time,
    site_id, device_id, lat, lng, accuracy_m, distance_m,
    late_minutes, idempotency_key
  ) values (
    v_profile.id, v_work_date, p_kind, 'accepted', v_server_time,
    v_site.id, v_device.id, p_lat, p_lng, p_accuracy_m, v_distance_m,
    v_late_minutes, p_idempotency_key
  );

  v_result := 'accepted';
  v_rejected := false;

  return jsonb_build_object(
    'result', 'ok',
    'work_date', v_work_date,
    'server_time', to_char(v_server_time, 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'late_minutes', v_late_minutes,
    'distance_m', round(v_distance_m::numeric, 2),
    'kind', p_kind
  );
end;
$$;

revoke all on function public.register_attendance(
  public.attendance_kind, double precision, double precision,
  double precision, text, uuid
) from public, anon, authenticated;
grant execute on function public.register_attendance(
  public.attendance_kind, double precision, double precision,
  double precision, text, uuid
) to authenticated;

-- ---------------------------------------------------------------------------
-- Permisos columnales y políticas RLS para dispositivos y códigos
-- ---------------------------------------------------------------------------

grant select (id, employee_id, label, user_agent, created_at, last_seen_at, revoked_at, revoked_by)
  on public.devices to authenticated;

grant select (id, employee_id, expires_at, used_at, failed_attempt_count, created_at)
  on public.device_enrollment_codes to authenticated;

grant insert (employee_id, code_hash, expires_at, created_by)
  on public.device_enrollment_codes to authenticated;

create policy devices_select_own
  on public.devices
  for select
  to authenticated
  using (employee_id = (select auth.uid()));

create policy devices_select_admin_rh
  on public.devices
  for select
  to authenticated
  using (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy device_enrollment_codes_select_admin_rh
  on public.device_enrollment_codes
  for select
  to authenticated
  using (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy device_enrollment_codes_insert_admin_rh
  on public.device_enrollment_codes
  for insert
  to authenticated
  with check (public.has_role(array['admin', 'rh']::public.app_role[]));

-- Los empleados pueden consumir (marcar como usado) sus propios códigos pendientes.
create policy device_enrollment_codes_consume
  on public.device_enrollment_codes
  for update
  to authenticated
  using (
    employee_id = (select auth.uid())
    and used_at is null
    and expires_at > now()
  );
