-- Per-employee payroll holds.
--
-- This migration is additive. A hold excludes one employee from a payroll
-- calculation and from that employee's rule blockers. It does not resolve
-- unresolved attendance days for the whole week.

create table public.payroll_week_holds (
  id uuid primary key default gen_random_uuid(),
  payroll_week_id uuid not null references public.payroll_weeks(id) on delete cascade,
  employee_hr_id uuid not null references public.employee_hr(id) on delete restrict,
  reason text not null check (length(trim(reason)) >= 5),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamp with time zone not null default now(),
  constraint payroll_week_holds_week_employee_unique
    unique (payroll_week_id, employee_hr_id)
);

create index payroll_week_holds_week_idx
  on public.payroll_week_holds (payroll_week_id);

create index payroll_week_holds_employee_idx
  on public.payroll_week_holds (employee_hr_id);

alter table public.payroll_week_holds enable row level security;

revoke all on table public.payroll_week_holds from anon, authenticated;

grant select, insert, delete on table public.payroll_week_holds to authenticated;

create policy payroll_week_holds_admin_rh_select
  on public.payroll_week_holds
  for select
  to authenticated
  using (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_week_holds_admin_rh_insert
  on public.payroll_week_holds
  for insert
  to authenticated
  with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_week_holds_admin_rh_delete
  on public.payroll_week_holds
  for delete
  to authenticated
  using (public.has_role(array['admin', 'rh']::public.app_role[]));

create or replace function public.prevent_payroll_week_hold_on_closed_week()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.payroll_week_status;
  v_week_id uuid;
begin
  v_week_id := case when tg_op = 'DELETE' then old.payroll_week_id else new.payroll_week_id end;

  select status into v_status
  from public.payroll_weeks
  where id = v_week_id;

  if v_status = 'closed' then
    raise exception 'payroll_week_closed' using errcode = '55000';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger payroll_week_holds_prevent_closed_week
  before insert or delete on public.payroll_week_holds
  for each row execute function public.prevent_payroll_week_hold_on_closed_week();

revoke all on function public.prevent_payroll_week_hold_on_closed_week() from public, anon, authenticated;
