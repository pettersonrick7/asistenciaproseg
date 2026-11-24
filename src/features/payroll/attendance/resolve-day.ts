import type { PayrollDayStatus, PayrollDaySource } from "@/types/database";

export interface PayrollDayAssessment {
  employeeHrId: string;
  workDate: string;
  status: PayrollDayStatus;
  source: PayrollDaySource;
  scheduledHours: string;
  workedHours: string;
  workedMinutes: number;
  overtimeDoubleHours: string;
  overtimeTripleHours: string;
  bonusAmount: string;
  sourceEventIds: string[];
  sourceReviewId?: string;
  sourceSyncedAt: string;
  warnings: string[];
}

export interface ResolveDayInput {
  employeeHrId: string;
  workDate: string;
  // Attendance data
  hasClockIn: boolean;
  hasClockOut: boolean;
  clockInEventId?: string;
  clockOutEventId?: string;
  clockInAt?: string;
  clockOutAt?: string;
  // Schedule data
  isRestDay: boolean;
  isHoliday: boolean;
  holidayName?: string;
  scheduledHours: number;
  // Absence data
  absenceStatus?: "pending_review" | "confirmed_absence" | "justified" | "cancelled" | null;
  // Supervisor review
  supervisorReviewStatus?: "pending" | "confirmed" | "needs_correction" | null;
  // Manual override
  manualOverride?: {
    status: PayrollDayStatus;
    reason: string;
    reviewedBy: string;
  };
}

export function resolvePayrollDay(input: ResolveDayInput): PayrollDayAssessment {
  const warnings: string[] = [];
  const sourceEventIds: string[] = [];

  if (input.clockInEventId) sourceEventIds.push(input.clockInEventId);
  if (input.clockOutEventId) sourceEventIds.push(input.clockOutEventId);

  const syncedAt = new Date().toISOString();

  // Manual override takes highest precedence
  if (input.manualOverride) {
    return {
      employeeHrId: input.employeeHrId,
      workDate: input.workDate,
      status: input.manualOverride.status,
      source: "rh_manual",
      scheduledHours: input.scheduledHours.toFixed(2),
      workedHours: "0.00",
      workedMinutes: 0,
      overtimeDoubleHours: "0.00",
      overtimeTripleHours: "0.00",
      bonusAmount: "0.00",
      sourceEventIds,
      sourceSyncedAt: syncedAt,
      warnings,
    };
  }

  // Determine status based on attendance data
  let status: PayrollDayStatus;

  // Holiday handling
  if (input.isHoliday) {
    if (input.hasClockIn && input.hasClockOut) {
      status = "holiday_worked";
    } else if (input.hasClockIn || input.hasClockOut) {
      status = "incomplete_attendance";
      warnings.push("Registro de asistencia incompleto en día feriado.");
    } else {
      status = "holiday_not_worked";
    }
  }
  // Rest day handling
  else if (input.isRestDay) {
    if (input.hasClockIn && input.hasClockOut) {
      status = "worked_on_rest_day";
    } else if (input.hasClockIn || input.hasClockOut) {
      status = "incomplete_attendance";
      warnings.push("Registro de asistencia incompleto en día de descanso.");
    } else {
      status = "rest_day";
    }
  }
  // Regular work day
  else {
    if (input.hasClockIn && input.hasClockOut) {
      // Check absence status
      if (input.absenceStatus === "justified") {
        status = "justified_absence";
      } else if (input.absenceStatus === "confirmed_absence") {
        status = "unjustified_absence";
      } else {
        status = "worked";
      }
    } else if (input.hasClockIn || input.hasClockOut) {
      status = "incomplete_attendance";
      warnings.push("Falta registro de entrada o salida.");
    } else {
      // No attendance recorded
      if (input.absenceStatus === "justified") {
        status = "justified_absence";
      } else if (input.absenceStatus === "confirmed_absence") {
        status = "unjustified_absence";
      } else if (input.absenceStatus === "pending_review") {
        status = "manual_review";
        warnings.push("La ausencia está pendiente de revisión.");
      } else {
        status = "manual_review";
        warnings.push("Sin registro de asistencia ni caso de ausencia.");
      }
    }
  }

  // Supervisor review handling
  if (input.supervisorReviewStatus === "pending") {
    if (status === "worked" || status === "worked_on_rest_day" || status === "holiday_worked") {
      status = "pending_capture";
      warnings.push("Pendiente de revisión del supervisor.");
    }
  } else if (input.supervisorReviewStatus === "needs_correction") {
    status = "manual_review";
    warnings.push("El supervisor solicitó corrección.");
  }

  // Worked time is derived from the immutable server timestamps. A missing
  // event is never silently interpreted as a complete scheduled shift.
  let workedMinutes = 0;
  if (input.clockInAt && input.clockOutAt) {
    const start = Date.parse(input.clockInAt);
    const end = Date.parse(input.clockOutAt);
    if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
      workedMinutes = Math.round((end - start) / 60000);
    } else {
      warnings.push("No se pudo calcular una duración positiva entre entrada y salida.");
    }
  }
  const workedHours = (workedMinutes / 60).toFixed(2);

  if (
    workedMinutes > 0 &&
    input.scheduledHours > 0 &&
    workedMinutes / 60 > input.scheduledHours + 0.5
  ) {
    warnings.push("POSSIBLE_OVERTIME: las horas trabajadas superan el horario programado.");
  }

  return {
    employeeHrId: input.employeeHrId,
    workDate: input.workDate,
    status,
    source: "attendance_sync",
    scheduledHours: input.scheduledHours.toFixed(2),
    workedHours,
    workedMinutes,
    overtimeDoubleHours: "0.00",
    overtimeTripleHours: "0.00",
    bonusAmount: "0.00",
    sourceEventIds,
    sourceReviewId: undefined,
    sourceSyncedAt: syncedAt,
    warnings,
  };
}