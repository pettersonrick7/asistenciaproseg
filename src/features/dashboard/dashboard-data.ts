import "server-only";

import { createClient } from "@/lib/supabase/server";
import { formatDateInputValue } from "@/lib/utils";
import type { BadgeTone } from "@/components/ui/badge";
import type {
  Database,
  PayrollDayStatus,
  PayrollWeekStatus,
} from "@/types/database";

const PAYROLL_BLOCKER_STATUSES: PayrollDayStatus[] = [
  "incomplete_attendance",
  "pending_capture",
  "manual_review",
];

export type DashboardShiftStatus =
  | "completed"
  | "late_completed"
  | "in_progress"
  | "late_in_progress"
  | "pending"
  | "rejected"
  | "absence"
  | "confirmed_absence"
  | "justified"
  | "holiday";

export type DashboardShift = {
  employeeId: string;
  employeeName: string;
  startTime: string;
  endTime: string;
  siteNames: string[];
  source: "schedule" | "override";
  clockIn: string | null;
  clockOut: string | null;
  lateMinutes: number;
  rejectedCount: number;
  absenceStatus: string | null;
  status: DashboardShiftStatus;
};

export type DashboardKpis = {
  activeEmployees: number;
  scheduledShifts: number;
  clockedIn: number;
  completedShifts: number;
  lateShifts: number;
  rejectedAttempts: number;
  pendingAbsences: number;
  payrollBlockers: number;
};

export type DashboardQueueItem = {
  id: string;
  title: string;
  description: string;
  count: number;
  href: string;
  tone: BadgeTone;
};

export type DashboardPayrollPeriod = {
  id: string;
  periodStart: string;
  periodEnd: string;
  status: PayrollWeekStatus;
  staleAt: string | null;
};

export type DashboardSnapshot = {
  date: string;
  generatedAt: string;
  holidayName: string | null;
  shifts: DashboardShift[];
  kpis: DashboardKpis;
  actions: DashboardQueueItem[];
  payrollPeriod: DashboardPayrollPeriod | null;
  warnings: string[];
};

type ProfileSummary = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "id" | "full_name"
>;
type ScheduleSummary = Pick<
  Database["public"]["Tables"]["schedules"]["Row"],
  "employee_id" | "site_id" | "start_time" | "end_time"
>;
type ExceptionSummary = Pick<
  Database["public"]["Tables"]["schedule_exceptions"]["Row"],
  | "employee_id"
  | "kind"
  | "site_id"
  | "start_time"
  | "end_time"
>;
type AttendanceEventSummary = Pick<
  Database["public"]["Tables"]["attendance_events"]["Row"],
  "id" | "employee_id" | "kind" | "result" | "server_time" | "late_minutes"
>;
type PayrollWeekSummary = Pick<
  Database["public"]["Tables"]["payroll_weeks"]["Row"],
  "id" | "period_start" | "period_end" | "status" | "stale_at"
>;

function periodContainsDate(
  period: Pick<PayrollWeekSummary, "period_start" | "period_end">,
  date: string,
): boolean {
  return period.period_start <= date && period.period_end >= date;
}

export async function getDashboardSnapshot(
  date = formatDateInputValue(new Date()),
): Promise<DashboardSnapshot> {
  const supabase = await createClient();
  const weekday = new Date(`${date}T12:00:00.000Z`).getUTCDay();
  const warnings: string[] = [];

  const [
    profilesResult,
    schedulesResult,
    exceptionsResult,
    assignmentsResult,
    sitesResult,
    eventsResult,
    absencesResult,
    attendanceAdjustmentsResult,
    holidaysResult,
    payrollWeeksResult,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name")
      .eq("role", "employee")
      .eq("active", true)
      .order("full_name"),
    supabase
      .from("schedules")
      .select("employee_id, site_id, start_time, end_time")
      .eq("weekday", weekday),
    supabase
      .from("schedule_exceptions")
      .select("employee_id, kind, site_id, start_time, end_time")
      .eq("work_date", date),
    supabase.from("employee_sites").select("employee_id, site_id"),
    supabase.from("work_sites").select("id, name").order("name"),
    supabase
      .from("attendance_events")
      .select("id, employee_id, kind, result, server_time, late_minutes")
      .eq("work_date", date)
      .order("server_time", { ascending: true }),
    supabase
      .from("absence_cases")
      .select("id, employee_id, status")
      .eq("work_date", date),
    supabase
      .from("attendance_adjustments")
      .select("id, employee_id, status")
      .eq("work_date", date)
      .eq("status", "pending"),
    supabase.from("holidays").select("date, name").eq("date", date).maybeSingle(),
    supabase
      .from("payroll_weeks")
      .select("id, period_start, period_end, status, stale_at")
      .order("period_start", { ascending: false })
      .limit(20),
  ]);

  if (profilesResult.error) {
    warnings.push("directorio del personal");
  }
  if (schedulesResult.error) {
    warnings.push("turnos programados");
  }
  if (exceptionsResult.error) {
    warnings.push("ajustes de horario");
  }
  if (assignmentsResult.error) {
    warnings.push("asignaciones de estación");
  }
  if (sitesResult.error) {
    warnings.push("estaciones de trabajo");
  }
  if (eventsResult.error) {
    warnings.push("eventos de asistencia");
  }
  if (absencesResult.error) {
    warnings.push("ausencias");
  }
  if (attendanceAdjustmentsResult.error) {
    warnings.push("correcciones de asistencia");
  }
  if (holidaysResult.error) {
    warnings.push("feriados");
  }
  if (payrollWeeksResult.error) {
    warnings.push("periodos de nómina");
  }

  const profiles: ProfileSummary[] = profilesResult.data ?? [];
  const schedules: ScheduleSummary[] = schedulesResult.data ?? [];
  const exceptions: ExceptionSummary[] = exceptionsResult.data ?? [];
  const attendanceEvents: AttendanceEventSummary[] = eventsResult.data ?? [];
  const payrollWeeks: PayrollWeekSummary[] = payrollWeeksResult.data ?? [];
  const holidayName = holidaysResult.data?.name ?? null;

  const openPayrollWeeks = payrollWeeks.filter(
    (period) => period.status !== "closed",
  );
  const payrollPeriod =
    openPayrollWeeks.find((period) => periodContainsDate(period, date)) ??
    openPayrollWeeks[0] ??
    payrollWeeks.find((period) => periodContainsDate(period, date)) ??
    payrollWeeks[0] ??
    null;

  let payrollBlockers = 0;
  let pendingPayrollAdjustments = 0;
  let pendingAdjustmentTarget: PayrollWeekSummary | null = null;

  const [blockersResult, adjustmentsResult] = await Promise.all([
    payrollPeriod
      ? supabase
          .from("payroll_day_entries")
          .select("id, payroll_week_id, work_date, day_status")
          .eq("payroll_week_id", payrollPeriod.id)
          .in("day_status", PAYROLL_BLOCKER_STATUSES)
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from("payroll_adjustments")
      .select("id, payroll_week_id, status", { count: "exact" })
      .eq("status", "pending")
      .limit(100),
  ]);

  if (blockersResult.error) {
    warnings.push("bloqueadores de nómina");
  } else {
    payrollBlockers = blockersResult.data.length;
  }

  if (adjustmentsResult.error) {
    warnings.push("ajustes de nómina");
  } else {
    const pendingAdjustments = adjustmentsResult.data;
    pendingPayrollAdjustments =
      adjustmentsResult.count ?? pendingAdjustments.length;
    const adjustmentWeekIds = new Set(
      pendingAdjustments.map((adjustment) => adjustment.payroll_week_id),
    );
    pendingAdjustmentTarget =
      payrollPeriod && adjustmentWeekIds.has(payrollPeriod.id)
        ? payrollPeriod
        : payrollWeeks.find((period) => adjustmentWeekIds.has(period.id)) ?? null;
  }

  const scheduleByEmployee = new Map(
    schedules.map((schedule) => [schedule.employee_id, schedule]),
  );
  const exceptionByEmployee = new Map(
    exceptions.map((exception) => [exception.employee_id, exception]),
  );
  const siteById = new Map(
    (sitesResult.data ?? []).map((site) => [site.id, site.name]),
  );
  const assignedSitesByEmployee = new Map<string, string[]>();

  for (const assignment of assignmentsResult.data ?? []) {
    const current = assignedSitesByEmployee.get(assignment.employee_id) ?? [];
    current.push(assignment.site_id);
    assignedSitesByEmployee.set(assignment.employee_id, current);
  }

  const eventsByEmployee = new Map<string, AttendanceEventSummary[]>();
  for (const event of attendanceEvents) {
    const current = eventsByEmployee.get(event.employee_id) ?? [];
    current.push(event);
    eventsByEmployee.set(event.employee_id, current);
  }

  const absenceByEmployee = new Map(
    (absencesResult.data ?? []).map((absence) => [
      absence.employee_id,
      absence.status,
    ]),
  );

  const shifts: DashboardShift[] = [];

  for (const employee of profiles) {
    const schedule = scheduleByEmployee.get(employee.id) ?? null;
    const exception = exceptionByEmployee.get(employee.id) ?? null;

    if (exception?.kind === "day_off") {
      continue;
    }

    const isOverride = exception?.kind === "override";
    const startTime =
      (isOverride ? exception?.start_time : null) ?? schedule?.start_time ?? null;
    const endTime =
      (isOverride ? exception?.end_time : null) ?? schedule?.end_time ?? null;

    if (!startTime || !endTime) {
      continue;
    }

    const employeeEvents = eventsByEmployee.get(employee.id) ?? [];
    const acceptedEvents = employeeEvents.filter(
      (event) => event.result === "accepted",
    );
    const clockInEvent =
      acceptedEvents.find((event) => event.kind === "in") ?? null;
    const clockOutEvent =
      acceptedEvents.find((event) => event.kind === "out") ?? null;
    const rejectedCount = employeeEvents.filter(
      (event) => event.result === "rejected",
    ).length;
    const lateMinutes = clockInEvent?.late_minutes ?? 0;
    const absenceStatus = absenceByEmployee.get(employee.id) ?? null;

    let status: DashboardShiftStatus;
    if (holidayName) {
      status = "holiday";
    } else if (clockInEvent && clockOutEvent) {
      status = lateMinutes > 0 ? "late_completed" : "completed";
    } else if (clockInEvent) {
      status = lateMinutes > 0 ? "late_in_progress" : "in_progress";
    } else if (absenceStatus === "pending_review") {
      status = "absence";
    } else if (absenceStatus === "confirmed_absence") {
      status = "confirmed_absence";
    } else if (absenceStatus === "justified") {
      status = "justified";
    } else if (rejectedCount > 0) {
      status = "rejected";
    } else {
      status = "pending";
    }

    const explicitSiteId = isOverride
      ? exception?.site_id ?? null
      : schedule?.site_id ?? null;
    const siteIds = explicitSiteId
      ? [explicitSiteId]
      : assignedSitesByEmployee.get(employee.id) ?? [];
    const siteNames = siteIds
      .map((siteId) => siteById.get(siteId))
      .filter((siteName): siteName is string => Boolean(siteName));

    shifts.push({
      employeeId: employee.id,
      employeeName: employee.full_name,
      startTime,
      endTime,
      siteNames,
      source: isOverride ? "override" : "schedule",
      clockIn: clockInEvent?.server_time ?? null,
      clockOut: clockOutEvent?.server_time ?? null,
      lateMinutes,
      rejectedCount,
      absenceStatus,
      status,
    });
  }

  shifts.sort(
    (left, right) =>
      left.startTime.localeCompare(right.startTime) ||
      left.employeeName.localeCompare(right.employeeName),
  );

  const pendingAbsences = (absencesResult.data ?? []).filter(
    (absence) => absence.status === "pending_review",
  ).length;
  const pendingAttendanceAdjustments =
    attendanceAdjustmentsResult.data?.length ?? 0;
  const rejectedAttempts = attendanceEvents.filter(
    (event) => event.result === "rejected",
  ).length;
  const clockedIn = shifts.filter((shift) => shift.clockIn !== null).length;
  const completedShifts = shifts.filter(
    (shift) => shift.clockIn !== null && shift.clockOut !== null,
  ).length;
  const lateShifts = shifts.filter((shift) => shift.lateMinutes > 0).length;

  const actions: DashboardQueueItem[] = [];

  if (payrollPeriod?.status === "ready_for_approval") {
    actions.push({
      id: "payroll-ready",
      title: "Periodo listo para aprobar",
      description: `${payrollPeriod.period_start} — ${payrollPeriod.period_end}`,
      count: 1,
      href: `/admin/payroll/weeks/${payrollPeriod.id}`,
      tone: "success",
    });
  }

  if (payrollBlockers > 0 && payrollPeriod) {
    actions.push({
      id: "payroll-blockers",
      title: "Entradas de nómina por revisar",
      description: "Hay días incompletos, pendientes o marcados para revisión manual.",
      count: payrollBlockers,
      href: `/admin/payroll/weeks/${payrollPeriod.id}`,
      tone: "error",
    });
  }

  if (pendingAbsences > 0) {
    actions.push({
      id: "pending-absences",
      title: "Ausencias pendientes de confirmar",
      description: "La jornada del día requiere una resolución administrativa.",
      count: pendingAbsences,
      href: `/admin/attendance?date=${date}`,
      tone: "warning",
    });
  }

  if (pendingAttendanceAdjustments > 0) {
    actions.push({
      id: "pending-attendance-adjustments",
      title: "Correcciones de asistencia pendientes",
      description: "Solicitudes enviadas que todavía no tienen resolución.",
      count: pendingAttendanceAdjustments,
      href: `/admin/attendance?date=${date}`,
      tone: "warning",
    });
  }

  if (rejectedAttempts > 0) {
    actions.push({
      id: "rejected-attempts",
      title: "Intentos de checada rechazados",
      description: "Revisa las razones operativas registradas por el dispositivo.",
      count: rejectedAttempts,
      href: `/admin/attendance?date=${date}`,
      tone: "error",
    });
  }

  if (pendingPayrollAdjustments > 0) {
    actions.push({
      id: "pending-payroll-adjustments",
      title: "Ajustes de nómina pendientes",
      description: "Conceptos registrados que esperan aprobación.",
      count: pendingPayrollAdjustments,
      href: pendingAdjustmentTarget
        ? `/admin/payroll/weeks/${pendingAdjustmentTarget.id}`
        : "/admin/payroll/weeks",
      tone: "warning",
    });
  }

  if (payrollPeriod?.stale_at) {
    actions.push({
      id: "payroll-stale",
      title: "Periodo de nómina desactualizado",
      description: "Las entradas del periodo cambiaron después de su última revisión.",
      count: 1,
      href: `/admin/payroll/weeks/${payrollPeriod.id}`,
      tone: "warning",
    });
  }

  return {
    date,
    generatedAt: new Date().toISOString(),
    holidayName,
    shifts,
    kpis: {
      activeEmployees: profiles.length,
      scheduledShifts: shifts.length,
      clockedIn,
      completedShifts,
      lateShifts,
      rejectedAttempts,
      pendingAbsences,
      payrollBlockers,
    },
    actions,
    payrollPeriod: payrollPeriod
      ? {
          id: payrollPeriod.id,
          periodStart: payrollPeriod.period_start,
          periodEnd: payrollPeriod.period_end,
          status: payrollPeriod.status,
          staleAt: payrollPeriod.stale_at,
        }
      : null,
    warnings,
  };
}
