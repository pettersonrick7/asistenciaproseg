alter table public.profiles
  add constraint profiles_full_name_not_blank
  check (char_length(btrim(full_name)) > 0);

alter table public.work_sites
  add constraint work_sites_name_not_blank
  check (char_length(btrim(name)) > 0),
  add constraint work_sites_lat_valid
  check (lat between -90 and 90),
  add constraint work_sites_lng_valid
  check (lng between -180 and 180),
  add constraint work_sites_radius_valid
  check (radius_m between 10 and 500);

alter table public.supervisor_assignments
  add constraint supervisor_assignments_dates_valid
  check (active_to is null or active_to >= active_from);

alter table public.schedules
  add constraint schedules_weekday_valid
  check (weekday between 0 and 6),
  add constraint schedules_same_day_shift
  check (end_time > start_time),
  add constraint schedules_grace_valid
  check (grace_minutes >= 0);

alter table public.schedule_exceptions
  add constraint schedule_exceptions_override_valid
  check (
    (
      kind = 'day_off'
      and site_id is null
      and start_time is null
      and end_time is null
      and grace_minutes is null
    )
    or (
      kind = 'override'
      and site_id is not null
      and start_time is not null
      and end_time is not null
      and grace_minutes is not null
      and end_time > start_time
      and grace_minutes >= 0
    )
  );

alter table public.holidays
  add constraint holidays_name_not_blank
  check (char_length(btrim(name)) > 0);

alter table public.device_enrollment_codes
  add constraint device_enrollment_codes_hash_valid
  check (code_hash ~ '^[0-9a-f]{64}$'),
  add constraint device_enrollment_codes_attempts_valid
  check (failed_attempt_count >= 0),
  add constraint device_enrollment_codes_expiry_valid
  check (expires_at > created_at);

alter table public.devices
  add constraint devices_token_hash_valid
  check (token_hash ~ '^[0-9a-f]{64}$'),
  add constraint devices_revocation_valid
  check (revoked_by is null or revoked_at is not null);

alter table public.attendance_events
  add constraint attendance_events_lat_valid
  check (lat is null or lat between -90 and 90),
  add constraint attendance_events_lng_valid
  check (lng is null or lng between -180 and 180),
  add constraint attendance_events_accuracy_valid
  check (accuracy_m is null or accuracy_m >= 0),
  add constraint attendance_events_distance_valid
  check (distance_m is null or distance_m >= 0),
  add constraint attendance_events_late_minutes_valid
  check (late_minutes is null or late_minutes >= 0),
  add constraint attendance_events_snapshot_valid
  check (schedule_snapshot is null or jsonb_typeof(schedule_snapshot) = 'object'),
  add constraint attendance_events_result_valid
  check (
    (
      result = 'accepted'
      and site_id is not null
      and device_id is not null
      and lat is not null
      and lng is not null
      and accuracy_m is not null
      and distance_m is not null
    )
    or (
      result = 'rejected'
      and reason is not null
      and char_length(btrim(reason)) > 0
    )
  );

alter table public.absence_cases
  add constraint absence_cases_review_valid
  check (
    (
      status = 'pending_review'
      and reviewed_by is null
      and reviewed_at is null
    )
    or (
      status <> 'pending_review'
      and reviewed_by is not null
      and reviewed_at is not null
    )
  );

alter table public.daily_supervisor_reviews
  add constraint daily_supervisor_reviews_status_valid
  check (
    (status = 'pending' and reviewed_at is null)
    or (status <> 'pending' and reviewed_at is not null)
  ),
  add constraint daily_supervisor_reviews_correction_note
  check (
    status <> 'needs_correction'
    or (notes is not null and char_length(btrim(notes)) > 0)
  );

alter table public.attendance_adjustments
  add constraint attendance_adjustments_reason_not_blank
  check (char_length(btrim(reason)) > 0),
  add constraint attendance_adjustments_shape_valid
  check (
    (
      adjustment_kind = 'add_event'
      and target_event_id is null
      and proposed_kind is not null
      and proposed_server_time is not null
    )
    or (
      adjustment_kind = 'replace_event'
      and target_event_id is not null
      and proposed_kind is not null
      and proposed_server_time is not null
    )
    or (
      adjustment_kind = 'void_event'
      and target_event_id is not null
      and proposed_kind is null
      and proposed_server_time is null
    )
    or (
      adjustment_kind = 'justify_absence'
      and target_event_id is null
      and proposed_kind is null
      and proposed_server_time is null
    )
  ),
  add constraint attendance_adjustments_review_valid
  check (
    (
      status = 'pending'
      and reviewed_by is null
      and reviewed_at is null
    )
    or (
      status <> 'pending'
      and reviewed_by is not null
      and reviewed_at is not null
    )
  ),
  add constraint attendance_adjustments_no_self_approval
  check (reviewed_by is null or reviewed_by <> created_by);

alter table public.audit_logs
  add constraint audit_logs_action_not_blank
  check (char_length(btrim(action)) > 0),
  add constraint audit_logs_entity_table_not_blank
  check (char_length(btrim(entity_table)) > 0);

create unique index work_sites_name_key on public.work_sites (name);
create index work_sites_location_gist on public.work_sites using gist (location);

create index employee_sites_site_idx on public.employee_sites (site_id, employee_id);

create index supervisor_assignments_employee_idx
  on public.supervisor_assignments (employee_id, active_from, active_to);
create index supervisor_assignments_supervisor_idx
  on public.supervisor_assignments (supervisor_id, active_from, active_to);

create unique index schedules_employee_weekday_key
  on public.schedules (employee_id, weekday);
create index schedules_site_idx on public.schedules (site_id, employee_id);

create unique index schedule_exceptions_employee_date_key
  on public.schedule_exceptions (employee_id, work_date);

create unique index device_enrollment_codes_hash_key
  on public.device_enrollment_codes (code_hash);
create index device_enrollment_codes_employee_idx
  on public.device_enrollment_codes (employee_id, expires_at);

create unique index devices_token_hash_key on public.devices (token_hash);
create unique index devices_one_active_per_employee
  on public.devices (employee_id)
  where revoked_at is null;

create unique index attendance_events_idempotency_key
  on public.attendance_events (employee_id, idempotency_key);
create unique index attendance_one_accepted_event_per_kind
  on public.attendance_events (employee_id, work_date, kind)
  where result = 'accepted';
create index attendance_events_employee_date_idx
  on public.attendance_events (employee_id, work_date, server_time);
create index attendance_events_site_date_idx
  on public.attendance_events (site_id, work_date);

create unique index absence_cases_employee_date_key
  on public.absence_cases (employee_id, work_date);
create index absence_cases_status_date_idx
  on public.absence_cases (status, work_date);

create unique index daily_supervisor_reviews_employee_date_key
  on public.daily_supervisor_reviews (employee_id, work_date);
create index daily_supervisor_reviews_supervisor_date_idx
  on public.daily_supervisor_reviews (supervisor_id, work_date);

create index attendance_adjustments_employee_date_idx
  on public.attendance_adjustments (employee_id, work_date);
create index attendance_adjustments_status_idx
  on public.attendance_adjustments (status, created_at);

create index audit_logs_actor_date_idx
  on public.audit_logs (actor_id, created_at desc);
create index audit_logs_entity_idx
  on public.audit_logs (entity_table, entity_id, created_at desc);

create or replace function public.prevent_table_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'This table is append-only';
end;
$$;

revoke all on function public.prevent_table_mutation() from public, anon, authenticated;

create trigger attendance_events_no_update_delete
before update or delete on public.attendance_events
for each row execute function public.prevent_table_mutation();

create trigger attendance_events_no_truncate
before truncate on public.attendance_events
for each statement execute function public.prevent_table_mutation();

create trigger audit_logs_no_update_delete
before update or delete on public.audit_logs
for each row execute function public.prevent_table_mutation();

create trigger audit_logs_no_truncate
before truncate on public.audit_logs
for each statement execute function public.prevent_table_mutation();
