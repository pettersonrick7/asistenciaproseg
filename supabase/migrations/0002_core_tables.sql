create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role public.app_role not null default 'employee',
  active boolean not null default true,
  must_change_password boolean not null default true,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

create table public.work_sites (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  lat double precision not null,
  lng double precision not null,
  radius_m integer not null default 50,
  location extensions.geography(Point, 4326) generated always as (
    extensions.st_setsrid(
      extensions.st_makepoint(lng, lat),
      4326
    )::extensions.geography
  ) stored,
  active boolean not null default true,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

create table public.employee_sites (
  employee_id uuid not null references public.profiles(id) on delete cascade,
  site_id uuid not null references public.work_sites(id) on delete restrict,
  created_at timestamp with time zone not null default now(),
  primary key (employee_id, site_id)
);

create table public.supervisor_assignments (
  id uuid primary key default gen_random_uuid(),
  supervisor_id uuid not null references public.profiles(id) on delete cascade,
  employee_id uuid not null references public.profiles(id) on delete cascade,
  active_from date not null,
  active_to date,
  created_at timestamp with time zone not null default now()
);

create table public.schedules (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete cascade,
  weekday smallint not null,
  site_id uuid not null references public.work_sites(id) on delete restrict,
  start_time time without time zone not null,
  end_time time without time zone not null,
  grace_minutes integer not null default 10,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint schedules_employee_site_fk
    foreign key (employee_id, site_id)
    references public.employee_sites(employee_id, site_id)
    on delete restrict
);

create table public.schedule_exceptions (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete cascade,
  work_date date not null,
  kind public.schedule_exception_kind not null,
  site_id uuid references public.work_sites(id) on delete restrict,
  start_time time without time zone,
  end_time time without time zone,
  grace_minutes integer,
  reason text,
  created_by uuid references public.profiles(id) on delete restrict,
  created_at timestamp with time zone not null default now(),
  constraint schedule_exceptions_employee_site_fk
    foreign key (employee_id, site_id)
    references public.employee_sites(employee_id, site_id)
    on delete restrict
);

create table public.holidays (
  date date primary key,
  name text not null,
  created_at timestamp with time zone not null default now()
);

create table public.device_enrollment_codes (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete cascade,
  code_hash text not null,
  expires_at timestamp with time zone not null,
  used_at timestamp with time zone,
  failed_attempt_count integer not null default 0,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamp with time zone not null default now()
);

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete cascade,
  token_hash text not null,
  label text,
  user_agent text,
  created_at timestamp with time zone not null default now(),
  last_seen_at timestamp with time zone,
  revoked_at timestamp with time zone,
  revoked_by uuid references public.profiles(id) on delete restrict
);

create table public.attendance_events (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete restrict,
  work_date date not null,
  kind public.attendance_kind not null,
  result public.attendance_result not null,
  server_time timestamp with time zone not null default now(),
  site_id uuid references public.work_sites(id) on delete restrict,
  device_id uuid references public.devices(id) on delete restrict,
  lat double precision,
  lng double precision,
  accuracy_m double precision,
  distance_m double precision,
  late_minutes integer,
  reason text,
  schedule_snapshot jsonb,
  idempotency_key uuid not null,
  created_at timestamp with time zone not null default now()
);

create table public.absence_cases (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete restrict,
  work_date date not null,
  status public.absence_status not null default 'pending_review',
  reviewed_by uuid references public.profiles(id) on delete restrict,
  reviewed_at timestamp with time zone,
  review_note text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

create table public.daily_supervisor_reviews (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete restrict,
  work_date date not null,
  supervisor_id uuid not null references public.profiles(id) on delete restrict,
  status public.supervisor_review_status not null default 'pending',
  notes text,
  reviewed_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

create table public.attendance_adjustments (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete restrict,
  work_date date not null,
  adjustment_kind public.adjustment_kind not null,
  target_event_id uuid references public.attendance_events(id) on delete restrict,
  proposed_kind public.attendance_kind,
  proposed_server_time timestamp with time zone,
  reason text not null,
  status public.adjustment_status not null default 'pending',
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamp with time zone not null default now(),
  reviewed_by uuid references public.profiles(id) on delete restrict,
  reviewed_at timestamp with time zone,
  review_note text
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_table text not null,
  entity_id text,
  before_data jsonb,
  after_data jsonb,
  created_at timestamp with time zone not null default now()
);
