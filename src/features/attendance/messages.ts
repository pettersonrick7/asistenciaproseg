export const ATTENDANCE_MESSAGES: Record<string, string> = {
  ok: "Registro aceptado.",
  inactive: "Tu cuenta está desactivada.",
  invalid_coordinates: "No se recibió una ubicación válida.",
  low_accuracy:
    "La ubicación es imprecisa. Intenta de nuevo en un lugar abierto.",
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

export function attendanceMessage(code: string | null | undefined): string {
  if (!code) {
    return "Sin detalle.";
  }

  return ATTENDANCE_MESSAGES[code] ?? "El registro no fue aceptado.";
}
