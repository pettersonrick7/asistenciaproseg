import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { PayrollWeek, PayrollDayEntry } from "@/types/database";

export async function createPayrollWeek(
  periodStart: string,
  periodEnd: string,
  preparedBy: string,
): Promise<{ data: PayrollWeek | null; error: string | null }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payroll_weeks")
    .insert({
      period_start: periodStart,
      period_end: periodEnd,
      status: "draft",
      prepared_by: preparedBy,
      prepared_at: new Date().toISOString(),
    })
    .select("*")
    .single();

  if (error) {
    console.error("No se pudo crear la semana de nómina", { code: error.code });
    return { data: null, error: error.message };
  }

  return { data, error: null };
}

export async function getPayrollWeek(id: string): Promise<PayrollWeek | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payroll_weeks")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("No se pudo cargar la semana de nómina", { id, code: error.code });
    return null;
  }

  return data;
}

export async function listPayrollWeeks(): Promise<PayrollWeek[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payroll_weeks")
    .select("*")
    .order("period_start", { ascending: false });

  if (error) {
    console.error("No se pudo cargar la lista de semanas de nómina", { code: error.code });
    return [];
  }

  return data ?? [];
}

export async function updatePayrollWeekStatus(
  id: string,
  status: PayrollWeek["status"],
  updatedBy: string,
): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const updates: Record<string, unknown> = { status, updated_at: new Date().toISOString() };

  if (status === "capturing") {
    updates.prepared_at = new Date().toISOString();
    updates.prepared_by = updatedBy;
  } else if (status === "calculating") {
    updates.calculated_at = new Date().toISOString();
    updates.calculated_by = updatedBy;
  }

  const { error } = await supabase
    .from("payroll_weeks")
    .update(updates as never)
    .eq("id", id);

  if (error) {
    console.error("No se pudo actualizar el estado de la semana", { id, code: error.code });
    return { error: error.message };
  }

  return { error: null };
}

export async function upsertPayrollDayEntry(
  entry: Omit<PayrollDayEntry, "id" | "created_at" | "updated_at">,
): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("payroll_day_entries")
    .upsert(entry, { onConflict: "employee_hr_id,work_date" });

  if (error) {
    console.error("No se pudo guardar la entrada de día", { code: error.code });
    return { error: error.message };
  }

  return { error: null };
}

export async function getPayrollDayEntries(
  payrollWeekId: string,
): Promise<PayrollDayEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payroll_day_entries")
    .select("*")
    .eq("payroll_week_id", payrollWeekId)
    .order("work_date");

  if (error) {
    console.error("No se pudo cargar las entradas de día", { code: error.code });
    return [];
  }

  return data ?? [];
}

export async function getPayrollDayEntriesByEmployee(
  employeeHrId: string,
  startDate: string,
  endDate: string,
): Promise<PayrollDayEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payroll_day_entries")
    .select("*")
    .eq("employee_hr_id", employeeHrId)
    .gte("work_date", startDate)
    .lte("work_date", endDate)
    .order("work_date");

  if (error) {
    console.error("No se pudo cargar las entradas de día del empleado", { code: error.code });
    return [];
  }

  return data ?? [];
}