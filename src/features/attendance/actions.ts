"use server";

import { revalidatePath } from "next/cache";

import { writeAuditLog } from "@/lib/audit";
import { getSessionState } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/types/database";

export type AttendanceActionState = {
  status: "idle" | "error" | "success";
  message?: string;
  kind?: "in" | "out";
};

async function getAttendanceContext(): Promise<
  { profile: Profile; supabase: Awaited<ReturnType<typeof createClient>> } | { error: string }
> {
  const state = await getSessionState();

  if (!state?.profile || !state.profile.active) {
    return { error: "Tu sesión no está activa." };
  }

  const supabase = await createClient();

  return { profile: state.profile, supabase };
}

export async function registerAttendanceAction(
  _previousState: AttendanceActionState,
  formData: FormData,
): Promise<AttendanceActionState> {
  const context = await getAttendanceContext();

  if ("error" in context) {
    return { status: "error", message: context.error };
  }

  const { profile, supabase } = context;
  const kind = String(formData.get("kind") ?? "in") as "in" | "out";

  // Idempotency key: reuse on retry after timeout, fresh on new attempt
  const idempotencyKey = String(formData.get("idempotency_key") ?? "");

  if (idempotencyKey.length < 20) {
    return {
      status: "error",
      message: "Token de idempotencia inválido. Intenta de nuevo.",
    };
  }

  const { data: result, error } = await supabase.rpc("register_attendance", {
    p_kind: kind,
    p_lat: Number(formData.get("lat") ?? null),
    p_lng: Number(formData.get("lng") ?? null),
    p_accuracy_m: Number(formData.get("accuracy_m") ?? null),
    p_device_token: String(formData.get("device_token") ?? ""),
    p_idempotency_key: idempotencyKey,
  });

  if (error) {
    return { status: "error", message: error.message ?? "Error en el registro." };
  }

  const attendance = result as unknown as {
    result: string;
    work_date: string;
    server_time?: string;
    late_minutes?: number;
    distance_m?: number;
    kind?: string;
  };

  if (attendance.result === "ok") {
    await writeAuditLog({
      actorId: profile.id,
      action: `attendance.${attendance.kind}`,
      entityTable: "attendance_events",
      entityId: attendance.work_date, // simplified; real log would use event id
    });

    revalidatePath("/clock");
    return {
      status: "success",
      message: `${kind === "in" ? "Entrada" : "Salida"} registrada correctamente.`,
      kind,
    };
  }

  const messages: Record<string, string> = {
    inactive: "Cuenta inactiva o no es empleado.",
    invalid_coordinates: "No se recibió una ubicación válida.",
    low_accuracy: "La ubicación es imprecisa. Intenta de nuevo en un lugar abierto.",
    no_device: "Este dispositivo no está vinculado a tu cuenta.",
    device_mismatch: "El dispositivo no coincide con el vinculado.",
    no_scheduled_shift: "No hay un turno aplicable para hoy.",
    day_off: "Hoy es día de descanso o feriado.",
    site_not_assigned: "No estás asignado a la estación del turno.",
    out_of_range: "Estás fuera del radio permitido de la estación.",
    already_registered: "Ya registraste este tipo de evento hoy.",
    clock_in_required: "Primero debes registrar tu entrada.",
    shift_already_closed: "La jornada ya está cerrada.",
    request_replayed: "La solicitud ya fue procesada.",
  };

  return {
    status: "error",
    message: messages[attendance.result] ?? "No se pudo registrar el evento.",
    kind,
  };
}