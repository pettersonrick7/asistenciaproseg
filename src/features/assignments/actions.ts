"use server";

import { revalidatePath } from "next/cache";

import {
  configError,
  configSuccess,
  getConfigContext,
  type ConfigActionState,
} from "@/features/admin/config";
import { employeeSitesSchema } from "@/features/assignments/schemas";
import { writeAuditLog } from "@/lib/audit";

function siteAssignmentErrorMessage(message: string): string {
  if (message.includes("employee_site_in_use_by_schedule")) {
    return "No puedes quitar esa estación porque tiene un horario asociado. Elimina o cambia el horario primero.";
  }

  if (message.includes("employee_site_in_use_by_exception")) {
    return "No puedes quitar esa estación porque tiene una excepción asociada. Elimina o cambia la excepción primero.";
  }

  return "No se pudieron guardar las estaciones del empleado. Inténtalo de nuevo.";
}

export async function setEmployeeSitesAction(
  _previousState: ConfigActionState,
  formData: FormData,
): Promise<ConfigActionState> {
  const parsed = employeeSitesSchema.safeParse({
    employee_id: formData.get("employee_id"),
    site_ids: formData.getAll("site_ids").map(String),
  });

  if (!parsed.success) {
    return configError(parsed.error.issues[0]?.message ?? "Revisa los datos.");
  }

  const context = await getConfigContext();

  if ("error" in context) {
    return configError(context.error);
  }

  const { profile, supabase } = context;
  const { data: employee } = await supabase
    .from("profiles")
    .select("id, full_name, role")
    .eq("id", parsed.data.employee_id)
    .maybeSingle();

  if (!employee || employee.role !== "employee") {
    return configError("No se encontró una cuenta de empleado válida.");
  }

  const { data: beforeAssignments } = await supabase
    .from("employee_sites")
    .select("site_id")
    .eq("employee_id", employee.id);

  const beforeSiteIds = (beforeAssignments ?? []).map(
    (assignment) => assignment.site_id,
  );

  const { error } = await supabase.rpc("set_employee_sites", {
    p_employee_id: employee.id,
    p_site_ids: parsed.data.site_ids,
  });

  if (error) {
    console.error("No se pudieron actualizar las estaciones del empleado", {
      employeeId: employee.id,
      code: error.code,
      message: error.message,
    });

    return configError(siteAssignmentErrorMessage(error.message));
  }

  await writeAuditLog({
    actorId: profile.id,
    action: "employee_sites.updated",
    entityTable: "employee_sites",
    entityId: employee.id,
    before: { site_ids: beforeSiteIds },
    after: { site_ids: parsed.data.site_ids },
  });

  revalidatePath("/admin/assignments");
  revalidatePath("/admin/schedules");
  revalidatePath("/admin/schedule-exceptions");

  return configSuccess("Estaciones actualizadas.");
}
