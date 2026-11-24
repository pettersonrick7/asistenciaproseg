-- ---------------------------------------------------------------------------
-- 0009_admin_dashboard_counts: Consolida el conteo del panel de administración en una sola consulta
-- ---------------------------------------------------------------------------

create or replace function public.admin_dashboard_counts()
returns table (
  accounts bigint,
  active_accounts bigint,
  active_sites bigint,
  pending_absences bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    (select count(*) from public.profiles),
    (select count(*) from public.profiles where active),
    (select count(*) from public.work_sites where active),
    (select count(*) from public.absence_cases where status = 'pending_review');
$$;

grant execute on function public.admin_dashboard_counts() to authenticated;
