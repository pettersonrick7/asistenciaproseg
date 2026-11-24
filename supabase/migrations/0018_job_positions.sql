-- Job positions for HR/payroll

create table public.job_positions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  department text,
  description text,
  active boolean not null default true,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null
);

create trigger job_positions_set_updated_at
before update on public.job_positions
for each row execute function public.set_updated_at();

create index job_positions_active_idx on public.job_positions (active);
create index job_positions_code_idx on public.job_positions (code);

-- Add position_id to employee_hr
alter table public.employee_hr
  add column position_id uuid references public.job_positions(id) on delete set null;

create index employee_hr_position_idx on public.employee_hr (position_id);

-- RLS
alter table public.job_positions enable row level security;

create policy job_positions_select_admin_rh
on public.job_positions
for select
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy job_positions_insert_admin_rh
on public.job_positions
for insert
to authenticated
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy job_positions_update_admin_rh
on public.job_positions
for update
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]))
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy job_positions_delete_admin
on public.job_positions
for delete
to authenticated
using (public.has_role(array['admin']::public.app_role[]));

-- Grants
revoke all on table public.job_positions from anon, authenticated;
grant select, insert, update, delete on table public.job_positions to authenticated;