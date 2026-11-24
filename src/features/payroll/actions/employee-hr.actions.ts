"use server";

import { revalidatePath } from "next/cache";

import { writeAuditLog } from "@/lib/audit";
import { getSessionState } from "@/lib/auth/guards";
import { canManageEmployees } from "@/lib/auth/permissions";
import {
  createEmployeeHr,
  updateEmployeeHr,
} from "@/features/payroll/infrastructure/employee-hr-repository";
import { employeeHrSchema } from "@/features/payroll/schemas/employee-hr.schema";

export type EmployeeHrActionState = {
  status: "idle" | "error" | "success";
  message?: string;
};

export async function createEmployeeHrAction(
  _previousState: EmployeeHrActionState,
  formData: FormData,
): Promise<EmployeeHrActionState> {
  const state = await getSessionState();

  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }

  if (!canManageEmployees(state.profile.role)) {
    return { status: "error", message: "No tienes permisos para gestionar empleados HR." };
  }

  const parsed = employeeHrSchema.safeParse({
    profile_id: formData.get("profile_id") || null,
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
  });

  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  }

  const { data, error } = await createEmployeeHr({
    profile_id: parsed.data.profile_id ?? null,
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
    tax_identifier: parsed.data.tax_identifier ?? null,
    created_by: state.profile.id,
    updated_by: state.profile.id,
  });

  if (error || !data) {
    return { status: "error", message: error ?? "No se pudo crear el empleado HR." };
  }

  await writeAuditLog({
    actorId: state.profile.id,
    action: "employee_hr.created",
    entityTable: "employee_hr",
    entityId: data.id,
    after: { employee_code: data.employee_code, full_name: data.full_name },
  });

  revalidatePath("/admin/payroll/employees");

  return { status: "success", message: "Empleado HR creado correctamente." };
}

export async function updateEmployeeHrAction(
  _previousState: EmployeeHrActionState,
  formData: FormData,
): Promise<EmployeeHrActionState> {
  const state = await getSessionState();

  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }

  if (!canManageEmployees(state.profile.role)) {
    return { status: "error", message: "No tienes permisos para gestionar empleados HR." };
  }

  const id = String(formData.get("id") ?? "");
  if (!id) {
    return { status: "error", message: "ID de empleado no válido." };
  }

  const parsed = employeeHrSchema.safeParse({
    id,
    profile_id: formData.get("profile_id") || null,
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
  });

  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  }

  const { data, error } = await updateEmployeeHr(id, {
    profile_id: parsed.data.profile_id ?? null,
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
    tax_identifier: parsed.data.tax_identifier ?? null,
    updated_by: state.profile.id,
  });

  if (error || !data) {
    return { status: "error", message: error ?? "No se pudo actualizar el empleado HR." };
  }

  await writeAuditLog({
    actorId: state.profile.id,
    action: "employee_hr.updated",
    entityTable: "employee_hr",
    entityId: data.id,
    after: { employee_code: data.employee_code, full_name: data.full_name },
  });

  revalidatePath("/admin/payroll/employees");
  revalidatePath(`/admin/payroll/employees/${id}`);

  return { status: "success", message: "Empleado HR actualizado correctamente." };
}