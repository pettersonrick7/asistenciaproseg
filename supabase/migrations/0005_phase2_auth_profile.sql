-- Phase 2 adjustments:
-- 1. A signed-in person can always read their own profile so the app can show
--    an inactive-account message instead of treating it as a missing profile.
-- 2. Finishing the mandatory password change is an explicit, auditable step.
-- 3. Keep updated_at current for mutable configuration tables.

drop policy if exists profiles_select on public.profiles;

create policy profiles_select
on public.profiles
for select
to authenticated
using (
  public.has_role(array['admin', 'rh']::public.app_role[])
  or id = (select auth.uid())
  or public.is_supervisor_of(id)
);

create or replace function public.complete_password_change()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.profiles as profile
    where profile.id = v_uid
      and profile.active = true
  ) then
    raise exception 'inactive_or_missing_profile' using errcode = '42501';
  end if;

  update public.profiles
  set must_change_password = false,
      updated_at = now()
  where id = v_uid;
end;
$$;

revoke all on function public.complete_password_change() from public, anon;
grant execute on function public.complete_password_change() to authenticated;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public, anon, authenticated;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger work_sites_set_updated_at
before update on public.work_sites
for each row execute function public.set_updated_at();

create trigger schedules_set_updated_at
before update on public.schedules
for each row execute function public.set_updated_at();

create trigger absence_cases_set_updated_at
before update on public.absence_cases
for each row execute function public.set_updated_at();

create trigger daily_supervisor_reviews_set_updated_at
before update on public.daily_supervisor_reviews
for each row execute function public.set_updated_at();
