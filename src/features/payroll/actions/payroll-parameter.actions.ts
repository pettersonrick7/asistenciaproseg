"use server";

import { revalidatePath } from "next/cache";

import { writeAuditLog } from "@/lib/audit";
import { getSessionState } from "@/lib/auth/guards";
import { canManageEmployees } from "@/lib/auth/permissions";
import {
  approvePayrollParameterVersion,
  createPayrollParameterVersion,
  retirePayrollParameterVersion,
} from "@/features/payroll/infrastructure/payroll-parameter-repository";
import { payrollParameterVersionSchema } from "@/features/payroll/schemas/payroll-parameter.schema";
import type { Json } from "@/types/database";

export type PayrollParameterActionState = {
  status: "idle" | "error" | "success";
  message?: string;
};

function parseConfiguration(raw: FormDataEntryValue | null): unknown {
  const value = String(raw ?? "").trim();
  if (!value) return {};
  try {
    return JSON.parse(value);
  } catch {
    throw new Error("La configuración debe ser un objeto JSON válido.");
  }
}

export async function createPayrollParameterVersionAction(
  _previousState: PayrollParameterActionState,
  formData: FormData,
): Promise<PayrollParameterActionState> {
  const state = await getSessionState();
  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }
  if (!canManageEmployees(state.profile.role)) {
    return { status: "error", message: "No tienes permisos para gestionar parámetros de nómina." };
  }

  let configuration: unknown;
  try {
    configuration = parseConfiguration(formData.get("configuration"));
  } catch (error) {
    return { status: "error", message: error instanceof Error ? error.message : "Configuración inválida." };
  }

  const parsed = payrollParameterVersionSchema.safeParse({
    scope: formData.get("scope") || "global",
    version: formData.get("version"),
    schema_version: formData.get("schema_version") || 1,
    effective_start: formData.get("effective_start"),
    effective_end: formData.get("effective_end") || null,
    currency: formData.get("currency") || "MXN",
    rounding_mode: formData.get("rounding_mode") || "ROUND_HALF_UP",
    rounding_scale: formData.get("rounding_scale") || 2,
    configuration,
    status: "draft",
    created_note: formData.get("created_note") || null,
  });
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Revisa los parámetros." };
  }
  if (parsed.data.schema_version !== 1) {
    return { status: "error", message: "La versión del esquema de reglas no está soportada." };
  }
  if (parsed.data.effective_end && parsed.data.effective_end < parsed.data.effective_start) {
    return { status: "error", message: "La fecha final debe ser posterior a la fecha inicial." };
  }

  const { data, error } = await createPayrollParameterVersion({
    scope: parsed.data.scope,
    version: parsed.data.version,
    schema_version: parsed.data.schema_version,
    effective_start: parsed.data.effective_start,
    effective_end: parsed.data.effective_end ?? null,
    currency: parsed.data.currency.toUpperCase(),
    rounding_mode: parsed.data.rounding_mode,
    rounding_scale: parsed.data.rounding_scale,
    configuration: parsed.data.configuration as Json,
    status: "draft",
    created_by: state.profile.id,
    created_note: parsed.data.created_note ?? null,
  });
  if (error || !data) {
    return { status: "error", message: error ?? "No se pudo crear la versión de parámetros." };
  }

  await writeAuditLog({
    actorId: state.profile.id,
    action: "payroll_parameter.created",
    entityTable: "payroll_parameter_versions",
    entityId: data.id,
    after: { version: data.version, effective_start: data.effective_start },
  });
  revalidatePath("/admin/payroll/parameters");
  return { status: "success", message: "Borrador de parámetros creado. Aún no puede usarse para cerrar nómina." };
}

export async function approvePayrollParameterVersionAction(
  _previousState: PayrollParameterActionState,
  formData: FormData,
): Promise<PayrollParameterActionState> {
  const state = await getSessionState();
  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }
  if (state.profile.role !== "admin") {
    return { status: "error", message: "Solo un administrador puede aprobar parámetros de nómina." };
  }
  const id = String(formData.get("id") ?? "");
  if (!id) return { status: "error", message: "ID de parámetros inválido." };

  const { data, error } = await approvePayrollParameterVersion(id, state.profile.id);
  if (error || !data) {
    return { status: "error", message: error ?? "No se pudo aprobar la versión de parámetros." };
  }
  await writeAuditLog({
    actorId: state.profile.id,
    action: "payroll_parameter.approved",
    entityTable: "payroll_parameter_versions",
    entityId: data.id,
    after: { version: data.version, checksum: data.checksum },
  });
  revalidatePath("/admin/payroll/parameters");
  return { status: "success", message: "Versión de parámetros aprobada y preservada." };
}

export async function retirePayrollParameterVersionAction(
  _previousState: PayrollParameterActionState,
  formData: FormData,
): Promise<PayrollParameterActionState> {
  const state = await getSessionState();
  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }
  if (state.profile.role !== "admin") {
    return { status: "error", message: "Solo un administrador puede retirar parámetros de nómina." };
  }
  const id = String(formData.get("id") ?? "");
  if (!id) return { status: "error", message: "ID de parámetros inválido." };

  const { data, error } = await retirePayrollParameterVersion(id, state.profile.id);
  if (error || !data) {
    return { status: "error", message: error ?? "No se pudo retirar la versión de parámetros." };
  }
  await writeAuditLog({
    actorId: state.profile.id,
    action: "payroll_parameter.retired",
    entityTable: "payroll_parameter_versions",
    entityId: data.id,
    after: { version: data.version },
  });
  revalidatePath("/admin/payroll/parameters");
  return { status: "success", message: "Versión de parámetros retirada. Las revisiones históricas no cambian." };
}
