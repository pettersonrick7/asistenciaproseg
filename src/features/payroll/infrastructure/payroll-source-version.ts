import "server-only";

import { createClient } from "@/lib/supabase/server";

/**
 * Invalidates an open payroll week through the database's atomic increment
 * RPC. The database remains the authority for role checks, week state, and
 * the monotonic source version.
 */
export async function invalidatePayrollWeekSource(
  payrollWeekId: string,
  reason: string,
): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("increment_payroll_source_input_version", {
    p_payroll_week_id: payrollWeekId,
    p_reason: reason,
  });

  return {
    error: error?.message ?? null,
  };
}
