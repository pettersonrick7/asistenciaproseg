"use server";

import { createHash } from "crypto";

import { stableStringify } from "@/features/payroll/domain/stable-json";
import { revalidatePath } from "next/cache";

import { writeAuditLog } from "@/lib/audit";
import { getSessionState } from "@/lib/auth/guards";
import { canManageEmployees } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { resolveEffectiveDay } from "@/features/attendance/effective-day";
import { applyApprovedAttendanceAdjustments } from "@/features/attendance/attendance-adjustments";
import { toShift } from "@/features/attendance/shift";
import { resolvePayrollDay } from "@/features/payroll/attendance/resolve-day";
import { listEmployeeHr } from "@/features/payroll/infrastructure/employee-hr-repository";
import { getPayrollWeek } from "@/features/payroll/infrastructure/payroll-repository";

export type SyncAttendanceState = {
  status: "idle" | "error" | "success" | "warning";
  message?: string;
  synced?: number;
  unchanged?: number;
  skippedManual?: number;
  blockers?: number;
};

type EmployeeRow = Awaited<ReturnType<typeof listEmployeeHr>>[number];
type EventRow = {
  id: string;
  employee_id: string;
  work_date: string;
  kind: "in" | "out";
  result: "accepted" | "rejected";
  server_time: string;
  site_id: string | null;
  lat: number | null;
  lng: number | null;
  accuracy_m: number | null;
  distance_m: number | null;
  reason: string | null;
};

function dateRange(start: string, end: string): string[] {
  const dates: string[] = [];
  const current = new Date(`${start}T12:00:00Z`);
  const last = new Date(`${end}T12:00:00Z`);
  while (current <= last) {
    dates.push(current.toISOString().slice(0, 10));
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return dates;
}

function fingerprint(value: unknown): string {
  return createHash("sha256").update(stableStringify(value)).digest("hex");
}

function shiftDuration(start: string | null, end: string | null): number {
  if (!start || !end) return 0;
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if ([sh, sm, eh, em].some((part) => !Number.isFinite(part))) return 0;
  let duration = eh * 60 + em - (sh * 60 + sm);
  if (duration <= 0) duration += 24 * 60;
  return duration / 60;
}

function eligibleForDate(employee: EmployeeRow, date: string): boolean {
  if (employee.employment_status === "terminated" && employee.termination_date && date > employee.termination_date) {
    return false;
  }
  if (date < employee.hire_date) return false;
  return true;
}

/**
 * Synchronize attendance into payroll interpretation rows.
 *
 * The attendance tables remain authoritative. This operation only materializes
 * a payroll-day interpretation, preserves `rh_manual` rows, and is safe to
 * retry: a stable input fingerprint makes repeated syncs idempotent.
 */
export async function syncPayrollWeekAttendanceAction(
  payrollWeekId: string,
): Promise<SyncAttendanceState> {
  const state = await getSessionState();
  if (!state?.profile || !state.profile.active) {
    return { status: "error", message: "Tu sesión no está activa." };
  }
  if (!canManageEmployees(state.profile.role)) {
    return { status: "error", message: "No tienes permisos para sincronizar asistencia." };
  }

  const week = await getPayrollWeek(payrollWeekId);
  if (!week) return { status: "error", message: "Semana de nómina no encontrada." };
  if (week.status === "closed") {
    return { status: "error", message: "La semana de nómina está cerrada." };
  }

  const supabase = await createClient();
  const dates = dateRange(week.period_start, week.period_end);
  const employees = (await listEmployeeHr()).filter((employee) =>
    employee.profile_id && eligibleForDate(employee, week.period_start),
  );

  const employeeHrIds = employees.map((employee) => employee.id);
  const [eventsResult, schedulesResult, exceptionsResult, holidaysResult, absencesResult, reviewsResult, adjustmentsResult, existingResult] =
    await Promise.all([
      supabase
        .from("attendance_events")
        .select("id, employee_id, work_date, kind, result, server_time, site_id, lat, lng, accuracy_m, distance_m, reason")
        .gte("work_date", week.period_start)
        .lte("work_date", week.period_end),
      supabase.from("schedules").select("*"),
      supabase
        .from("schedule_exceptions")
        .select("*")
        .gte("work_date", week.period_start)
        .lte("work_date", week.period_end),
      supabase
        .from("holidays")
        .select("*")
        .gte("date", week.period_start)
        .lte("date", week.period_end),
      supabase
        .from("absence_cases")
        .select("*")
        .gte("work_date", week.period_start)
        .lte("work_date", week.period_end),
      supabase
        .from("daily_supervisor_reviews")
        .select("*")
        .gte("work_date", week.period_start)
        .lte("work_date", week.period_end),
      supabase
        .from("attendance_adjustments")
        .select("*")
        .gte("work_date", week.period_start)
        .lte("work_date", week.period_end),
      employeeHrIds.length
        ? supabase
            .from("payroll_day_entries")
            .select("id, employee_hr_id, work_date, payroll_week_id, status_source, input_fingerprint")
            .in("employee_hr_id", employeeHrIds)
            .gte("work_date", week.period_start)
            .lte("work_date", week.period_end)
        : Promise.resolve({ data: [], error: null }),
    ]);

  if (
    eventsResult.error ||
    schedulesResult.error ||
    exceptionsResult.error ||
    holidaysResult.error ||
    absencesResult.error ||
    reviewsResult.error ||
    adjustmentsResult.error ||
    existingResult.error
  ) {
    return {
      status: "error",
      message: "No se pudieron leer los datos de asistencia o nómina. No se hizo ningún cambio.",
    };
  }

  const events = (eventsResult.data ?? []) as EventRow[];
  const schedules = schedulesResult.data ?? [];
  const exceptions = exceptionsResult.data ?? [];
  const holidays = holidaysResult.data ?? [];
  const absences = absencesResult.data ?? [];
  const reviews = reviewsResult.data ?? [];
  const adjustments = adjustmentsResult.data ?? [];
  const existingEntries = existingResult.data ?? [];

  const eventsByEmployeeDate = new Map<string, EventRow[]>();
  for (const event of events) {
    const key = `${event.employee_id}:${event.work_date}`;
    const list = eventsByEmployeeDate.get(key) ?? [];
    list.push(event);
    eventsByEmployeeDate.set(key, list);
  }

  const scheduleByEmployeeWeekday = new Map<string, (typeof schedules)[number]>();
  for (const schedule of schedules) {
    scheduleByEmployeeWeekday.set(`${schedule.employee_id}:${schedule.weekday}`, schedule);
  }

  const exceptionByEmployeeDate = new Map<string, (typeof exceptions)[number]>();
  for (const exception of exceptions) {
    exceptionByEmployeeDate.set(`${exception.employee_id}:${exception.work_date}`, exception);
  }

  const holidayByDate = new Map(holidays.map((holiday) => [holiday.date, holiday]));
  const absenceByEmployeeDate = new Map(
    absences.map((absence) => [`${absence.employee_id}:${absence.work_date}`, absence]),
  );
  const reviewByEmployeeDate = new Map(
    reviews.map((review) => [`${review.employee_id}:${review.work_date}`, review]),
  );
  const adjustmentsByEmployeeDate = new Map<string, typeof adjustments>();
  for (const adjustment of adjustments) {
    const adjustmentKey = `${adjustment.employee_id}:${adjustment.work_date}`;
    const dayAdjustments = adjustmentsByEmployeeDate.get(adjustmentKey) ?? [];
    dayAdjustments.push(adjustment);
    adjustmentsByEmployeeDate.set(adjustmentKey, dayAdjustments);
  }
  const existingByEmployeeDate = new Map(
    existingEntries.map((entry) => [`${entry.employee_hr_id}:${entry.work_date}`, entry]),
  );

  let synced = 0;
  let unchanged = 0;
  let skippedManual = 0;
  let blockers = 0;
  const rowsToUpsert: Record<string, unknown>[] = [];

  for (const employee of employees) {
    const profileId = employee.profile_id;
    if (!profileId) continue;
    const employeeHasSchedule = schedules.some((schedule) => schedule.employee_id === profileId);

    for (const date of dates) {
      if (!eligibleForDate(employee, date)) continue;

      const key = `${profileId}:${date}`;
      const dayEvents = eventsByEmployeeDate.get(key) ?? [];
      const dayAdjustments = adjustmentsByEmployeeDate.get(key) ?? [];
      const effectiveEvents = applyApprovedAttendanceAdjustments(
        dayEvents,
        dayAdjustments,
      );
      const acceptedEvents = effectiveEvents.filter((event) => event.result === "accepted");
      const rejectedEvents = dayEvents.filter((event) => event.result === "rejected");
      const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
      const schedule = scheduleByEmployeeWeekday.get(`${profileId}:${weekday}`) ?? null;
      const exception = exceptionByEmployeeDate.get(key) ?? null;
      const holiday = holidayByDate.get(date) ?? null;
      const absence = absenceByEmployeeDate.get(key) ?? null;
      const review = reviewByEmployeeDate.get(key) ?? null;

      const effective = resolveEffectiveDay({
        workDate: date,
        shift: { schedule, exception },
        acceptedEvents: acceptedEvents.map((event) => ({
          id: event.id,
          kind: event.kind,
          server_time: event.server_time,
        })),
        hasRejectedEvents: rejectedEvents.length > 0,
      });

      const shift = toShift(schedule, exception);
      const isHoliday = Boolean(holiday);
      const isRestDay = exception?.kind === "day_off" ||
        (!shift && employeeHasSchedule && effective.state === "no_shift");
      const scheduledHours = shiftDuration(shift?.startTime ?? null, shift?.endTime ?? null);

      // A day without a recurring schedule is a setup problem, not a rest day.
      const noScheduleIsUnconfigured = !shift && !employeeHasSchedule && !isHoliday;
      const approvedJustification = dayAdjustments.some(
        (adjustment) =>
          adjustment.status === "approved" &&
          adjustment.adjustment_kind === "justify_absence",
      );
      const assessment = resolvePayrollDay({
        employeeHrId: employee.id,
        workDate: date,
        hasClockIn: Boolean(effective.effectiveClockIn),
        hasClockOut: Boolean(effective.effectiveClockOut),
        clockInEventId: acceptedEvents.find((event) => event.kind === "in")?.id,
        clockOutEventId: acceptedEvents.find((event) => event.kind === "out")?.id,
        clockInAt: effective.effectiveClockIn ?? undefined,
        clockOutAt: effective.effectiveClockOut ?? undefined,
        isRestDay,
        isHoliday,
        holidayName: holiday?.name ?? undefined,
        scheduledHours,
        absenceStatus: approvedJustification
          ? "justified"
          : (absence?.status as "pending_review" | "confirmed_absence" | "justified" | "cancelled" | null | undefined),
        supervisorReviewStatus: review?.status as "pending" | "confirmed" | "needs_correction" | null | undefined,
      });

      const status = noScheduleIsUnconfigured ? "manual_review" : assessment.status;
      const warnings = [...assessment.warnings];
      if (noScheduleIsUnconfigured) {
        warnings.push("No existe un horario recurrente configurado para este empleado.");
      }
      if (rejectedEvents.length > 0) {
        warnings.push(`${rejectedEvents.length} intento(s) de asistencia rechazado(s) preservado(s).`);
      }
      const approvedCorrectionCount = dayAdjustments.filter(
        (adjustment) => adjustment.status === "approved",
      ).length;
      if (approvedCorrectionCount > 0) {
        warnings.push(`${approvedCorrectionCount} corrección(es) operativa(s) aprobada(s) aplicada(s).`);
      }

      const sourceSnapshot = {
        work_date: date,
        schedule_id: schedule?.id ?? null,
        exception_id: exception?.id ?? null,
        holiday_id: holiday?.date ?? null,
        event_ids: effective.sourceEventIds,
        rejected_event_ids: rejectedEvents.map((event) => event.id),
        attendance_adjustment_ids: dayAdjustments.map((adjustment) => adjustment.id),
        review_id: review?.id ?? null,
        absence_id: absence?.id ?? null,
        effective_clock_in: effective.effectiveClockIn,
        effective_clock_out: effective.effectiveClockOut,
        worked_minutes: effective.workedMinutes,
      };
      const inputFingerprint = fingerprint({
        status,
        scheduledHours: scheduledHours.toFixed(2),
        workedMinutes: effective.workedMinutes,
        sourceSnapshot,
      });

      const existing = existingByEmployeeDate.get(`${employee.id}:${date}`);
      if (existing?.status_source === "rh_manual") {
        skippedManual += 1;
        continue;
      }
      if (existing && existing.payroll_week_id !== payrollWeekId) {
        // The unique employee/date key prevents an entry from silently moving
        // between overlapping weeks.
        warnings.push("La fecha ya pertenece a otro periodo de nómina; se omitió.");
        blockers += 1;
        continue;
      }
      if (existing?.input_fingerprint === inputFingerprint) {
        unchanged += 1;
        continue;
      }

      rowsToUpsert.push({
        payroll_week_id: payrollWeekId,
        employee_hr_id: employee.id,
        work_date: date,
        day_status: status,
        status_source: "attendance_sync",
        source_review_id: review?.id ?? null,
        source_event_ids: effective.sourceEventIds,
        source_synced_at: assessment.sourceSyncedAt,
        scheduled_hours: Number(scheduledHours.toFixed(2)),
        worked_hours: Number((effective.workedMinutes / 60).toFixed(2)),
        ot_double_hours: 0,
        ot_triple_hours: 0,
        bonus_amount: 0,
        notes: warnings.join("; ") || null,
        reviewed_by: null,
        reviewed_at: null,
        effective_clock_in: effective.effectiveClockIn,
        effective_clock_out: effective.effectiveClockOut,
        worked_minutes: effective.workedMinutes,
        input_fingerprint: inputFingerprint,
        source_snapshot: sourceSnapshot,
      });

      synced += 1;
      if (["incomplete_attendance", "pending_capture", "manual_review"].includes(status)) {
        blockers += 1;
      }
    }
  }

  for (let index = 0; index < rowsToUpsert.length; index += 200) {
    const { error } = await supabase
      .from("payroll_day_entries")
      .upsert(rowsToUpsert.slice(index, index + 200) as never, {
        onConflict: "employee_hr_id,work_date",
      });
    if (error) {
      console.error("No se pudo sincronizar el lote de entradas de día", {
        code: error.code,
        message: error.message,
      });
      blockers += rowsToUpsert.length - index;
      synced = Math.max(0, synced - (rowsToUpsert.length - index));
      break;
    }
  }

  const auditResult = await writeAuditLog({
    actorId: state.profile.id,
    action: "payroll_week.synced",
    entityTable: "payroll_weeks",
    entityId: payrollWeekId,
    after: { synced, unchanged, skippedManual, blockers },
  });

  revalidatePath(`/admin/payroll/weeks/${payrollWeekId}`);
  revalidatePath("/admin/attendance");

  const auditMessage = auditResult.ok ? "" : " Auditoría no registrada.";
  return {
    status: blockers > 0 ? "warning" : "success",
    message: `Sincronización completada: ${synced} actualizadas, ${unchanged} sin cambios${skippedManual ? `, ${skippedManual} manuales preservadas` : ""}${blockers ? `, ${blockers} bloqueadores` : ""}.${auditMessage}`,
    synced,
    unchanged,
    skippedManual,
    blockers,
  };
}
