create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles as profile
    where profile.id = (select auth.uid())
      and profile.active = true
  );
$$;

create or replace function public.has_role(p_roles public.app_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles as profile
    where profile.id = (select auth.uid())
      and profile.active = true
      and profile.role = any(p_roles)
  );
$$;

create or replace function public.is_supervisor_of(p_employee_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.supervisor_assignments as assignment
    join public.profiles as supervisor
      on supervisor.id = assignment.supervisor_id
    where assignment.supervisor_id = (select auth.uid())
      and assignment.employee_id = p_employee_id
      and supervisor.active = true
      and supervisor.role = 'supervisor'
      and assignment.active_from <= (now() at time zone 'America/Hermosillo')::date
      and (
        assignment.active_to is null
        or assignment.active_to >= (now() at time zone 'America/Hermosillo')::date
      )
  );
$$;

create or replace function public.is_employee_account(p_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles as profile
    where profile.id = p_profile_id
      and profile.role = 'employee'
  );
$$;

revoke all on function public.is_active_user() from public, anon;
revoke all on function public.has_role(public.app_role[]) from public, anon;
revoke all on function public.is_supervisor_of(uuid) from public, anon;
revoke all on function public.is_employee_account(uuid) from public, anon;

grant execute on function public.is_active_user() to authenticated;
grant execute on function public.has_role(public.app_role[]) to authenticated;
grant execute on function public.is_supervisor_of(uuid) to authenticated;
grant execute on function public.is_employee_account(uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.work_sites enable row level security;
alter table public.employee_sites enable row level security;
alter table public.supervisor_assignments enable row level security;
alter table public.schedules enable row level security;
alter table public.schedule_exceptions enable row level security;
alter table public.holidays enable row level security;
alter table public.device_enrollment_codes enable row level security;
alter table public.devices enable row level security;
alter table public.attendance_events enable row level security;
alter table public.absence_cases enable row level security;
alter table public.daily_supervisor_reviews enable row level security;
alter table public.attendance_adjustments enable row level security;
alter table public.audit_logs enable row level security;

revoke all on table public.profiles from anon, authenticated;
revoke all on table public.work_sites from anon, authenticated;
revoke all on table public.employee_sites from anon, authenticated;
revoke all on table public.supervisor_assignments from anon, authenticated;
revoke all on table public.schedules from anon, authenticated;
revoke all on table public.schedule_exceptions from anon, authenticated;
revoke all on table public.holidays from anon, authenticated;
revoke all on table public.device_enrollment_codes from anon, authenticated;
revoke all on table public.devices from anon, authenticated;
revoke all on table public.attendance_events from anon, authenticated;
revoke all on table public.absence_cases from anon, authenticated;
revoke all on table public.daily_supervisor_reviews from anon, authenticated;
revoke all on table public.attendance_adjustments from anon, authenticated;
revoke all on table public.audit_logs from anon, authenticated;

grant select on table public.profiles to authenticated;
grant update on table public.profiles to authenticated;

grant select on table public.work_sites to authenticated;
grant insert, update, delete on table public.work_sites to authenticated;

grant select on table public.employee_sites to authenticated;
grant insert, update, delete on table public.employee_sites to authenticated;

grant select on table public.supervisor_assignments to authenticated;
grant insert, update, delete on table public.supervisor_assignments to authenticated;

grant select on table public.schedules to authenticated;
grant insert, update, delete on table public.schedules to authenticated;

grant select on table public.schedule_exceptions to authenticated;
grant insert, update, delete on table public.schedule_exceptions to authenticated;

grant select on table public.holidays to authenticated;
grant insert, update, delete on table public.holidays to authenticated;

grant select on table public.attendance_events to authenticated;
grant select, update on table public.absence_cases to authenticated;
grant select, insert, update on table public.daily_supervisor_reviews to authenticated;
grant select, insert, update on table public.attendance_adjustments to authenticated;
grant select on table public.audit_logs to authenticated;

create policy profiles_select
on public.profiles
for select
to authenticated
using (
  public.has_role(array['admin', 'rh']::public.app_role[])
  or (id = (select auth.uid()) and public.is_active_user())
  or public.is_supervisor_of(id)
);

create policy profiles_admin_update
on public.profiles
for update
to authenticated
using (
  id <> (select auth.uid())
  and public.has_role(array['admin']::public.app_role[])
)
with check (
  id <> (select auth.uid())
  and public.has_role(array['admin']::public.app_role[])
);

create policy profiles_rh_update_employees
on public.profiles
for update
to authenticated
using (
  id <> (select auth.uid())
  and public.has_role(array['rh']::public.app_role[])
  and public.is_employee_account(id)
)
with check (
  id <> (select auth.uid())
  and public.has_role(array['rh']::public.app_role[])
  and public.is_employee_account(id)
  and role = 'employee'
);

create policy work_sites_select
on public.work_sites
for select
to authenticated
using (public.is_active_user());

create policy work_sites_admin_rh_insert
on public.work_sites
for insert
to authenticated
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy work_sites_admin_rh_update
on public.work_sites
for update
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]))
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy work_sites_admin_rh_delete
on public.work_sites
for delete
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy employee_sites_select
on public.employee_sites
for select
to authenticated
using (
  public.has_role(array['admin', 'rh']::public.app_role[])
  or (employee_id = (select auth.uid()) and public.is_active_user())
  or public.is_supervisor_of(employee_id)
);

create policy employee_sites_admin_rh_insert
on public.employee_sites
for insert
to authenticated
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy employee_sites_admin_rh_update
on public.employee_sites
for update
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]))
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy employee_sites_admin_rh_delete
on public.employee_sites
for delete
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy supervisor_assignments_select
on public.supervisor_assignments
for select
to authenticated
using (
  public.has_role(array['admin', 'rh']::public.app_role[])
  or (
    public.is_active_user()
    and (
      supervisor_id = (select auth.uid())
      or employee_id = (select auth.uid())
    )
  )
);

create policy supervisor_assignments_admin_rh_insert
on public.supervisor_assignments
for insert
to authenticated
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy supervisor_assignments_admin_rh_update
on public.supervisor_assignments
for update
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]))
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy supervisor_assignments_admin_rh_delete
on public.supervisor_assignments
for delete
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy schedules_select
on public.schedules
for select
to authenticated
using (
  public.has_role(array['admin', 'rh']::public.app_role[])
  or (employee_id = (select auth.uid()) and public.is_active_user())
  or public.is_supervisor_of(employee_id)
);

create policy schedules_admin_rh_insert
on public.schedules
for insert
to authenticated
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy schedules_admin_rh_update
on public.schedules
for update
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]))
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy schedules_admin_rh_delete
on public.schedules
for delete
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy schedule_exceptions_select
on public.schedule_exceptions
for select
to authenticated
using (
  public.has_role(array['admin', 'rh']::public.app_role[])
  or (employee_id = (select auth.uid()) and public.is_active_user())
  or public.is_supervisor_of(employee_id)
);

create policy schedule_exceptions_admin_rh_insert
on public.schedule_exceptions
for insert
to authenticated
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy schedule_exceptions_admin_rh_update
on public.schedule_exceptions
for update
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]))
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy schedule_exceptions_admin_rh_delete
on public.schedule_exceptions
for delete
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy holidays_select
on public.holidays
for select
to authenticated
using (public.is_active_user());

create policy holidays_admin_rh_insert
on public.holidays
for insert
to authenticated
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy holidays_admin_rh_update
on public.holidays
for update
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]))
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy holidays_admin_rh_delete
on public.holidays
for delete
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy attendance_events_select
on public.attendance_events
for select
to authenticated
using (
  public.has_role(array['admin', 'rh']::public.app_role[])
  or (employee_id = (select auth.uid()) and public.is_active_user())
  or public.is_supervisor_of(employee_id)
);

create policy absence_cases_select
on public.absence_cases
for select
to authenticated
using (
  public.has_role(array['admin', 'rh']::public.app_role[])
  or (employee_id = (select auth.uid()) and public.is_active_user())
  or public.is_supervisor_of(employee_id)
);

create policy absence_cases_admin_rh_update
on public.absence_cases
for update
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]))
with check (
  public.has_role(array['admin', 'rh']::public.app_role[])
  and reviewed_by = (select auth.uid())
  and reviewed_at is not null
  and status <> 'pending_review'
);

create policy daily_supervisor_reviews_select
on public.daily_supervisor_reviews
for select
to authenticated
using (
  public.has_role(array['admin', 'rh']::public.app_role[])
  or (employee_id = (select auth.uid()) and public.is_active_user())
  or public.is_supervisor_of(employee_id)
);

create policy daily_supervisor_reviews_admin_rh_insert
on public.daily_supervisor_reviews
for insert
to authenticated
with check (
  public.has_role(array['admin', 'rh']::public.app_role[])
  and supervisor_id = (select auth.uid())
);

create policy daily_supervisor_reviews_supervisor_insert
on public.daily_supervisor_reviews
for insert
to authenticated
with check (
  public.has_role(array['supervisor']::public.app_role[])
  and supervisor_id = (select auth.uid())
  and public.is_supervisor_of(employee_id)
);

create policy daily_supervisor_reviews_admin_rh_update
on public.daily_supervisor_reviews
for update
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]))
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy daily_supervisor_reviews_supervisor_update
on public.daily_supervisor_reviews
for update
to authenticated
using (
  public.has_role(array['supervisor']::public.app_role[])
  and supervisor_id = (select auth.uid())
  and public.is_supervisor_of(employee_id)
)
with check (
  public.has_role(array['supervisor']::public.app_role[])
  and supervisor_id = (select auth.uid())
  and public.is_supervisor_of(employee_id)
);

create policy attendance_adjustments_select
on public.attendance_adjustments
for select
to authenticated
using (
  public.has_role(array['admin', 'rh']::public.app_role[])
  or (employee_id = (select auth.uid()) and public.is_active_user())
  or public.is_supervisor_of(employee_id)
);

create policy attendance_adjustments_request
on public.attendance_adjustments
for insert
to authenticated
with check (
  created_by = (select auth.uid())
  and status = 'pending'
  and reviewed_by is null
  and reviewed_at is null
  and (
    public.has_role(array['admin', 'rh']::public.app_role[])
    or (employee_id = (select auth.uid()) and public.is_active_user())
    or (
      public.has_role(array['supervisor']::public.app_role[])
      and public.is_supervisor_of(employee_id)
    )
  )
);

create policy attendance_adjustments_admin_rh_review
on public.attendance_adjustments
for update
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]))
with check (
  public.has_role(array['admin', 'rh']::public.app_role[])
  and status <> 'pending'
  and reviewed_by = (select auth.uid())
  and reviewed_at is not null
);

create policy audit_logs_admin_rh_select
on public.audit_logs
for select
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]));
