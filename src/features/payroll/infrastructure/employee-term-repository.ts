import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { EmployeeHrTerm } from "@/types/database";

export async function listEmployeeTerms(
  employeeHrIds: string[],
): Promise<Map<string, EmployeeHrTerm[]>> {
  const result = new Map<string, EmployeeHrTerm[]>();
  if (employeeHrIds.length === 0) return result;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employee_hr_terms")
    .select("*")
    .in("employee_hr_id", employeeHrIds)
    .order("effective_from", { ascending: false });

  if (error) {
    console.error("No se pudieron cargar las vigencias laborales", { code: error.code });
    return result;
  }

  for (const term of (data ?? []) as EmployeeHrTerm[]) {
    const terms = result.get(term.employee_hr_id) ?? [];
    terms.push(term);
    result.set(term.employee_hr_id, terms);
  }
  return result;
}
