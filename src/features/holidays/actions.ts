"use server";

import { revalidatePath } from "next/cache";

import {
  configError,
  configSuccess,
  getConfigContext,
  type ConfigActionState,
} from "@/features/admin/config";
import {
  holidayDateSchema,
  holidaySchema,
  updateHolidaySchema,
} from "@/features/holidays/schemas";
import { writeAuditLog } from "@/lib/audit";

function revalidateHolidayPaths() {
  revalidatePath("/admin/holidays");
  revalidatePath("/clock");
  revalidatePath("/supervisor/team");
  revalidatePath("/supervisor/review");
}

export async function createHolidayAction(
  _previousState: ConfigActionState,
  formData: FormData,
): Promise<ConfigActionState> {
  const parsed = holidaySchema.safeParse({
    date: formData.get("date"),
    name: formData.get("name"),
  });

  if (!parsed.success) {
    return configError(parsed.error.issues[0]?.message ?? "Revisa los datos.");
  }

  const context = await getConfigContext();

  if ("error" in context) {
    return configError(context.error);
  }

  const { profile, supabase } = context;
  const { error } = await supabase.from("holidays").insert({
    date: parsed.data.date,
    name: parsed.data.name,
  });

  if (error) {
    if (error.code === "23505") {
      return configError("Ya existe un feriado en esa fecha. Edita el existente.");
    }

    console.error("No se pudo crear el feriado", { code: error.code });
    return configError("No se pudo crear el feriado. Inténtalo de nuevo.");
  }

  await writeAuditLog({
    actorId: profile.id,
    action: "holiday.created",
    entityTable: "holidays",
    after: { date: parsed.data.date, name: parsed.data.name },
  });

  revalidateHolidayPaths();

  return configSuccess("Feriado creado.");
}

export async function updateHolidayAction(
  _previousState: ConfigActionState,
  formData: FormData,
): Promise<ConfigActionState> {
  const parsed = updateHolidaySchema.safeParse({
    date: formData.get("date"),
    name: formData.get("name"),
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
    .from("holidays")
    .select("*")
    .eq("date", parsed.data.date)
    .maybeSingle();

  if (!before) {
    return configError("No se encontró el feriado.");
  }

  if (before.name === parsed.data.name) {
    return configSuccess("El feriado ya estaba actualizado.");
  }

  const { error } = await supabase
    .from("holidays")
    .update({ name: parsed.data.name })
    .eq("date", parsed.data.date);

  if (error) {
    console.error("No se pudo actualizar el feriado", {
      date: parsed.data.date,
      code: error.code,
    });
    return configError("No se pudo actualizar el feriado. Inténtalo de nuevo.");
  }

  await writeAuditLog({
    actorId: profile.id,
    action: "holiday.updated",
    entityTable: "holidays",
    before: { date: before.date, name: before.name },
    after: { date: parsed.data.date, name: parsed.data.name },
  });

  revalidateHolidayPaths();

  return configSuccess("Feriado actualizado.");
}

export async function importMexicanHolidaysAction(
  _previousState: ConfigActionState,
  formData: FormData,
): Promise<ConfigActionState> {
  const context = await getConfigContext();

  if ("error" in context) {
    return configError(context.error);
  }

  const { profile, supabase } = context;

  // Mexican federal holidays (LFT Art. 74) for the selected year
  const year = Number(formData.get("year") ?? new Date().getFullYear());
  const holidays = [
    { date: `${year}-01-01`, name: "Año Nuevo" },
    { date: getNthWeekday(year, 1, 1), name: "Día de la Constitución" }, // First Monday of February
    { date: getNthWeekday(year, 2, 3), name: "Natalicio de Benito Juárez" }, // Third Monday of March
    { date: `${year}-05-01`, name: "Día del Trabajo" },
    { date: `${year}-09-16`, name: "Día de la Independencia" },
    { date: getNthWeekday(year, 10, 3), name: "Revolución Mexicana" }, // Third Monday of November
    { date: `${year}-12-25`, name: "Navidad" },
  ];

  let imported = 0;
  let skipped = 0;

  for (const holiday of holidays) {
    const { error } = await supabase
      .from("holidays")
      .insert({ date: holiday.date, name: holiday.name });

    if (error) {
      if (error.code === "23505") {
        skipped += 1;
      } else {
        console.error("Error importing holiday", holiday.date, error.code);
      }
    } else {
      imported += 1;
    }
  }

  await writeAuditLog({
    actorId: profile.id,
    action: "holidays.imported",
    entityTable: "holidays",
    after: { year, imported, skipped },
  });

  revalidateHolidayPaths();

  return configSuccess(
    `Importación completa: ${imported} feriados agregados, ${skipped} ya existían.`,
  );
}

// Helper: get the Nth weekday of a month
// weekday: 0=Sunday, 1=Monday, etc.
// nth: 1=first, 2=second, 3=third, 4=fourth
function getNthWeekday(year: number, month: number, nth: number, weekday = 1): string {
  // weekday defaults to Monday (1)
  const firstDay = new Date(year, month, 1);
  const firstWeekday = firstDay.getDay();
  let dayOffset = weekday - firstWeekday;
  if (dayOffset < 0) dayOffset += 7;
  const day = 1 + dayOffset + (nth - 1) * 7;
  const date = new Date(year, month, day);
  return date.toISOString().split("T")[0];
}

export async function deleteHolidayAction(
  _previousState: ConfigActionState,
  formData: FormData,
): Promise<ConfigActionState> {
  const parsed = holidayDateSchema.safeParse(formData.get("date"));

  if (!parsed.success) {
    return configError("La fecha del feriado no es válida.");
  }

  const context = await getConfigContext();

  if ("error" in context) {
    return configError(context.error);
  }

  const { profile, supabase } = context;
  const { data: before } = await supabase
    .from("holidays")
    .select("*")
    .eq("date", parsed.data)
    .maybeSingle();

  if (!before) {
    return configError("No se encontró el feriado.");
  }

  const { error } = await supabase
    .from("holidays")
    .delete()
    .eq("date", before.date);

  if (error) {
    console.error("No se pudo eliminar el feriado", {
      date: before.date,
      code: error.code,
    });
    return configError("No se pudo eliminar el feriado. Inténtalo de nuevo.");
  }

  await writeAuditLog({
    actorId: profile.id,
    action: "holiday.deleted",
    entityTable: "holidays",
    before: { date: before.date, name: before.name },
  });

  revalidateHolidayPaths();

  return configSuccess("Feriado eliminado.");
}
