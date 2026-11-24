"use server";

import { revalidatePath } from "next/cache";

import {
  configError,
  configSuccess,
  getConfigContext,
  type ConfigActionState,
  type ConfigContext,
} from "@/features/admin/config";
import {
  createScheduleExceptionSchema,
  scheduleExceptionIdSchema,
  updateScheduleExceptionSchema,
} from "@/features/schedule-exceptions/schemas";
import { writeAuditLog } from "@/lib/audit";

function revalidateExceptionPaths() {
  revalidatePath("/admin/schedule-exceptions");
  revalidatePath("/clock");
  revalidatePath("/history");
  revalidatePath("/supervisor/team");
  revalidatePath("/supervisor/review");
}

async function validateExceptionTargets(
  supabase: ConfigContext["supabase"],
  employeeId: string,
  siteId: string | null,
): Promise<string | null> {
  const { data: employee } = await supabase
    .from("profiles")
    .select("id, role, active")
    .eq("id", employeeId)
    .maybeSingle();

  if (!employee || employee.role !== "employee" || !employee.active) {
    return "No se encontró una cuenta de empleado activa.";
  }

  if (!siteId) {
    return null;
  }

  const { data: site } = await supabase
    .from("work_sites")
    .select("id, active")
    .eq("id", siteId)
    .maybeSingle();

  if (!site || !site.active) {
    return "La estación no existe o está inactiva.";
  }

  const { data: assignment } = await supabase
    .from("employee_sites")
    .select("employee_id")
    .eq("employee_id", employeeId)
    .eq("site_id", siteId)
    .maybeSingle();

  if (!assignment) {
    return "La estación no está asignada a esta persona.";
  }

  return null;
}

function exceptionWriteError(code: string | undefined): string {
  if (code === "23505") {
    return "Ya existe una excepción para esa persona en esa fecha. Edita la existente.";
  }

  if (code === "23514") {
    return "La estación no está autorizada para la persona.";
  }

  return "No se pudo guardar la excepción. Inténtalo de nuevo.";
}

function readExceptionPayload(formData: FormData) {
  const kind = formData.get("kind");

  if (kind === "override") {
    return {
      employee_id: formData.get("employee_id"),
      work_date: formData.get("work_date"),
      kind: "override",
      site_id: formData.get("site_id"),
      start_time: formData.get("start_time"),
      end_time: formData.get("end_time"),
      grace_minutes: formData.get("grace_minutes"),
      reason: formData.get("reason") ?? undefined,
    };
  }

  return {
    employee_id: formData.get("employee_id"),
    work_date: formData.get("work_date"),
    kind: "day_off",
    reason: formData.get("reason") ?? undefined,
  };
}

export async function createScheduleExceptionAction(
  _previousState: ConfigActionState,
  formData: FormData,
): Promise<ConfigActionState> {
  const parsed = createScheduleExceptionSchema.safeParse(
    readExceptionPayload(formData),
  );

  if (!parsed.success) {
    return configError(parsed.error.issues[0]?.message ?? "Revisa los datos.");
  }

  const context = await getConfigContext();

  if ("error" in context) {
    return configError(context.error);
  }

  const { profile, supabase } = context;
  const isOverride = parsed.data.kind === "override";
  const siteId = parsed.data.kind === "override" ? parsed.data.site_id : null;
  const targetError = await validateExceptionTargets(
    supabase,
    parsed.data.employee_id,
    siteId,
  );

  if (targetError) {
    return configError(targetError);
  }

  const { data: exception, error } = await supabase
    .from("schedule_exceptions")
    .insert({
      employee_id: parsed.data.employee_id,
      work_date: parsed.data.work_date,
      kind: parsed.data.kind,
      site_id: siteId,
      start_time:
        parsed.data.kind === "override" ? parsed.data.start_time : null,
      end_time: parsed.data.kind === "override" ? parsed.data.end_time : null,
      grace_minutes:
        parsed.data.kind === "override" ? parsed.data.grace_minutes : null,
      reason: parsed.data.reason,
      created_by: profile.id,
    })
    .select("*")
    .single();

  if (error || !exception) {
    console.error("No se pudo crear la excepción", { code: error?.code });
    return configError(exceptionWriteError(error?.code));
  }

  await writeAuditLog({
    actorId: profile.id,
    action: "schedule_exception.created",
    entityTable: "schedule_exceptions",
    entityId: exception.id,
    after: {
      employee_id: exception.employee_id,
      work_date: exception.work_date,
      kind: exception.kind,
      site_id: exception.site_id,
      start_time: exception.start_time,
      end_time: exception.end_time,
      grace_minutes: exception.grace_minutes,
      reason: exception.reason,
    },
  });

  revalidateExceptionPaths();

  return configSuccess(
    isOverride ? "Cambio de turno guardado." : "Descanso guardado.",
  );
}

export async function updateScheduleExceptionAction(
  _previousState: ConfigActionState,
  formData: FormData,
): Promise<ConfigActionState> {
  const parsed = updateScheduleExceptionSchema.safeParse({
    ...readExceptionPayload(formData),
    exception_id: formData.get("exception_id"),
  });

  if (!parsed.success) {
    return configError(parsed.error.issues[0]?.message ?? "Revisa los datos.");
  }

  const context = await getConfigContext();

  if ("error" in context) {
    return configError(context.error);
  }

  const { profile, supabase } = context;
  const { data: before } = await supabase
    .from("schedule_exceptions")
    .select("*")
    .eq("id", parsed.data.exception_id)
    .maybeSingle();

  if (!before) {
    return configError("No se encontró la excepción.");
  }

  const siteId = parsed.data.kind === "override" ? parsed.data.site_id : null;
  const targetError = await validateExceptionTargets(
    supabase,
    parsed.data.employee_id,
    siteId,
  );

  if (targetError) {
    return configError(targetError);
  }

  const { data: exception, error } = await supabase
    .from("schedule_exceptions")
    .update({
      employee_id: parsed.data.employee_id,
      work_date: parsed.data.work_date,
      kind: parsed.data.kind,
      site_id: siteId,
      start_time:
        parsed.data.kind === "override" ? parsed.data.start_time : null,
      end_time: parsed.data.kind === "override" ? parsed.data.end_time : null,
      grace_minutes:
        parsed.data.kind === "override" ? parsed.data.grace_minutes : null,
      reason: parsed.data.reason,
    })
    .eq("id", parsed.data.exception_id)
    .select("*")
    .single();

  if (error || !exception) {
    console.error("No se pudo actualizar la excepción", {
      exceptionId: parsed.data.exception_id,
      code: error?.code,
    });
    return configError(exceptionWriteError(error?.code));
  }

  await writeAuditLog({
    actorId: profile.id,
    action: "schedule_exception.updated",
    entityTable: "schedule_exceptions",
    entityId: exception.id,
    before: {
      employee_id: before.employee_id,
      work_date: before.work_date,
      kind: before.kind,
      site_id: before.site_id,
      start_time: before.start_time,
      end_time: before.end_time,
      grace_minutes: before.grace_minutes,
      reason: before.reason,
    },
    after: {
      employee_id: exception.employee_id,
      work_date: exception.work_date,
      kind: exception.kind,
      site_id: exception.site_id,
      start_time: exception.start_time,
      end_time: exception.end_time,
      grace_minutes: exception.grace_minutes,
      reason: exception.reason,
    },
  });

  revalidateExceptionPaths();

  return configSuccess("Excepción actualizada.");
}

export async function deleteScheduleExceptionAction(
  _previousState: ConfigActionState,
  formData: FormData,
): Promise<ConfigActionState> {
  const parsed = scheduleExceptionIdSchema.safeParse(
    formData.get("exception_id"),
  );

  if (!parsed.success) {
    return configError("La excepción no es válida.");
  }

  const context = await getConfigContext();

  if ("error" in context) {
    return configError(context.error);
  }

  const { profile, supabase } = context;
  const { data: before } = await supabase
    .from("schedule_exceptions")
    .select("*")
    .eq("id", parsed.data)
    .maybeSingle();

  if (!before) {
    return configError("No se encontró la excepción.");
  }

  const { error } = await supabase
    .from("schedule_exceptions")
    .delete()
    .eq("id", before.id);

  if (error) {
    console.error("No se pudo eliminar la excepción", {
      exceptionId: before.id,
      code: error.code,
    });
    return configError("No se pudo eliminar la excepción. Inténtalo de nuevo.");
  }

  await writeAuditLog({
    actorId: profile.id,
    action: "schedule_exception.deleted",
    entityTable: "schedule_exceptions",
    entityId: before.id,
    before: {
      employee_id: before.employee_id,
      work_date: before.work_date,
      kind: before.kind,
      site_id: before.site_id,
      start_time: before.start_time,
      end_time: before.end_time,
      grace_minutes: before.grace_minutes,
      reason: before.reason,
    },
  });

  revalidateExceptionPaths();

  return configSuccess("Excepción eliminada.");
}
