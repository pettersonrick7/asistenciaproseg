"use server";

import { revalidatePath } from "next/cache";

import { writeAuditLog } from "@/lib/audit";
import { getSessionState } from "@/lib/auth/guards";
import { canManageEmployees } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { employeeHrSchema } from "@/features/payroll/schemas/employee-hr.schema";
import type { Database, Json, PayrollDayStatus } from "@/types/database";

export type EmployeeDetailActionState = {
  status: "idle" | "error" | "success";
  message?: string;
};

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

const allowedManualStatuses: PayrollDayStatus[] = [
  "worked",
  "rest_day",
  "worked_on_rest_day",
  "holiday_not_worked",
  "holiday_worked",
  "justified_absence",
  "unjustified_absence",
  "incomplete_attendance",
  "pending_capture",
  "manual_review",
];

export async function updateEmployeeHrDetailAction(
  _previousState: EmployeeDetailActionState,
  formData: FormData,
): Promise<EmployeeDetailActionState> {
  const state = await getSessionState();
  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }
  if (!canManageEmployees(state.profile.role)) {
    return { status: "error", message: "No tienes permisos para editar datos laborales." };
  }

  const id = String(formData.get("id") ?? "");
  const expectedUpdatedAt = String(formData.get("expected_updated_at") ?? "");
  if (!id || !expectedUpdatedAt) {
    return { status: "error", message: "Falta la versión del registro. Recarga el empleado." };
  }

  const parsed = employeeHrSchema.safeParse({
    profile_id: null,
    position_id: formData.get("position_id") || null,
    employee_code: formData.get("employee_code"),
    full_name: formData.get("full_name"),
    job_title: formData.get("job_title") || null,
    employment_status: formData.get("employment_status") || "active",
    hire_date: formData.get("hire_date"),
    termination_date: formData.get("termination_date") || null,
    weekly_salary: formData.get("weekly_salary"),
    shift_type: formData.get("shift_type") || null,
    shift_hours_per_day: formData.get("shift_hours_per_day") || 8,
    fixed_rest_day: formData.get("fixed_rest_day") || null,
    infonavit_deduction_type: formData.get("infonavit_deduction_type") || null,
    infonavit_deduction_value: formData.get("infonavit_deduction_value") || null,
    sdi_reference: formData.get("sdi_reference") || null,
    tax_identifier: formData.get("tax_identifier") || null,
    nss: formData.get("nss") || null,
    expected_updated_at: expectedUpdatedAt,
  });
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Revisa los datos laborales." };
  }

  const supabase = await createClient();
  const { data: before } = await supabase
    .from("employee_hr")
    .select("id, profile_id, updated_at, employee_code, full_name, employment_status, weekly_salary, position_id")
    .eq("id", id)
    .maybeSingle();
  if (!before) return { status: "error", message: "El empleado no existe." };
  if (before.updated_at !== expectedUpdatedAt) {
    return { status: "error", message: "El registro cambió mientras lo editabas. Recarga y aplica los cambios de nuevo." };
  }

  const employmentStatusChanged =
    before.employment_status !== parsed.data.employment_status;
  const linkedProfileResult = before.profile_id
    ? await supabase
        .from("profiles")
        .select("id, active")
        .eq("id", before.profile_id)
        .maybeSingle()
    : { data: null, error: null };
  if (linkedProfileResult.error) {
    return {
      status: "error",
      message: "No se pudo verificar la cuenta de acceso vinculada. Inténtalo de nuevo.",
    };
  }
  const linkedProfile = linkedProfileResult.data;

  const write: Database["public"]["Tables"]["employee_hr"]["Update"] = {
    // The linked Auth identity is immutable from this form. Preserve it even
    // when a legacy client omits profile_id from the payload.
    profile_id: before.profile_id,
    employee_code: parsed.data.employee_code,
    full_name: parsed.data.full_name,
    position_id: parsed.data.position_id ?? null,
    job_title: parsed.data.job_title ?? null,
    employment_status: parsed.data.employment_status,
    hire_date: parsed.data.hire_date,
    termination_date: parsed.data.termination_date ?? null,
    weekly_salary: parsed.data.weekly_salary,
    shift_type: parsed.data.shift_type ?? null,
    shift_hours_per_day: parsed.data.shift_hours_per_day,
    fixed_rest_day: parsed.data.fixed_rest_day ?? null,
    infonavit_deduction_type: parsed.data.infonavit_deduction_type ?? null,
    infonavit_deduction_value: parsed.data.infonavit_deduction_value ?? null,
    sdi_reference: parsed.data.sdi_reference ?? null,
    updated_by: state.profile.id,
  };
  // RFC/NSS are sensitive; only administrators may write them. An empty
  // value is not treated as an instruction to erase an existing identifier;
  // erasure requires the explicit checkbox in the form.
  if (state.profile.role === "admin") {
    const taxIdentifier = formString(formData, "tax_identifier");
    const nss = formString(formData, "nss");
    const clearTaxIdentifier = formData.get("clear_tax_identifier") === "on";
    const clearNss = formData.get("clear_nss") === "on";
    if ((taxIdentifier && clearTaxIdentifier) || (nss && clearNss)) {
      return {
        status: "error",
        message: "No indiques un valor y su opción de borrado al mismo tiempo.",
      };
    }
    if (taxIdentifier || clearTaxIdentifier) {
      write.tax_identifier = taxIdentifier || null;
    }
    if (nss || clearNss) {
      write.nss = nss || null;
    }
  }

  const { data: updated, error } = await supabase
    .from("employee_hr")
    .update(write)
    .eq("id", id)
    .eq("updated_at", expectedUpdatedAt)
    .select("id, updated_at")
    .maybeSingle();
  if (error || !updated) {
    return { status: "error", message: error?.message ?? "No se pudo actualizar el empleado. El registro puede haber cambiado." };
  }

  let authSyncWarning: string | null = null;
  if (employmentStatusChanged && linkedProfile) {
    const accessShouldBeActive = parsed.data.employment_status === "active";
    if (linkedProfile.active !== accessShouldBeActive) {
      const { error: profileError } = await supabase
        .from("profiles")
        .update({ active: accessShouldBeActive })
        .eq("id", linkedProfile.id);
      if (profileError) {
        const { error: rollbackError } = await supabase
          .from("employee_hr")
          .update({
            employment_status: before.employment_status,
            updated_by: state.profile.id,
          })
          .eq("id", id)
          .eq("updated_at", updated.updated_at);
        return {
          status: "error",
          message: rollbackError
            ? "No se pudo sincronizar el acceso y tampoco se pudo revertir el estado laboral. Revisa el expediente antes de continuar."
            : "No se pudo sincronizar el acceso; se restauró el estado laboral anterior.",
        };
      }
    }

    try {
      const admin = createAdminClient();
      const { error: authError } = await admin.auth.admin.updateUserById(
        linkedProfile.id,
        {
          ban_duration: accessShouldBeActive
            ? "none"
            : "876000h",
        },
      );
      if (authError) {
        authSyncWarning =
          "Los datos laborales se guardaron, pero Auth no pudo sincronizar el acceso. Revisa la cuenta antes de operar.";
      }
    } catch {
      authSyncWarning =
        "Los datos laborales se guardaron, pero Auth no pudo sincronizar el acceso. Revisa la cuenta antes de operar.";
    }
  }

  await writeAuditLog({
    actorId: state.profile.id,
    action: "employee_hr.updated",
    entityTable: "employee_hr",
    entityId: id,
    before: before,
    after: { ...write, updated_at: updated.updated_at } as Json,
  });
  revalidatePath(`/admin/payroll/employees/${id}`);
  revalidatePath("/admin/payroll/employees");
  return {
    status: authSyncWarning ? "error" : "success",
    message:
      authSyncWarning ??
      "Datos laborales actualizados y acceso sincronizado.",
  };
}

export async function createEmployeeTermAction(
  _previousState: EmployeeDetailActionState,
  formData: FormData,
): Promise<EmployeeDetailActionState> {
  const state = await getSessionState();
  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }
  if (!canManageEmployees(state.profile.role)) {
    return { status: "error", message: "No tienes permisos para registrar condiciones laborales." };
  }
  const employeeHrId = String(formData.get("employee_hr_id") ?? "");
  const effectiveFrom = String(formData.get("effective_from") ?? "");
  const effectiveTo = String(formData.get("effective_to") || "");
  const salary = Number(formData.get("weekly_salary"));
  if (!employeeHrId || !/^\d{4}-\d{2}-\d{2}$/.test(effectiveFrom)) {
    return { status: "error", message: "Empleado y fecha de vigencia son obligatorios." };
  }
  if (!Number.isFinite(salary) || salary < 0) {
    return { status: "error", message: "El salario no es válido." };
  }
  if (effectiveTo && effectiveTo < effectiveFrom) {
    return { status: "error", message: "La fecha final no puede ser anterior a la inicial." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("employee_hr_terms").insert({
    employee_hr_id: employeeHrId,
    effective_from: effectiveFrom,
    effective_to: effectiveTo || null,
    position_id: formString(formData, "position_id") || null,
    job_title: formString(formData, "job_title") || null,
    weekly_salary: salary,
    salary_basis: formString(formData, "salary_basis") || "weekly",
    shift_type: formString(formData, "shift_type") || null,
    shift_hours_per_day: Number(formString(formData, "shift_hours_per_day") || 8),
    fixed_rest_day: formString(formData, "fixed_rest_day")
      ? Number(formString(formData, "fixed_rest_day"))
      : null,
    created_by: state.profile.id,
    updated_by: state.profile.id,
  });
  if (error) {
    return { status: "error", message: error.message.includes("overlap") ? "Las condiciones se traslapan con otro periodo." : error.message };
  }
  await writeAuditLog({
    actorId: state.profile.id,
    action: "employee_hr.term_created",
    entityTable: "employee_hr_terms",
    entityId: employeeHrId,
    after: { effective_from: effectiveFrom, effective_to: effectiveTo || null, weekly_salary: salary },
  });
  revalidatePath(`/admin/payroll/employees/${employeeHrId}`);
  return { status: "success", message: "Condiciones laborales registradas." };
}

export async function overridePayrollDayAction(
  _previousState: EmployeeDetailActionState,
  formData: FormData,
): Promise<EmployeeDetailActionState> {
  const state = await getSessionState();
  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }
  if (!canManageEmployees(state.profile.role)) {
    return { status: "error", message: "No tienes permisos para resolver días de nómina." };
  }
  const weekId = String(formData.get("payroll_week_id") ?? "");
  const employeeHrId = String(formData.get("employee_hr_id") ?? "");
  const workDate = String(formData.get("work_date") ?? "");
  const status = String(formData.get("day_status") ?? "") as PayrollDayStatus;
  const reason = String(formData.get("reason") ?? "").trim();
  const workedHoursRaw = formString(formData, "worked_hours");
  const scheduledHoursRaw = formString(formData, "scheduled_hours");
  const workedHours = workedHoursRaw ? Number(workedHoursRaw) : null;
  const scheduledHours = scheduledHoursRaw ? Number(scheduledHoursRaw) : null;
  if (!weekId || !employeeHrId || !/^\d{4}-\d{2}-\d{2}$/.test(workDate)) {
    return { status: "error", message: "La entrada de día no es válida." };
  }
  if (!allowedManualStatuses.includes(status)) {
    return { status: "error", message: "El estado indicado no es válido." };
  }
  if (reason.length < 10) {
    return { status: "error", message: "El motivo debe tener al menos 10 caracteres." };
  }
  if (
    (workedHours !== null && (!Number.isFinite(workedHours) || workedHours < 0 || workedHours > 24)) ||
    (scheduledHours !== null && (!Number.isFinite(scheduledHours) || scheduledHours < 0 || scheduledHours > 24))
  ) {
    return { status: "error", message: "Las horas deben estar entre 0 y 24." };
  }
  if (status === "worked" && workedHours !== null && workedHours <= 0) {
    return { status: "error", message: "Un día trabajado requiere horas trabajadas mayores que cero." };
  }

  const supabase = await createClient();
  const [{ data: entry }, { data: week }] = await Promise.all([
    supabase
      .from("payroll_day_entries")
      .select("id, status_source, notes, worked_hours, scheduled_hours")
      .eq("payroll_week_id", weekId)
      .eq("employee_hr_id", employeeHrId)
      .eq("work_date", workDate)
      .maybeSingle(),
    supabase
      .from("payroll_weeks")
      .select("id, status")
      .eq("id", weekId)
      .maybeSingle(),
  ]);
  if (!entry) return { status: "error", message: "No existe la entrada de día indicada." };
  if (!week) return { status: "error", message: "La semana de nómina no existe." };
  if (week.status === "closed") {
    return { status: "error", message: "La semana de nómina está cerrada y no admite resoluciones." };
  }

  const { error } = await supabase
    .from("payroll_day_entries")
    .update({
      day_status: status,
      status_source: "rh_manual",
      notes: reason,
      worked_hours: workedHours ?? entry.worked_hours,
      scheduled_hours: scheduledHours ?? entry.scheduled_hours,
      reviewed_by: state.profile.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", entry.id)
    .select("id")
    .maybeSingle();
  if (error) return { status: "error", message: error.message };

  await writeAuditLog({
    actorId: state.profile.id,
    action: "payroll_day.manual_override",
    entityTable: "payroll_day_entries",
    entityId: entry.id,
    before: entry,
    after: { day_status: status, reason },
  });
  revalidatePath(`/admin/payroll/weeks/${weekId}`);
  revalidatePath(`/admin/payroll/employees/${employeeHrId}`);
  return { status: "success", message: "Resolución manual registrada. La revisión queda obsoleta y debe recalcularse." };
}
