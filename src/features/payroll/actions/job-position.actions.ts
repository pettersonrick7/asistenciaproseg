"use server";

import { revalidatePath } from "next/cache";

import { writeAuditLog } from "@/lib/audit";
import { getSessionState } from "@/lib/auth/guards";
import { canManageEmployees } from "@/lib/auth/permissions";
import { createJobPosition, updateJobPosition } from "@/features/payroll/infrastructure/job-position-repository";
import { jobPositionSchema } from "@/features/payroll/schemas/job-position.schema";

export type JobPositionActionState = {
  status: "idle" | "error" | "success";
  message?: string;
};

export async function createJobPositionAction(
  _previousState: JobPositionActionState,
  formData: FormData,
): Promise<JobPositionActionState> {
  const state = await getSessionState();
  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }
  if (!canManageEmployees(state.profile.role)) {
    return { status: "error", message: "No tienes permisos para crear puestos." };
  }

  const parsed = jobPositionSchema.safeParse({
    code: formData.get("code"),
    title: formData.get("title"),
    department: formData.get("department") || null,
    description: formData.get("description") || null,
    active: formData.get("active") === "true",
  });

  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  }

  const { data, error } = await createJobPosition({
    code: parsed.data.code,
    title: parsed.data.title,
    department: parsed.data.department ?? null,
    description: parsed.data.description ?? null,
    active: parsed.data.active,
    created_by: state.profile.id,
    updated_by: state.profile.id,
  });

  if (error || !data) {
    return { status: "error", message: error ?? "No se pudo crear el puesto." };
  }

  await writeAuditLog({
    actorId: state.profile.id,
    action: "job_position.created",
    entityTable: "job_positions",
    entityId: data.id,
    after: { code: data.code, title: data.title },
  });

  revalidatePath("/admin/payroll/positions");

  return { status: "success", message: "Puesto creado correctamente." };
}

export async function updateJobPositionAction(
  _previousState: JobPositionActionState,
  formData: FormData,
): Promise<JobPositionActionState> {
  const state = await getSessionState();
  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }
  if (!canManageEmployees(state.profile.role)) {
    return { status: "error", message: "No tienes permisos para editar puestos." };
  }

  const id = String(formData.get("id") ?? "");
  if (!id) return { status: "error", message: "ID de puesto no válido." };

  const parsed = jobPositionSchema.safeParse({
    id,
    code: formData.get("code"),
    title: formData.get("title"),
    department: formData.get("department") || null,
    description: formData.get("description") || null,
    active: formData.get("active") === "true",
  });

  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  }

  const { data, error } = await updateJobPosition(id, {
    code: parsed.data.code,
    title: parsed.data.title,
    department: parsed.data.department ?? null,
    description: parsed.data.description ?? null,
    active: parsed.data.active,
    updated_by: state.profile.id,
  });

  if (error || !data) {
    return { status: "error", message: error ?? "No se pudo actualizar el puesto." };
  }

  await writeAuditLog({
    actorId: state.profile.id,
    action: "job_position.updated",
    entityTable: "job_positions",
    entityId: data.id,
    after: { code: data.code, title: data.title, active: data.active },
  });

  revalidatePath("/admin/payroll/positions");

  return { status: "success", message: "Puesto actualizado correctamente." };
}