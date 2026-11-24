-- Restrict payroll calculation publication to the trusted server path.
--
-- Publication accepts calculated totals and lines, so it must not be callable
-- directly from an authenticated browser session. The former RPC is retained as
-- an internal implementation detail and is exposed only through a new
-- service-role wrapper that requires an explicit, currently authorized actor.

alter function public.publish_payroll_calculation(
  uuid, integer, bigint, uuid, text, text, text, numeric, numeric, numeric,
  integer, integer, jsonb, jsonb, jsonb, jsonb, jsonb, text
)
rename to publish_payroll_calculation_internal;

revoke all on function public.publish_payroll_calculation_internal(
  uuid, integer, bigint, uuid, text, text, text, numeric, numeric, numeric,
  integer, integer, jsonb, jsonb, jsonb, jsonb, jsonb, text
) from public, anon, authenticated, service_role;

comment on function public.publish_payroll_calculation_internal(
  uuid, integer, bigint, uuid, text, text, text, numeric, numeric, numeric,
  integer, integer, jsonb, jsonb, jsonb, jsonb, jsonb, text
) is
  'Internal atomic payroll publication implementation; not directly executable by API roles.';

create or replace function public.publish_payroll_calculation(
  p_actor_id uuid,
  p_week_id uuid,
  p_expected_revision integer,
  p_expected_input_version bigint,
  p_parameter_version_id uuid,
  p_parameter_checksum text,
  p_engine_version text,
  p_input_hash text,
  p_gross_total numeric,
  p_deductions_total numeric,
  p_net_total numeric,
  p_employee_count integer,
  p_blocker_count integer,
  p_blockers jsonb,
  p_warnings jsonb,
  p_reconciliation jsonb,
  p_input_summary jsonb,
  p_lines jsonb,
  p_request_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'payroll_publish_service_role_required' using errcode = '42501';
  end if;

  if p_actor_id is null
    or not exists (
      select 1
      from public.profiles
      where id = p_actor_id
        and active = true
        and role in ('admin', 'rh')
    )
  then
    raise exception 'payroll_publish_actor_forbidden' using errcode = '42501';
  end if;

  -- The internal implementation derives calculated_by, audit ownership and
  -- idempotency ownership from auth.uid(). Supply the explicitly validated
  -- actor only for this transaction-local call; the service-role JWT remains
  -- the caller's identity at the API boundary.
  perform set_config('request.jwt.claim.sub', p_actor_id::text, true);
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', p_actor_id::text,
      'role', 'service_role'
    )::text,
    true
  );

  v_result := public.publish_payroll_calculation_internal(
    p_week_id,
    p_expected_revision,
    p_expected_input_version,
    p_parameter_version_id,
    p_parameter_checksum,
    p_engine_version,
    p_input_hash,
    p_gross_total,
    p_deductions_total,
    p_net_total,
    p_employee_count,
    p_blocker_count,
    p_blockers,
    p_warnings,
    p_reconciliation,
    p_input_summary,
    p_lines,
    p_request_key
  );

  return v_result;
end;
$$;

revoke all on function public.publish_payroll_calculation(
  uuid, uuid, integer, bigint, uuid, text, text, text, numeric, numeric,
  numeric, integer, integer, jsonb, jsonb, jsonb, jsonb, jsonb, text
) from public, anon, authenticated;

grant execute on function public.publish_payroll_calculation(
  uuid, uuid, integer, bigint, uuid, text, text, text, numeric, numeric,
  numeric, integer, integer, jsonb, jsonb, jsonb, jsonb, jsonb, text
) to service_role;

comment on function public.publish_payroll_calculation(
  uuid, uuid, integer, bigint, uuid, text, text, text, numeric, numeric,
  numeric, integer, integer, jsonb, jsonb, jsonb, jsonb, jsonb, text
) is
  'Server-only payroll publication wrapper requiring service-role execution and an explicit active Admin/RH actor.';
