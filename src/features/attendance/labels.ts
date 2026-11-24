import type { BadgeTone } from "@/components/ui/badge";

export type DayState =
  | "no_shift"
  | "day_off"
  | "holiday"
  | "pending"
  | "clocked_in"
  | "closed";

export const DAY_STATE_LABELS: Record<DayState, string> = {
  no_shift: "Sin turno",
  day_off: "Descanso",
  holiday: "Feriado",
  pending: "Pendiente de entrada",
  clocked_in: "Entrada registrada",
  closed: "Jornada cerrada",
};

export const DAY_STATE_TONES: Record<DayState, BadgeTone> = {
  no_shift: "neutral",
  day_off: "neutral",
  holiday: "neutral",
  pending: "warning",
  clocked_in: "info",
  closed: "success",
};

export function formatTime(value: string | null | undefined): string {
  if (!value) {
    return "—";
  }

  return value.slice(0, 5);
}
