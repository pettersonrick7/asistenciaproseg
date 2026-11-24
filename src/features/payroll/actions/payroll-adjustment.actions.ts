"use server";

import { revalidatePath } from "next/cache";

import { writeAuditLog } from "@/lib/audit";
import { getSessionState } from "@/lib/auth/guards";
import { canManageEmployees } from "@/lib/auth/permissions";
import {
  createPayrollAdjustment,
  getPayrollAdjustment,
  updateAdjustmentStatus,
} from "@/features/payroll/infrastructure/payroll-adjustment-repository";
import { payrollAdjustmentSchema } from "@/features/payroll/schemas/payroll-adjustment.schema";

export type PayrollAdjustmentActionState = {
  status: "idle" | "error" | "success";
  message?: string;
};

export async function createPayrollAdjustmentAction(
  _previousState: PayrollAdjustmentActionState,
  formData: FormData,
): Promise<PayrollAdjustmentActionState> {
  const state = await getSessionState();

  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }

  if (!canManageEmployees(state.profile.role)) {
    return { status: "error", message: "No tienes permisos para crear ajustes de nómina." };
  }

  const parsed = payrollAdjustmentSchema.safeParse({
    payroll_week_id: formData.get("payroll_week_id"),
    employee_hr_id: formData.get("employee_hr_id"),
    concept_code: formData.get("concept_code"),
    description: formData.get("description"),
    amount: formData.get("amount"),
    direction: formData.get("direction"),
    reason: formData.get("reason"),
  });

  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  }

  const { data, error } = await createPayrollAdjustment({
    payroll_week_id: parsed.data.payroll_week_id,
    employee_hr_id: parsed.data.employee_hr_id,
    concept_code: parsed.data.concept_code,
    description: parsed.data.description,
    amount: parsed.data.amount,
    direction: parsed.data.direction,
    reason: parsed.data.reason,
    status: "pending",
    created_by: state.profile.id,
  });

  if (error || !data) {
    return { status: "error", message: error ?? "No se pudo crear el ajuste." };
  }

  await writeAuditLog({
    actorId: state.profile.id,
    action: "payroll_adjustment.created",
    entityTable: "payroll_adjustments",
    entityId: data.id,
    after: { concept_code: data.concept_code, amount: data.amount, direction: data.direction },
  });

  revalidatePath(`/admin/payroll/weeks/${parsed.data.payroll_week_id}`);
  revalidatePath("/admin/payroll/weeks");

  return { status: "success", message: "Ajuste creado. Pendiente de aprobación." };
}

export async function approvePayrollAdjustmentAction(
  _previousState: PayrollAdjustmentActionState,
  formData: FormData,
): Promise<PayrollAdjustmentActionState> {
  const state = await getSessionState();

  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }

  if (!canManageEmployees(state.profile.role)) {
    return { status: "error", message: "No tienes permisos para aprobar ajustes." };
  }

  const id = String(formData.get("id") ?? "");
  if (!id) {
    return { status: "error", message: "ID de ajuste no válido." };
  }

  const adjustment = await getPayrollAdjustment(id);
  if (!adjustment) {
    return { status: "error", message: "El ajuste no existe." };
  }
  if (adjustment.status !== "pending") {
    return { status: "error", message: "El ajuste ya fue revisado." };
  }
  if (adjustment.created_by === state.profile.id) {
    return { status: "error", message: "No puedes aprobar un ajuste creado por ti." };
  }

  const { error } = await updateAdjustmentStatus(id, "approved", state.profile.id);
  if (error) {
    return { status: "error", message: error };
  }

  await writeAuditLog({
    actorId: state.profile.id,
    action: "payroll_adjustment.approved",
    entityTable: "payroll_adjustments",
    entityId: id,
  });

  revalidatePath(`/admin/payroll/weeks/${adjustment.payroll_week_id}`);
  revalidatePath("/admin/payroll/weeks");

  return { status: "success", message: "Ajuste aprobado." };
}

export async function rejectPayrollAdjustmentAction(
  _previousState: PayrollAdjustmentActionState,
  formData: FormData,
): Promise<PayrollAdjustmentActionState> {
  const state = await getSessionState();

  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }

  if (!canManageEmployees(state.profile.role)) {
    return { status: "error", message: "No tienes permisos para rechazar ajustes." };
  }

  const id = String(formData.get("id") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();

  if (!id) {
    return { status: "error", message: "ID de ajuste no válido." };
  }

  if (reason.length < 5) {
    return { status: "error", message: "El motivo de rechazo debe tener al menos 5 caracteres." };
  }

  const adjustment = await getPayrollAdjustment(id);
  if (!adjustment) {
    return { status: "error", message: "El ajuste no existe." };
  }
  if (adjustment.status !== "pending") {
    return { status: "error", message: "El ajuste ya fue revisado." };
  }

  const { error } = await updateAdjustmentStatus(id, "rejected", state.profile.id, reason);
  if (error) {
    return { status: "error", message: error };
  }

  await writeAuditLog({
    actorId: state.profile.id,
    action: "payroll_adjustment.rejected",
    entityTable: "payroll_adjustments",
    entityId: id,
    after: { reason },
  });

  revalidatePath(`/admin/payroll/weeks/${adjustment.payroll_week_id}`);
  revalidatePath("/admin/payroll/weeks");

  return { status: "success", message: "Ajuste rechazado." };
}

export async function voidPayrollAdjustmentAction(
  _previousState: PayrollAdjustmentActionState,
  formData: FormData,
): Promise<PayrollAdjustmentActionState> {
  const state = await getSessionState();

  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }

  if (state.profile.role !== "admin") {
    return { status: "error", message: "Solo administradores pueden anular ajustes." };
  }

  const id = String(formData.get("id") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();

  if (!id) {
    return { status: "error", message: "ID de ajuste no válido." };
  }

  if (reason.length < 5) {
    return { status: "error", message: "El motivo de anulación debe tener al menos 5 caracteres." };
  }

  const adjustment = await getPayrollAdjustment(id);
  if (!adjustment) {
    return { status: "error", message: "El ajuste no existe." };
  }
  if (adjustment.status !== "approved" && adjustment.status !== "rejected") {
    return { status: "error", message: "Solo se puede anular un ajuste revisado." };
  }

  const { error } = await updateAdjustmentStatus(
    id,
    "voided",
    state.profile.id,
    reason,
    adjustment.status,
  );
  if (error) {
    return { status: "error", message: error };
  }

  await writeAuditLog({
    actorId: state.profile.id,
    action: "payroll_adjustment.voided",
    entityTable: "payroll_adjustments",
    entityId: id,
    after: { reason },
  });

  revalidatePath(`/admin/payroll/weeks/${adjustment.payroll_week_id}`);
  revalidatePath("/admin/payroll/weeks");

  return { status: "success", message: "Ajuste anulado." };
}