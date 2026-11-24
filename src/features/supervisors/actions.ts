"use server";

import { revalidatePath } from "next/cache";

import {
  configError,
  configSuccess,
  getConfigContext,
  type ConfigActionState,
} from "@/features/admin/config";
import {
  createSupervisorAssignmentSchema,
  supervisorAssignmentIdSchema,
} from "@/features/supervisors/schemas";
import { writeAuditLog } from "@/lib/audit";
import { formatDateInputValue } from "@/lib/utils";

function revalidateSupervisorPaths() {
  revalidatePath("/admin/supervisors");
  revalidatePath("/supervisor/team");
  revalidatePath("/supervisor/review");
  revalidatePath("/supervisor/incidents");
}

function assignmentWriteError(code: string | undefined): string {
  if (code === "23505") {
    return "Ya existe una asignación abierta entre estas dos personas.";
  }

  if (code === "23514") {
    return "El supervisor o el empleado ya no está activo con el rol correcto.";
  }

  return "No se pudo guardar la asignación. Inténtalo de nuevo.";
}

export async function createSupervisorAssignmentAction(
  _previousState: ConfigActionState,
  formData: FormData,
): Promise<ConfigActionState> {
  const parsed = createSupervisorAssignmentSchema.safeParse({
    supervisor_id: formData.get("supervisor_id"),
    employee_id: formData.get("employee_id"),
    active_from: formData.get("active_from"),
  });

  if (!parsed.success) {
    return configError(parsed.error.issues[0]?.message ?? "Revisa los datos.");
  }

  const context = await getConfigContext();

  if ("error" in context) {
    return configError(context.error);
  }

  const { profile, supabase } = context;

  const { data: supervisor } = await supabase
    .from("profiles")
    .select("id, full_name, role, active")
    .eq("id", parsed.data.supervisor_id)
    .maybeSingle();

  if (
    !supervisor ||
    supervisor.role !== "supervisor" ||
    !supervisor.active
  ) {
    return configError("Selecciona un supervisor activo.");
  }

  const { data: employee } = await supabase
    .from("profiles")
    .select("id, full_name, role, active")
    .eq("id", parsed.data.employee_id)
    .maybeSingle();

  if (!employee || employee.role !== "employee" || !employee.active) {
    return configError("Selecciona un empleado activo.");
  }

  const { data: assignment, error } = await supabase
    .from("supervisor_assignments")
    .insert({
      supervisor_id: supervisor.id,
      employee_id: employee.id,
      active_from: parsed.data.active_from,
    })
    .select("*")
    .single();

  if (error || !assignment) {
    console.error("No se pudo crear la asignación de supervisor", {
      supervisorId: supervisor.id,
      employeeId: employee.id,
      code: error?.code,
    });
    return configError(assignmentWriteError(error?.code));
  }

  await writeAuditLog({
    actorId: profile.id,
    action: "supervisor_assignment.created",
    entityTable: "supervisor_assignments",
    entityId: assignment.id,
    after: {
      supervisor_id: assignment.supervisor_id,
      employee_id: assignment.employee_id,
      active_from: assignment.active_from,
      active_to: assignment.active_to,
    },
  });

  revalidateSupervisorPaths();

  return configSuccess("Asignación creada.");
}

export async function endSupervisorAssignmentAction(
  _previousState: ConfigActionState,
  formData: FormData,
): Promise<ConfigActionState> {
  const parsed = supervisorAssignmentIdSchema.safeParse(
    formData.get("assignment_id"),
  );

  if (!parsed.success) {
    return configError("La asignación no es válida.");
  }

  const context = await getConfigContext();

  if ("error" in context) {
    return configError(context.error);
  }

  const { profile, supabase } = context;
  const { data: before } = await supabase
    .from("supervisor_assignments")
    .select("*")
    .eq("id", parsed.data)
    .maybeSingle();

  if (!before) {
    return configError("No se encontró la asignación.");
  }

  if (before.active_to !== null) {
    return configSuccess("La asignación ya estaba finalizada.");
  }

  const today = formatDateInputValue(new Date());
  const activeTo = before.active_from > today ? before.active_from : today;

  const { error } = await supabase
    .from("supervisor_assignments")
    .update({ active_to: activeTo })
    .eq("id", before.id);

  if (error) {
    console.error("No se pudo finalizar la asignación de supervisor", {
      assignmentId: before.id,
      code: error.code,
    });
    return configError("No se pudo finalizar la asignación. Inténtalo de nuevo.");
  }

  await writeAuditLog({
    actorId: profile.id,
    action: "supervisor_assignment.ended",
    entityTable: "supervisor_assignments",
    entityId: before.id,
    before: {
      supervisor_id: before.supervisor_id,
      employee_id: before.employee_id,
      active_from: before.active_from,
      active_to: before.active_to,
    },
    after: {
      supervisor_id: before.supervisor_id,
      employee_id: before.employee_id,
      active_from: before.active_from,
      active_to: activeTo,
    },
  });

  revalidateSupervisorPaths();

  return configSuccess("Asignación finalizada.");
}

export async function deleteSupervisorAssignmentAction(
  _previousState: ConfigActionState,
  formData: FormData,
): Promise<ConfigActionState> {
  const parsed = supervisorAssignmentIdSchema.safeParse(
    formData.get("assignment_id"),
  );

  if (!parsed.success) {
    return configError("La asignación no es válida.");
  }

  const context = await getConfigContext();

  if ("error" in context) {
    return configError(context.error);
  }

  const { profile, supabase } = context;
  const { data: before } = await supabase
    .from("supervisor_assignments")
    .select("*")
    .eq("id", parsed.data)
    .maybeSingle();

  if (!before) {
    return configError("No se encontró la asignación.");
  }

  const { error } = await supabase
    .from("supervisor_assignments")
    .delete()
    .eq("id", before.id);

  if (error) {
    console.error("No se pudo eliminar la asignación de supervisor", {
      assignmentId: before.id,
      code: error.code,
    });
    return configError("No se pudo eliminar la asignación. Inténtalo de nuevo.");
  }

  await writeAuditLog({
    actorId: profile.id,
    action: "supervisor_assignment.deleted",
    entityTable: "supervisor_assignments",
    entityId: before.id,
    before: {
      supervisor_id: before.supervisor_id,
      employee_id: before.employee_id,
      active_from: before.active_from,
      active_to: before.active_to,
    },
  });

  revalidateSupervisorPaths();

  return configSuccess("Asignación eliminada.");
}
