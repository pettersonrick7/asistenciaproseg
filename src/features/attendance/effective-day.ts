import type { AttendanceEvent, Schedule, ScheduleException } from "@/types/database";

export type EffectiveShiftInput = {
  schedule?: Pick<Schedule, "id" | "start_time" | "end_time" | "site_id" | "grace_minutes"> | null;
  exception?: Pick<ScheduleException, "id" | "kind" | "start_time" | "end_time" | "site_id" | "grace_minutes"> | null;
};

export type EffectiveDayInput = {
  workDate: string;
  shift?: EffectiveShiftInput;
  acceptedEvents?: Pick<AttendanceEvent, "id" | "kind" | "server_time">[];
  hasRejectedEvents?: boolean;
};

export type EffectiveDayState =
  | "worked"
  | "incomplete"
  | "no_shift"
  | "day_off"
  | "holiday"
  | "rejected_only";

export type EffectiveDay = {
  workDate: string;
  state: EffectiveDayState;
  effectiveClockIn: string | null;
  effectiveClockOut: string | null;
  workedMinutes: number;
  scheduledMinutes: number;
  sourceEventIds: string[];
  warnings: string[];
};

function parseTime(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3] ?? "0");
  if (hours > 23 || minutes > 59 || seconds > 59) return null;
  return hours * 60 + minutes + seconds / 60;
}

function durationMinutes(start: string | null | undefined, end: string | null | undefined): number {
  const startMinutes = parseTime(start);
  const endMinutes = parseTime(end);
  if (startMinutes === null || endMinutes === null) return 0;
  let duration = endMinutes - startMinutes;
  if (duration <= 0) duration += 24 * 60;
  return Math.round(duration);
}

function elapsedMinutes(start: string, end: string): number {
  const startMs = Date.parse(start);
  const endMs = Date.parse(end);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return 0;
  }
  return Math.round((endMs - startMs) / 60000);
}

/**
 * Resolve the effective attendance day from immutable accepted events.
 * This is deliberately pure: callers can use it for payroll, reports and the
 * attendance drawer without creating a second attendance source of truth.
 */
export function resolveEffectiveDay(input: EffectiveDayInput): EffectiveDay {
  const warnings: string[] = [];
  const acceptedEvents = [...(input.acceptedEvents ?? [])].sort(
    (a, b) => Date.parse(a.server_time) - Date.parse(b.server_time),
  );
  const ins = acceptedEvents.filter((event) => event.kind === "in");
  const outs = acceptedEvents.filter((event) => event.kind === "out");
  const clockIn = ins[0] ?? null;
  const clockOut = outs.length > 0 ? outs[outs.length - 1] : null;
  const sourceEventIds = acceptedEvents.map((event) => event.id);

  if (ins.length > 1) warnings.push("Hay más de una entrada aceptada; se usó la primera.");
  if (outs.length > 1) warnings.push("Hay más de una salida aceptada; se usó la última.");

  const exception = input.shift?.exception ?? null;
  const schedule = input.shift?.schedule ?? null;
  const hasShift = exception?.kind === "override"
    ? Boolean(exception.start_time && exception.end_time)
    : Boolean(schedule?.start_time && schedule?.end_time);

  if (exception?.kind === "day_off") {
    return {
      workDate: input.workDate,
      state: "day_off",
      effectiveClockIn: clockIn?.server_time ?? null,
      effectiveClockOut: clockOut?.server_time ?? null,
      workedMinutes: 0,
      scheduledMinutes: 0,
      sourceEventIds,
      warnings,
    };
  }

  if (!hasShift) {
    return {
      workDate: input.workDate,
      state: input.hasRejectedEvents && acceptedEvents.length === 0 ? "rejected_only" : "no_shift",
      effectiveClockIn: clockIn?.server_time ?? null,
      effectiveClockOut: clockOut?.server_time ?? null,
      workedMinutes: 0,
      scheduledMinutes: 0,
      sourceEventIds,
      warnings,
    };
  }

  const shiftStart = exception?.kind === "override" ? exception.start_time : schedule?.start_time;
  const shiftEnd = exception?.kind === "override" ? exception.end_time : schedule?.end_time;
  const scheduledMinutes = durationMinutes(shiftStart, shiftEnd);
  const workedMinutes = clockIn && clockOut ? elapsedMinutes(clockIn.server_time, clockOut.server_time) : 0;

  if (clockIn && clockOut) {
    if (workedMinutes <= 0) {
      warnings.push("La salida no es posterior a la entrada.");
    }
    return {
      workDate: input.workDate,
      state: "worked",
      effectiveClockIn: clockIn.server_time,
      effectiveClockOut: clockOut.server_time,
      workedMinutes,
      scheduledMinutes,
      sourceEventIds,
      warnings,
    };
  }

  if (clockIn || clockOut) {
    warnings.push("Falta registro de entrada o salida.");
    return {
      workDate: input.workDate,
      state: "incomplete",
      effectiveClockIn: clockIn?.server_time ?? null,
      effectiveClockOut: clockOut?.server_time ?? null,
      workedMinutes: 0,
      scheduledMinutes,
      sourceEventIds,
      warnings,
    };
  }

  return {
    workDate: input.workDate,
    state: input.hasRejectedEvents ? "rejected_only" : "no_shift",
    effectiveClockIn: null,
    effectiveClockOut: null,
    workedMinutes: 0,
    scheduledMinutes,
    sourceEventIds,
    warnings,
  };
}
