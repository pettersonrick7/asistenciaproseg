import "server-only";

import { createClient } from "@/lib/supabase/server";
import { resolveEffectiveDay } from "@/features/attendance/effective-day";
import { applyApprovedAttendanceAdjustments } from "@/features/attendance/attendance-adjustments";
import { toShift } from "@/features/attendance/shift";
import type { AttendanceAdjustment, AttendanceEvent } from "@/types/database";

export interface AdminAttendanceRow {
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  siteId: string | null;
  siteName: string | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  clockIn: string | null;
  clockOut: string | null;
  clockInDistance: number | null;
  clockInAccuracy: number | null;
  lateMinutes: number | null;
  workedHours: number | null;
  status: "on_time" | "late" | "on_shift" | "incomplete" | "absent" | "day_off" | "holiday" | "no_shift";
  absenceStatus: string | null;
  rejectedCount: number;
  eventCount: number;
  hasRejectedEvents: boolean;
  hasApprovedCorrections: boolean;
}

export type AdminAttendanceFilters = {
  search?: string;
  status?: string;
  siteId?: string;
};

export async function getAdminAttendanceForDate(
  date: string,
  filters: AdminAttendanceFilters = {},
): Promise<AdminAttendanceRow[]> {
  const supabase = await createClient();
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  const [profilesResult, hrResult, sitesResult, assignmentsResult, schedulesResult, exceptionsResult, holidaysResult, eventsResult, absencesResult, adjustmentsResult] =
    await Promise.all([
      supabase.from("profiles").select("id, full_name, role, active").eq("role", "employee").order("full_name"),
      supabase.from("employee_hr").select("profile_id, employee_code, employment_status").eq("employment_status", "active"),
      supabase.from("work_sites").select("id, name").order("name"),
      supabase.from("employee_sites").select("employee_id, site_id"),
      supabase.from("schedules").select("*").eq("weekday", weekday),
      supabase.from("schedule_exceptions").select("*").eq("work_date", date),
      supabase.from("holidays").select("*").eq("date", date).maybeSingle(),
      supabase.from("attendance_events").select("*").eq("work_date", date).order("server_time"),
      supabase.from("absence_cases").select("*").eq("work_date", date),
      supabase.from("attendance_adjustments").select("*").eq("work_date", date).eq("status", "approved"),
    ]);

  const employees = (profilesResult.data ?? []).filter((profile) => profile.active || filters.status === "all");
  const hrMap = new Map((hrResult.data ?? []).map((hr) => [hr.profile_id, hr]));
  const siteMap = new Map((sitesResult.data ?? []).map((site) => [site.id, site]));
  const scheduleMap = new Map(
    (schedulesResult.data ?? []).map((schedule) => [schedule.employee_id, schedule]),
  );
  const exceptionMap = new Map(
    (exceptionsResult.data ?? []).map((exception) => [exception.employee_id, exception]),
  );
  const absenceMap = new Map(
    (absencesResult.data ?? []).map((absence) => [absence.employee_id, absence]),
  );
  const assignmentMap = new Map(
    (assignmentsResult.data ?? []).map((assignment) => [assignment.employee_id, assignment.site_id]),
  );
  const eventsByEmployee = new Map<string, AttendanceEvent[]>();
  for (const event of eventsResult.data ?? []) {
    const list = eventsByEmployee.get(event.employee_id) ?? [];
    list.push(event);
    eventsByEmployee.set(event.employee_id, list);
  }
  const adjustmentsByEmployee = new Map<string, AttendanceAdjustment[]>();
  for (const adjustment of (adjustmentsResult.data ?? []) as AttendanceAdjustment[]) {
    const list = adjustmentsByEmployee.get(adjustment.employee_id) ?? [];
    list.push(adjustment);
    adjustmentsByEmployee.set(adjustment.employee_id, list);
  }

  const rows: AdminAttendanceRow[] = [];
  for (const employee of employees) {
    const schedule = scheduleMap.get(employee.id) ?? null;
    const exception = exceptionMap.get(employee.id) ?? null;
    const shift = toShift(schedule, exception);
    const events = eventsByEmployee.get(employee.id) ?? [];
    const approvedAdjustments = adjustmentsByEmployee.get(employee.id) ?? [];
    const effectiveEvents = applyApprovedAttendanceAdjustments(
      events,
      approvedAdjustments,
    );
    const accepted = effectiveEvents.filter((event) => event.result === "accepted");
    const rejected = events.filter((event) => event.result === "rejected");
    const effective = resolveEffectiveDay({
      workDate: date,
      shift: { schedule, exception },
      acceptedEvents: accepted.map((event) => ({
        id: event.id,
        kind: event.kind,
        server_time: event.server_time,
      })),
      hasRejectedEvents: rejected.length > 0,
    });
    const clockIn = accepted.find((event) => event.kind === "in") ?? null;
    const clockOut = accepted.filter((event) => event.kind === "out").at(-1) ?? null;
    const absence = absenceMap.get(employee.id) ?? null;
    const approvedJustification = approvedAdjustments.some(
      (adjustment) => adjustment.adjustment_kind === "justify_absence",
    );
    const siteId = shift?.siteId ?? assignmentMap.get(employee.id) ?? null;
    const siteName = siteId ? siteMap.get(siteId)?.name ?? null : null;
    const lateMinutes = clockIn?.late_minutes ?? null;

    let status: AdminAttendanceRow["status"] = "no_shift";
    if (holidaysResult.data) {
      status = "holiday";
    } else if (exception?.kind === "day_off") {
      status = "day_off";
    } else if (shift) {
      if (clockIn && clockOut) status = lateMinutes && lateMinutes > 0 ? "late" : "on_time";
      else if (clockIn) status = "on_shift";
      else if (absence?.status === "justified" || approvedJustification) status = "day_off";
      else if (absence) status = "absent";
      else status = rejected.length > 0 ? "incomplete" : "absent";
    } else if (rejected.length > 0) {
      status = "incomplete";
    }

    const employeeCode = hrMap.get(employee.id)?.employee_code ?? employee.id.slice(0, 8).toUpperCase();
    const search = filters.search?.trim().toLowerCase();
    if (search && !`${employee.full_name} ${employeeCode}`.toLowerCase().includes(search)) continue;
    if (filters.status && filters.status !== "all" && status !== filters.status) continue;
    if (filters.siteId && siteId !== filters.siteId) continue;

    rows.push({
      employeeId: employee.id,
      employeeName: employee.full_name,
      employeeCode,
      siteId,
      siteName,
      scheduledStart: shift ? shift.startTime.slice(0, 5) : null,
      scheduledEnd: shift ? shift.endTime.slice(0, 5) : null,
      clockIn: effective.effectiveClockIn,
      clockOut: effective.effectiveClockOut,
      clockInDistance: clockIn?.distance_m ?? null,
      clockInAccuracy: clockIn?.accuracy_m ?? null,
      lateMinutes,
      workedHours: effective.workedMinutes > 0 ? Number((effective.workedMinutes / 60).toFixed(2)) : null,
      status,
      absenceStatus: absence?.status ?? null,
      rejectedCount: rejected.length,
      eventCount: events.length,
      hasRejectedEvents: rejected.length > 0,
      hasApprovedCorrections: approvedAdjustments.length > 0,
    });
  }

  return rows;
}
