-- Phase 5 (Payroll): Payroll adjustments

create table public.payroll_adjustments (
  id uuid primary key default gen_random_uuid(),
  payroll_week_id uuid not null references public.payroll_weeks(id) on delete cascade,
  employee_hr_id uuid not null references public.employee_hr(id) on delete restrict,
  concept_code text not null,
  description text not null,
  amount numeric(12,2) not null,
  direction public.payroll_adjustment_direction not null,
  status public.payroll_adjustment_status not null default 'pending',
  reason text not null,
  created_by uuid not null references public.profiles(id) on delete restrict,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamp with time zone,
  rejected_by uuid references public.profiles(id) on delete set null,
  rejected_at timestamp with time zone,
  rejection_reason text,
  voided_by uuid references public.profiles(id) on delete set null,
  voided_at timestamp with time zone,
  void_reason text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),

  constraint payroll_adjustments_amount_positive check (amount > 0),
  constraint payroll_adjustments_approved_consistency check (
    (status = 'approved' and approved_by is not null and approved_at is not null) or
    (status <> 'approved')
  ),
  constraint payroll_adjustments_rejected_consistency check (
    (status = 'rejected' and rejected_by is not null and rejected_at is not null) or
    (status <> 'rejected')
  )
);

create trigger payroll_adjustments_set_updated_at
before update on public.payroll_adjustments
for each row execute function public.set_updated_at();

create index payroll_adjustments_week_idx on public.payroll_adjustments (payroll_week_id);
create index payroll_adjustments_employee_idx on public.payroll_adjustments (employee_hr_id);
create index payroll_adjustments_status_idx on public.payroll_adjustments (status);

-- RLS
alter table public.payroll_adjustments enable row level security;

create policy payroll_adjustments_select_admin_rh
on public.payroll_adjustments
for select
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_adjustments_insert_admin_rh
on public.payroll_adjustments
for insert
to authenticated
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_adjustments_update_admin_rh
on public.payroll_adjustments
for update
to authenticated
using (public.has_role(array['admin', 'rh']::public.app_role[]))
with check (public.has_role(array['admin', 'rh']::public.app_role[]));

create policy payroll_adjustments_delete_admin
on public.payroll_adjustments
for delete
to authenticated
using (public.has_role(array['admin']::public.app_role[]));

-- Grants
revoke all on table public.payroll_adjustments from anon, authenticated;
grant select, insert, update, delete on table public.payroll_adjustments to authenticated;