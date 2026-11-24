"use server";

import { revalidatePath } from "next/cache";

import {
  configError,
  configSuccess,
  getConfigContext,
  type ConfigActionState,
} from "@/features/admin/config";
import {
  createScheduleSchema,
  scheduleIdSchema,
  updateScheduleSchema,
  weeklyScheduleSchema,
} from "@/features/schedules/schemas";
import { writeAuditLog } from "@/lib/audit";
import type { ConfigContext } from "@/features/admin/config";

function revalidateSchedulePaths() {
  revalidatePath("/admin/schedules");
  revalidatePath("/clock");
  revalidatePath("/history");
  revalidatePath("/supervisor/team");
  revalidatePath("/supervisor/review");
}

async function validateScheduleTargets(
  supabase: ConfigContext["supabase"],
  employeeId: string,
  siteId: string | null | undefined,
): Promise<string | null> {
  const { data: employee } = await supabase
    .from("profiles")
    .select("id, role, active")
    .eq("id", employeeId)
    .maybeSingle();

  if (!employee || employee.role !== "employee" || !employee.active) {
    return "No se encontró una cuenta de empleado activa.";
  }

  // Station is optional (station-agnostic schedules)
  // Everyone can work at any location - no assignment check needed
  if (siteId) {
    const { data: site } = await supabase
      .from("work_sites")
      .select("id, active")
      .eq("id", siteId)
      .maybeSingle();

    if (!site) {
      return "No se encontró la estación.";
    }

    if (!site.active) {
      return "La estación está inactiva. Reactívala antes de usarla en un horario.";
    }
  }

  return null;
}

function scheduleWriteError(code: string | undefined): string {
  if (code === "23505") {
    return "Ya existe un horario para esa persona en ese día. Edita el existente.";
  }

  if (code === "23514") {
    return "Error de validación. Aplica la migración 0012 para corregir.";
  }

  return "No se pudo guardar el horario. Inténtalo de nuevo.";
}

export async function createScheduleAction(
  _previousState: ConfigActionState,
  formData: FormData,
): Promise<ConfigActionState> {
  const parsed = createScheduleSchema.safeParse({
    employee_id: formData.get("employee_id"),
    weekday: formData.get("weekday"),
    site_id: formData.get("site_id"),
    start_time: formData.get("start_time"),
    end_time: formData.get("end_time"),
    grace_minutes: formData.get("grace_minutes"),
  });

  if (!parsed.success) {
    return configError(parsed.error.issues[0]?.message ?? "Revisa los datos.");
  }

  const context = await getConfigContext();

  if ("error" in context) {
    return configError(context.error);
  }

  const { profile, supabase } = context;
  const targetError = await validateScheduleTargets(
    supabase,
    parsed.data.employee_id,
    parsed.data.site_id,
  );

  if (targetError) {
    return configError(targetError);
  }

  const { data: schedule, error } = await supabase
    .from("schedules")
    .insert({
      employee_id: parsed.data.employee_id,
      weekday: parsed.data.weekday,
      site_id: parsed.data.site_id ?? null,
      start_time: parsed.data.start_time,
      end_time: parsed.data.end_time,
      grace_minutes: parsed.data.grace_minutes,
    })
    .select("*")
    .single();

  if (error || !schedule) {
    console.error("No se pudo crear el horario", { code: error?.code });
    return configError(scheduleWriteError(error?.code));
  }

  await writeAuditLog({
    actorId: profile.id,
    action: "schedule.created",
    entityTable: "schedules",
    entityId: schedule.id,
    after: {
      employee_id: schedule.employee_id,
      weekday: schedule.weekday,
      site_id: schedule.site_id,
      start_time: schedule.start_time,
      end_time: schedule.end_time,
      grace_minutes: schedule.grace_minutes,
    },
  });

  revalidateSchedulePaths();

  return configSuccess("Horario creado.");
}

export async function saveWeeklyScheduleAction(
  _previousState: ConfigActionState,
  formData: FormData,
): Promise<ConfigActionState> {
  const weekdaysRaw = formData.getAll("weekdays");
  const parsed = weeklyScheduleSchema.safeParse({
    employee_id: formData.get("employee_id"),
    site_id: formData.get("site_id"),
    start_time: formData.get("start_time"),
    end_time: formData.get("end_time"),
    grace_minutes: formData.get("grace_minutes"),
    weekdays: weekdaysRaw.length > 0 ? weekdaysRaw : [],
    clear_unselected: formData.get("clear_unselected") ?? false,
  });

  if (!parsed.success) {
    return configError(parsed.error.issues[0]?.message ?? "Revisa los datos del horario.");
  }

  const context = await getConfigContext();

  if ("error" in context) {
    return configError(context.error);
  }

  const { profile, supabase } = context;
  const targetError = await validateScheduleTargets(
    supabase,
    parsed.data.employee_id,
    parsed.data.site_id,
  );

  if (targetError) {
    return configError(targetError);
  }

  // 1. Si clear_unselected está activo, eliminamos horarios en días no seleccionados (quedan como descanso)
  if (parsed.data.clear_unselected) {
    const allDays = [0, 1, 2, 3, 4, 5, 6];
    const unselectedDays = allDays.filter((d) => !parsed.data.weekdays.includes(d));

    if (unselectedDays.length > 0) {
      const { error: deleteError } = await supabase
        .from("schedules")
        .delete()
        .eq("employee_id", parsed.data.employee_id)
        .in("weekday", unselectedDays);

      if (deleteError) {
        console.error("Error al limpiar días de descanso no seleccionados", deleteError);
      }
    }
  }

  // 2. Insertamos o actualizamos (upsert) para cada día seleccionado
  const rows = parsed.data.weekdays.map((weekday) => ({
    employee_id: parsed.data.employee_id,
    weekday,
    site_id: parsed.data.site_id ?? null,
    start_time: parsed.data.start_time,
    end_time: parsed.data.end_time,
    grace_minutes: parsed.data.grace_minutes,
  }));

  const { error: upsertError } = await supabase
    .from("schedules")
    .upsert(rows, { onConflict: "employee_id,weekday" });

  if (upsertError) {
    console.error("No se pudo guardar el horario semanal", { code: upsertError.code });
    return configError(scheduleWriteError(upsertError.code));
  }

  await writeAuditLog({
    actorId: profile.id,
    action: "schedule.weekly_updated",
    entityTable: "schedules",
    entityId: parsed.data.employee_id,
    after: {
      employee_id: parsed.data.employee_id,
      weekdays: parsed.data.weekdays,
      site_id: parsed.data.site_id,
      start_time: parsed.data.start_time,
      end_time: parsed.data.end_time,
      grace_minutes: parsed.data.grace_minutes,
    },
  });

  revalidateSchedulePaths();
  return configSuccess(
    `Horario asignado para ${parsed.data.weekdays.length} día(s). Los días restantes quedaron como descanso.`,
  );
}

export async function updateScheduleAction(
  _previousState: ConfigActionState,
  formData: FormData,
): Promise<ConfigActionState> {
  const parsed = updateScheduleSchema.safeParse({
    schedule_id: formData.get("schedule_id"),
    employee_id: formData.get("employee_id"),
    weekday: formData.get("weekday"),
    site_id: formData.get("site_id"),
    start_time: formData.get("start_time"),
    end_time: formData.get("end_time"),
    grace_minutes: formData.get("grace_minutes"),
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
    .from("schedules")
    .select("*")
    .eq("id", parsed.data.schedule_id)
    .maybeSingle();

  if (!before) {
    return configError("No se encontró el horario.");
  }

  const targetError = await validateScheduleTargets(
    supabase,
    parsed.data.employee_id,
    parsed.data.site_id,
  );

  if (targetError) {
    return configError(targetError);
  }

  const { data: schedule, error } = await supabase
    .from("schedules")
    .update({
      employee_id: parsed.data.employee_id,
      weekday: parsed.data.weekday,
      site_id: parsed.data.site_id ?? null,
      start_time: parsed.data.start_time,
      end_time: parsed.data.end_time,
      grace_minutes: parsed.data.grace_minutes,
    })
    .eq("id", parsed.data.schedule_id)
    .select("*")
    .single();

  if (error || !schedule) {
    console.error("No se pudo actualizar el horario", {
      scheduleId: parsed.data.schedule_id,
      code: error?.code,
    });
    return configError(scheduleWriteError(error?.code));
  }

  await writeAuditLog({
    actorId: profile.id,
    action: "schedule.updated",
    entityTable: "schedules",
    entityId: schedule.id,
    before: {
      employee_id: before.employee_id,
      weekday: before.weekday,
      site_id: before.site_id,
      start_time: before.start_time,
      end_time: before.end_time,
      grace_minutes: before.grace_minutes,
    },
    after: {
      employee_id: schedule.employee_id,
      weekday: schedule.weekday,
      site_id: schedule.site_id,
      start_time: schedule.start_time,
      end_time: schedule.end_time,
      grace_minutes: schedule.grace_minutes,
    },
  });

  revalidateSchedulePaths();

  return configSuccess("Horario actualizado.");
}

export async function deleteScheduleAction(
  _previousState: ConfigActionState,
  formData: FormData,
): Promise<ConfigActionState> {
  const parsed = scheduleIdSchema.safeParse(formData.get("schedule_id"));

  if (!parsed.success) {
    return configError("El horario no es válido.");
  }

  const context = await getConfigContext();

  if ("error" in context) {
    return configError(context.error);
  }

  const { profile, supabase } = context;
  const { data: before } = await supabase
    .from("schedules")
    .select("*")
    .eq("id", parsed.data)
    .maybeSingle();

  if (!before) {
    return configError("No se encontró el horario.");
  }

  const { error } = await supabase
    .from("schedules")
    .delete()
    .eq("id", before.id);

  if (error) {
    console.error("No se pudo eliminar el horario", {
      scheduleId: before.id,
      code: error.code,
    });
    return configError("No se pudo eliminar el horario. Inténtalo de nuevo.");
  }

  await writeAuditLog({
    actorId: profile.id,
    action: "schedule.deleted",
    entityTable: "schedules",
    entityId: before.id,
    before: {
      employee_id: before.employee_id,
      weekday: before.weekday,
      site_id: before.site_id,
      start_time: before.start_time,
      end_time: before.end_time,
      grace_minutes: before.grace_minutes,
    },
  });

  revalidateSchedulePaths();

  return configSuccess("Horario eliminado.");
}
