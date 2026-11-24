-- Phase 4b: Make schedules station-agnostic (templates)
-- Schedules become reusable time templates without a fixed station.
-- Station assignment is done separately via employee_sites.

-- 1. Make site_id nullable in schedules
alter table public.schedules
  alter column site_id drop not null;

-- 2. Drop the composite FK to employee_sites (schedule no longer requires station assignment)
alter table public.schedules
  drop constraint if exists schedules_employee_site_fk;

-- 3. Add a simple FK to work_sites (nullable)
alter table public.schedules
  add constraint schedules_site_id_fk
  foreign key (site_id) references public.work_sites(id) on delete set null;

-- 4. Update register_attendance to resolve station from employee_sites
-- Drop and recreate the function with station-agnostic logic
drop function if exists public.register_attendance(
  public.attendance_kind, double precision, double precision,
  double precision, text, uuid
);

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
  v_work_date date := (now() at time zone 'America/Hermosillo')::date;
  v_weekday smallint := extract(dow from now() at time zone 'America/Hermosillo')::smallint;
  v_site_id uuid;
  v_site public.work_sites%rowtype;
  v_distance_m double precision;
  v_device public.devices%rowtype;
  v_exception public.schedule_exceptions%rowtype;
  v_schedule public.schedules%rowtype;
  v_holiday public.holidays%rowtype;
  v_profile public.profiles%rowtype;
  v_server_time timestamptz;
  v_late_minutes integer := 0;
  v_assigned_sites uuid[];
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

  -- 2. Idempotencia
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
    perform public.record_rejected_attempt(
      v_profile.id, v_work_date, p_kind, 'No se recibió una ubicación válida.', p_idempotency_key,
      p_lat, p_lng, p_accuracy_m
    );
    return jsonb_build_object('result', 'invalid_coordinates', 'work_date', v_work_date);
  end if;

  if p_lat < -90 or p_lat > 90 or p_lng < -180 or p_lng > 180 then
    perform public.record_rejected_attempt(
      v_profile.id, v_work_date, p_kind, 'Coordenadas fuera de rango válido.', p_idempotency_key,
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
    perform public.record_rejected_attempt(
      v_profile.id, v_work_date, p_kind, 'Este dispositivo no está vinculado a tu cuenta.', p_idempotency_key,
      p_lat, p_lng, p_accuracy_m
    );
    return jsonb_build_object('result', 'no_device', 'work_date', v_work_date);
  end if;

  if v_device.token_hash <> public.hash_secret(p_device_token) then
    perform public.record_rejected_attempt(
      v_profile.id, v_work_date, p_kind, 'El dispositivo no coincide con el vinculado.', p_idempotency_key,
      p_lat, p_lng, p_accuracy_m, v_device.id
    );
    return jsonb_build_object('result', 'device_mismatch', 'work_date', v_work_date);
  end if;

  -- 5. Precisión GPS
  if p_accuracy_m is null or p_accuracy_m > 50 then
    perform public.record_rejected_attempt(
      v_profile.id, v_work_date, p_kind, 'La ubicación es imprecisa.', p_idempotency_key,
      p_lat, p_lng, p_accuracy_m, v_device.id
    );
    return jsonb_build_object('result', 'low_accuracy', 'work_date', v_work_date);
  end if;

  -- 6. Resolver turno aplicable
  select * into v_holiday
    from public.holidays
   where date = v_work_date
   limit 1;

  if found then
    perform public.record_rejected_attempt(
      v_profile.id, v_work_date, p_kind, 'Hoy es día de descanso o feriado.', p_idempotency_key,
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
    perform public.record_rejected_attempt(
      v_profile.id, v_work_date, p_kind, 'Hoy es día de descanso o feriado.', p_idempotency_key,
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
    -- Exception override: use its site_id if provided
    v_site_id := v_exception.site_id;
  else
    select * into v_schedule
      from public.schedules
     where employee_id = v_profile.id
       and weekday = v_weekday
     limit 1;

    if not found then
      perform public.record_rejected_attempt(
        v_profile.id, v_work_date, p_kind, 'No hay un turno aplicable para hoy.', p_idempotency_key,
        p_lat, p_lng, p_accuracy_m, v_device.id
      );
      return jsonb_build_object('result', 'no_scheduled_shift', 'work_date', v_work_date);
    end if;

    -- Schedule is station-agnostic: site_id may be null
    v_site_id := v_schedule.site_id;
  end if;

  -- If schedule has no site, resolve from employee_sites
  if v_site_id is null then
    select array_agg(site_id) into v_assigned_sites
      from public.employee_sites
     where employee_id = v_profile.id;

    if v_assigned_sites is null or array_length(v_assigned_sites, 1) is null then
      perform public.record_rejected_attempt(
        v_profile.id, v_work_date, p_kind, 'No estás asignado a ninguna estación.', p_idempotency_key,
        p_lat, p_lng, p_accuracy_m, v_device.id
      );
      return jsonb_build_object('result', 'site_not_assigned', 'work_date', v_work_date);
    end if;

    -- Use the first assigned site
    v_site_id := v_assigned_sites[1];
  end if;

  -- 7. Verificar estación asignada al empleado
  if not exists (
    select 1
      from public.employee_sites
     where employee_id = v_profile.id
       and site_id = v_site_id
  ) then
    perform public.record_rejected_attempt(
      v_profile.id, v_work_date, p_kind, 'No estás asignado a la estación del turno.', p_idempotency_key,
      p_lat, p_lng, p_accuracy_m, v_device.id
    );
    return jsonb_build_object('result', 'site_not_assigned', 'work_date', v_work_date);
  end if;

  -- 8. Calcular distancia con PostGIS
  select * into v_site
    from public.work_sites
   where id = v_site_id;

  v_distance_m := extensions.st_distance(
    v_site.location::extensions.geography,
    extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography
  );

  if v_distance_m > v_site.radius_m then
    perform public.record_rejected_attempt(
      v_profile.id, v_work_date, p_kind, 'Estás fuera del radio permitido de la estación.', p_idempotency_key,
      p_lat, p_lng, p_accuracy_m, v_device.id, v_site.id, v_distance_m
    );
    return jsonb_build_object(
      'result', 'out_of_range',
      'work_date', v_work_date,
      'distance_m', round(v_distance_m::numeric, 2)
    );
  end if;

  -- 9. Secuencia: para OUT, exigir entrada aceptada previa
  if p_kind = 'out' then
    if not exists (
      select 1
        from public.attendance_events
       where employee_id = v_profile.id
         and kind = 'in'
         and work_date = v_work_date
         and result = 'accepted'
    ) then
      perform public.record_rejected_attempt(
        v_profile.id, v_work_date, p_kind, 'Primero debes registrar tu entrada.', p_idempotency_key,
        p_lat, p_lng, p_accuracy_m, v_device.id, v_site.id, v_distance_m
      );
      return jsonb_build_object('result', 'clock_in_required', 'work_date', v_work_date);
    end if;

    if exists (
      select 1
        from public.attendance_events
       where employee_id = v_profile.id
         and kind = 'out'
         and work_date = v_work_date
         and result = 'accepted'
    ) then
      perform public.record_rejected_attempt(
        v_profile.id, v_work_date, p_kind, 'La jornada ya está cerrada.', p_idempotency_key,
        p_lat, p_lng, p_accuracy_m, v_device.id, v_site.id, v_distance_m
      );
      return jsonb_build_object('result', 'shift_already_closed', 'work_date', v_work_date);
    end if;
  end if;

  -- 10. No aceptar segunda entrada ni segunda salida del mismo tipo
  if exists (
    select 1
      from public.attendance_events
     where employee_id = v_profile.id
       and kind = p_kind
       and work_date = v_work_date
       and result = 'accepted'
  ) then
    perform public.record_rejected_attempt(
      v_profile.id, v_work_date, p_kind, 'Ya registraste este tipo de evento hoy.', p_idempotency_key,
      p_lat, p_lng, p_accuracy_m, v_device.id, v_site.id, v_distance_m
    );
    return jsonb_build_object('result', 'already_registered', 'work_date', v_work_date);
  end if;

  -- 11. Retardo para entrada
  if p_kind = 'in' then
    if v_schedule.id is not null then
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
  end if;

  -- 12. Insertar evento aceptado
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