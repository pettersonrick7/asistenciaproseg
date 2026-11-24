import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/types/database";
import { getReportScope } from "@/features/reports/infrastructure/report-scope";

export type ReportFilterOptions = {
  employees: Array<{
    id: string;
    name: string;
    employeeCode: string | null;
  }>;
  positions: Array<{ id: string; name: string }>;
  sites: Array<{ id: string; name: string }>;
  supervisors: Array<{ id: string; name: string }>;
};

export async function getReportFilterOptions(
  actor: Pick<Profile, "id" | "role">,
  from: string,
  to: string,
): Promise<ReportFilterOptions> {
  const supabase = await createClient();
  const scope = await getReportScope(actor, from, to);
  const employeeIds = [...scope.employeeIds].sort();
  const empty = (): ReportFilterOptions => ({
    employees: [],
    positions: [],
    sites: [],
    supervisors: [],
  });
  if (employeeIds.length === 0) return empty();

  const [profilesResult, hrResult, sitesResult, supervisorsResult] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", employeeIds)
        .eq("role", "employee")
        .order("full_name"),
      actor.role === "admin" || actor.role === "rh"
        ? supabase
            .from("employee_hr")
            .select("profile_id, employee_code, position_id, job_title")
            .in("profile_id", employeeIds)
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from("work_sites")
        .select("id, name")
        .eq("active", true)
        .order("name"),
      actor.role === "supervisor"
        ? supabase
            .from("profiles")
            .select("id, full_name")
            .eq("id", actor.id)
            .maybeSingle()
            .then((result) => ({
                data: result.data ? [result.data] : [],
                error: result.error,
            }))
        : supabase
            .from("profiles")
            .select("id, full_name")
            .eq("role", "supervisor")
            .order("full_name"),
    ]);

  if (profilesResult.error || sitesResult.error || supervisorsResult.error) {
    throw new Error("No se pudieron cargar las opciones de filtrado.");
  }
  if (hrResult.error) {
    throw new Error("No se pudieron cargar los puestos del reporte.");
  }

  const hrByProfile = new Map(
    ((hrResult.data ?? []) as Array<{
      profile_id: string | null;
      employee_code: string;
      position_id: string | null;
      job_title: string | null;
    }>).map((row) => [row.profile_id, row]),
  );
  const positions = new Map<string, string>();
  for (const row of hrByProfile.values()) {
    if (row.position_id) {
      positions.set(row.position_id, row.job_title ?? "Puesto sin nombre");
    }
  }

  return {
    employees: ((profilesResult.data ?? []) as Array<{ id: string; full_name: string }>).map(
      (profile) => ({
        id: profile.id,
        name: profile.full_name,
        employeeCode: hrByProfile.get(profile.id)?.employee_code ?? null,
      }),
    ),
    positions: [...positions.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((left, right) => left.name.localeCompare(right.name, "es-MX")),
    sites: ((sitesResult.data ?? []) as Array<{ id: string; name: string }>),
    supervisors: ((supervisorsResult.data ?? []) as Array<{
      id: string;
      full_name: string;
    }>).map((profile) => ({ id: profile.id, name: profile.full_name })),
  };
}
