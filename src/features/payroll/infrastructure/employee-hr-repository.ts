import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { EmployeeHr } from "@/types/database";

const PUBLIC_EMPLOYEE_COLUMNS =
  "id, profile_id, employee_code, full_name, position_id, job_title, employment_status, hire_date, termination_date, weekly_salary, shift_type, shift_hours_per_day, fixed_rest_day, infonavit_deduction_type, infonavit_deduction_value, sdi_reference, created_at, updated_at, created_by, updated_by";

type EmployeeHrWrite = Omit<
  EmployeeHr,
  "id" | "created_at" | "updated_at" | "tax_identifier" | "nss"
> &
  Partial<Pick<EmployeeHr, "tax_identifier" | "nss">>;

function withoutSensitiveFields<T extends object>(
  row: T,
): T & { tax_identifier: null; nss: null } {
  return { ...row, tax_identifier: null, nss: null };
}

export async function listEmployeeHr(): Promise<EmployeeHr[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employee_hr")
    .select(PUBLIC_EMPLOYEE_COLUMNS)
    .order("full_name");

  if (error) {
    console.error("No se pudo cargar la lista de empleados HR", { code: error.code });
    return [];
  }

  return (data ?? []).map((row) => withoutSensitiveFields(row)) as EmployeeHr[];
}

export async function getEmployeeHr(id: string): Promise<EmployeeHr | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employee_hr")
    .select(PUBLIC_EMPLOYEE_COLUMNS)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("No se pudo cargar el empleado HR", { id, code: error.code });
    return null;
  }

  return data ? (withoutSensitiveFields(data) as EmployeeHr) : null;
}

export async function getEmployeeHrByProfileId(profileId: string): Promise<EmployeeHr | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employee_hr")
    .select(PUBLIC_EMPLOYEE_COLUMNS)
    .eq("profile_id", profileId)
    .maybeSingle();

  if (error) {
    console.error("No se pudo cargar el empleado HR por perfil", { profileId, code: error.code });
    return null;
  }

  return data ? (withoutSensitiveFields(data) as EmployeeHr) : null;
}

export async function createEmployeeHr(
  input: EmployeeHrWrite,
): Promise<{ data: EmployeeHr | null; error: string | null }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employee_hr")
    .insert(input)
    .select(PUBLIC_EMPLOYEE_COLUMNS)
    .single();

  if (error) {
    console.error("No se pudo crear el empleado HR", { code: error.code });
    return { data: null, error: error.message };
  }

  return { data: withoutSensitiveFields(data) as EmployeeHr, error: null };
}

export async function updateEmployeeHr(
  id: string,
  input: Partial<EmployeeHrWrite>,
): Promise<{ data: EmployeeHr | null; error: string | null }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employee_hr")
    .update(input)
    .eq("id", id)
    .select(PUBLIC_EMPLOYEE_COLUMNS)
    .single();

  if (error) {
    console.error("No se pudo actualizar el empleado HR", { id, code: error.code });
    return { data: null, error: error.message };
  }

  return { data: withoutSensitiveFields(data) as EmployeeHr, error: null };
}

/** Sensitive fiscal fields are only available through the admin-only RPC. */
export async function getEmployeeHrSensitive(
  id: string,
): Promise<{ tax_identifier: string | null; nss: string | null } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_employee_hr_sensitive", {
    p_employee_hr_id: id,
  });
  if (error) {
    console.error("No se pudo cargar la información sensible del empleado", {
      id,
      code: error.code,
    });
    return null;
  }
  const row = (data ?? {}) as Record<string, unknown>;
  return {
    tax_identifier: typeof row.tax_identifier === "string" ? row.tax_identifier : null,
    nss: typeof row.nss === "string" ? row.nss : null,
  };
}
