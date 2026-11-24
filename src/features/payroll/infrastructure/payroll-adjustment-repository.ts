import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { PayrollAdjustment } from "@/types/database";

export async function createPayrollAdjustment(
  input: Omit<PayrollAdjustment, "id" | "created_at" | "updated_at" | "approved_by" | "approved_at" | "rejected_by" | "rejected_at" | "rejection_reason" | "voided_by" | "voided_at" | "void_reason">,
): Promise<{ data: PayrollAdjustment | null; error: string | null }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payroll_adjustments")
    .insert(input)
    .select("*")
    .single();

  if (error) {
    console.error("No se pudo crear el ajuste de nómina", { code: error.code });
    return { data: null, error: error.message };
  }

  return { data, error: null };
}

export async function getPayrollAdjustments(
  payrollWeekId: string,
): Promise<PayrollAdjustment[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payroll_adjustments")
    .select("*")
    .eq("payroll_week_id", payrollWeekId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("No se pudo cargar los ajustes de nómina", { code: error.code });
    return [];
  }

  return data ?? [];
}

export async function getPayrollAdjustment(
  id: string,
): Promise<PayrollAdjustment | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payroll_adjustments")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("No se pudo cargar el ajuste de nómina", { id, code: error.code });
    return null;
  }
  return data;
}

export async function getApprovedAdjustments(
  payrollWeekId: string,
  employeeHrId: string,
): Promise<PayrollAdjustment[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payroll_adjustments")
    .select("*")
    .eq("payroll_week_id", payrollWeekId)
    .eq("employee_hr_id", employeeHrId)
    .eq("status", "approved")
    .order("created_at");

  if (error) {
    console.error("No se pudo cargar los ajustes aprobados", { code: error.code });
    return [];
  }

  return data ?? [];
}

export async function updateAdjustmentStatus(
  id: string,
  status: PayrollAdjustment["status"],
  actorId: string,
  reason?: string,
  expectedStatus: PayrollAdjustment["status"] = "pending",
): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const now = new Date().toISOString();

  const updates: Record<string, unknown> = {
    status,
    updated_at: now,
  };

  if (status === "approved") {
    updates.approved_by = actorId;
    updates.approved_at = now;
  } else if (status === "rejected") {
    updates.rejected_by = actorId;
    updates.rejected_at = now;
    if (reason) updates.rejection_reason = reason;
  } else if (status === "voided") {
    updates.voided_by = actorId;
    updates.voided_at = now;
    if (reason) updates.void_reason = reason;
  }

  const { data: updated, error } = await supabase
    .from("payroll_adjustments")
    .update(updates as never)
    .eq("id", id)
    .eq("status", expectedStatus)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("No se pudo actualizar el estado del ajuste", { id, code: error.code });
    return { error: error.message };
  }
  if (!updated) {
    return { error: "El ajuste ya cambió o fue revisado por otra persona." };
  }

  return { error: null };
}