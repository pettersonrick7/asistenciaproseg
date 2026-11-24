import "server-only";

import { applyApprovedAttendanceAdjustments } from "@/features/attendance/attendance-adjustments";
import { resolveEffectiveDay } from "@/features/attendance/effective-day";
import { toShift } from "@/features/attendance/shift";
import { createClient } from "@/lib/supabase/server";
import type {
  AbsenceCase,
  AttendanceAdjustment,
  AttendanceEvent,
  Database,
  EmployeeHr,
  Profile,
  Schedule,
  ScheduleException,
  WorkSite,
} from "@/types/database";
import type { AttendanceReportFilters } from "@/features/reports/domain/filters";
import {
  getReportScope,
  scopeAllowsEmployeeOnDate,
  supervisorIdsForEmployeeOnDate,
} from "@/features/reports/infrastructure/report-scope";

const MAX_SOURCE_ROWS = 20_000;

export type AttendanceReportStatus =
  | "worked"
  | "late"
  | "incomplete"
  | "absent"
  | "justified"
  | "day_off"
  | "holiday"
  | "no_shift"
  | "rejected_only";

export type AttendanceReportRow = {
  employeeId: string;
  employeeCode: string | null;
  employeeName: string;
  positionId: string | null;
  positionName: string | null;
  siteId: string | null;
  siteName: string | null;
  workDate: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  effectiveClockIn: string | null;
  effectiveClockOut: string | null;
  workedMinutes: number;
  lateMinutes: number | null;
  status: AttendanceReportStatus;
  absenceStatus: AbsenceCase["status"] | null;
  rejectedCount: number;
  warnings: string[];
};

export type IncidentReportType =
  | "missing"
  | "rejected"
  | "absence"
  | "correction";

export type IncidentReportRow = {
  id: string;
  type: IncidentReportType;
  employeeId: string;
  employeeCode: string | null;
  employeeName: string;
  siteId: string | null;
  siteName: string | null;
  workDate: string;
  status: string;
  supervisorIds: string[];
  nextAction: string;
};

type AttendanceSource = {
  actor: Pick<Profile, "id" | "role">;
  from: string;
  to: string;
  profiles: Profile[];
  hrByProfile: Map<string, EmployeeHr>;
  sites: WorkSite[];
  siteById: Map<string, WorkSite>;
  employeeSites: Map<string, string[]>;
  schedules: Schedule[];
  exceptions: ScheduleException[];
  events: AttendanceEvent[];
  absences: AbsenceCase[];
  adjustments: AttendanceAdjustment[];
  holidays: Database["public"]["Tables"]["holidays"]["Row"][];
  scope: Awaited<ReturnType<typeof getReportScope>>;
};

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function assertBounded<T>(rows: T[], source: string): T[] {
  if (rows.length > MAX_SOURCE_ROWS) {
    throw new Error(
      `La consulta de ${source} superó el límite de ${MAX_SOURCE_ROWS} filas. Reduce el rango o los filtros.`,
    );
  }
  return rows;
}

function mapByEmployeeAndDate<T extends { employee_id: string; work_date: string }>(
  rows: T[],
) {
  const result = new Map<string, T[]>();
  for (const row of rows) {
    const key = `${row.employee_id}:${row.work_date}`;
    const list = result.get(key) ?? [];
    list.push(row);
    result.set(key, list);
  }
  return result;
}

async function loadAttendanceSource(
  actor: Pick<Profile, "id" | "role">,
  from: string,
  to: string,
): Promise<AttendanceSource> {
  const supabase = await createClient();
  const scope = await getReportScope(actor, from, to);
  const employeeIds = [...scope.employeeIds].sort();
  const emptySource = (): AttendanceSource => ({
    actor,
    from,
    to,
    profiles: [],
    hrByProfile: new Map(),
    sites: [],
    siteById: new Map(),
    employeeSites: new Map(),
    schedules: [],
    exceptions: [],
    events: [],
    absences: [],
    adjustments: [],
    holidays: [],
    scope,
  });
  if (employeeIds.length === 0) return emptySource();

  const weekdays = unique(
    Array.from({ length: Math.max(1, daysBetweenInclusive(from, to)) }, (_, index) => {
      const date = new Date(`${from}T12:00:00Z`);
      date.setUTCDate(date.getUTCDate() + index);
      return date.getUTCDay();
    }),
  );

  const [profilesResult, hrResult, sitesResult, employeeSitesResult] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name, role, active, must_change_password, created_at, updated_at")
        .in("id", employeeIds)
        .eq("role", "employee")
        .order("full_name"),
      actor.role === "admin" || actor.role === "rh"
        ? supabase
            .from("employee_hr")
            .select("id, profile_id, employee_code, full_name, position_id, job_title, employment_status")
            .in("profile_id", employeeIds)
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from("work_sites")
        .select("id, name, active, lat, lng, radius_m, created_at, updated_at")
        .order("name"),
      supabase.from("employee_sites").select("employee_id, site_id").in("employee_id", employeeIds),
    ]);

  if (profilesResult.error) {
    throw new Error("No se pudieron cargar los perfiles del reporte.");
  }
  if (hrResult.error) {
    throw new Error("No se pudieron cargar los datos laborales del reporte.");
  }
  if (sitesResult.error) {
    throw new Error("No se pudieron cargar las estaciones del reporte.");
  }
  if (employeeSitesResult.error) {
    throw new Error("No se pudieron cargar las asignaciones de estación.");
  }

  const [schedulesResult, exceptionsResult, eventsResult, absencesResult, adjustmentsResult, holidaysResult] =
    await Promise.all([
      supabase
        .from("schedules")
        .select("*")
        .in("employee_id", employeeIds)
        .in("weekday", weekdays)
        .limit(MAX_SOURCE_ROWS + 1),
      supabase
        .from("schedule_exceptions")
        .select("*")
        .in("employee_id", employeeIds)
        .gte("work_date", from)
        .lte("work_date", to)
        .limit(MAX_SOURCE_ROWS + 1),
      supabase
        .from("attendance_events")
        .select("id, employee_id, work_date, kind, result, server_time, site_id, late_minutes, reason")
        .in("employee_id", employeeIds)
        .gte("work_date", from)
        .lte("work_date", to)
        .order("server_time")
        .limit(MAX_SOURCE_ROWS + 1),
      supabase
        .from("absence_cases")
        .select("id, employee_id, work_date, status, reviewed_by, reviewed_at, created_at, updated_at")
        .in("employee_id", employeeIds)
        .gte("work_date", from)
        .lte("work_date", to)
        .limit(MAX_SOURCE_ROWS + 1),
      supabase
        .from("attendance_adjustments")
        .select("id, employee_id, work_date, adjustment_kind, target_event_id, proposed_kind, proposed_server_time, status, created_by, created_at, reviewed_by, reviewed_at")
        .in("employee_id", employeeIds)
        .gte("work_date", from)
        .lte("work_date", to)
        .limit(MAX_SOURCE_ROWS + 1),
      supabase
        .from("holidays")
        .select("date, name, created_at")
        .gte("date", from)
        .lte("date", to)
        .limit(MAX_SOURCE_ROWS + 1),
    ]);

  for (const [error, source] of [
    [schedulesResult.error, "horarios"],
    [exceptionsResult.error, "excepciones"],
    [eventsResult.error, "eventos de asistencia"],
    [absencesResult.error, "ausencias"],
    [adjustmentsResult.error, "correcciones"],
    [holidaysResult.error, "días festivos"],
  ] as const) {
    if (error) throw new Error(`No se pudieron cargar ${source} del reporte.`);
  }

  const profiles = (profilesResult.data ?? []) as Profile[];
  const hrRows = (hrResult.data ?? []) as EmployeeHr[];
  const sites = (sitesResult.data ?? []) as WorkSite[];
  const employeeSites = new Map<string, string[]>();
  for (const assignment of employeeSitesResult.data ?? []) {
    const list = employeeSites.get(assignment.employee_id) ?? [];
    list.push(assignment.site_id);
    employeeSites.set(assignment.employee_id, list);
  }

  return {
    actor,
    from,
    to,
    profiles,
    hrByProfile: new Map(
      hrRows
        .filter((employee) => employee.profile_id)
        .map((employee) => [employee.profile_id as string, employee]),
    ),
    sites,
    siteById: new Map(sites.map((site) => [site.id, site])),
    employeeSites,
    schedules: assertBounded((schedulesResult.data ?? []) as Schedule[], "horarios"),
    exceptions: assertBounded(
      (exceptionsResult.data ?? []) as ScheduleException[],
      "excepciones",
    ),
    events: assertBounded(
      (eventsResult.data ?? []) as AttendanceEvent[],
      "eventos de asistencia",
    ),
    absences: assertBounded(
      (absencesResult.data ?? []) as AbsenceCase[],
      "ausencias",
    ),
    adjustments: assertBounded(
      (adjustmentsResult.data ?? []) as AttendanceAdjustment[],
      "correcciones",
    ),
    holidays: assertBounded(
      (holidaysResult.data ?? []) as Database["public"]["Tables"]["holidays"]["Row"][],
      "días festivos",
    ),
    scope,
  };
}

function daysBetweenInclusive(from: string, to: string): number {
  const start = Date.parse(`${from}T12:00:00Z`);
  const end = Date.parse(`${to}T12:00:00Z`);
  return Math.max(1, Math.floor((end - start) / 86_400_000) + 1);
}

function deriveAttendanceReportRows(
  source: AttendanceSource,
  filters: AttendanceReportFilters,
): AttendanceReportRow[] {
  const scheduleMap = new Map(
    source.schedules.map((schedule) => [
      `${schedule.employee_id}:${schedule.weekday}`,
      schedule,
    ]),
  );
  const exceptionsByEmployeeDate = mapByEmployeeAndDate(source.exceptions);
  const eventsByEmployeeDate = mapByEmployeeAndDate(source.events);
  const absencesByEmployeeDate = mapByEmployeeAndDate(source.absences);
  const adjustmentsByEmployeeDate = mapByEmployeeAndDate(source.adjustments);
  const holidayByDate = new Map(
    source.holidays.map((holiday) => [holiday.date, holiday]),
  );

  const rows: AttendanceReportRow[] = [];
  for (const profile of source.profiles) {
    const hr = source.hrByProfile.get(profile.id) ?? null;
    const employeeCode = hr?.employee_code ?? null;
    const positionId = hr?.position_id ?? null;
    const positionName = hr?.job_title ?? null;

    for (
      let date = source.from;
      date <= source.to;
      date = addUtcDay(date)
    ) {
      if (!scopeAllowsEmployeeOnDate(source.actor, source.scope, profile.id, date)) {
        continue;
      }
      const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
      const schedule = scheduleMap.get(`${profile.id}:${weekday}`) ?? null;
      const exception =
        exceptionsByEmployeeDate.get(`${profile.id}:${date}`)?.[0] ?? null;
      const events = eventsByEmployeeDate.get(`${profile.id}:${date}`) ?? [];
      const absence = absencesByEmployeeDate.get(`${profile.id}:${date}`)?.[0] ?? null;
      const adjustments =
        adjustmentsByEmployeeDate.get(`${profile.id}:${date}`) ?? [];
      const holiday = holidayByDate.get(date) ?? null;
      const shift = toShift(schedule, exception);
      const hasEvidence =
        Boolean(shift) ||
        Boolean(exception) ||
        Boolean(holiday) ||
        events.length > 0 ||
        Boolean(absence) ||
        adjustments.length > 0;
      if (!hasEvidence) continue;

      const effectiveEvents = applyApprovedAttendanceAdjustments(
        events,
        adjustments,
      );
      const acceptedEvents = effectiveEvents.filter(
        (event) => event.result === "accepted",
      );
      const rejectedEvents = events.filter((event) => event.result === "rejected");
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

      const effectiveClockInEvent = acceptedEvents.find(
        (event) =>
          event.kind === "in" &&
          event.server_time === effective.effectiveClockIn,
      );
      const rawClockIn = events
        .filter((event) => event.kind === "in" && event.result === "accepted")
        .sort((left, right) => left.server_time.localeCompare(right.server_time))[0];
      const lateMinutes = rawClockIn?.late_minutes ?? null;
      const punchSiteId =
        effectiveClockInEvent?.site_id ??
        acceptedEvents.find((event) => event.kind === "in")?.site_id ??
        null;
      const assignedSiteIds = source.employeeSites.get(profile.id) ?? [];
      const siteId =
        shift?.siteId ?? punchSiteId ?? assignedSiteIds[0] ?? null;
      const siteName = siteId ? source.siteById.get(siteId)?.name ?? null : null;

      let status: AttendanceReportStatus;
      if (holiday && effective.state !== "worked") {
        status = "holiday";
      } else if (exception?.kind === "day_off") {
        status = "day_off";
      } else if (effective.state === "worked") {
        status = lateMinutes && lateMinutes > 0 ? "late" : "worked";
      } else if (effective.state === "incomplete") {
        status = "incomplete";
      } else if (effective.state === "rejected_only") {
        status = "rejected_only";
      } else if (absence?.status === "justified") {
        status = "justified";
      } else if (absence) {
        status = "absent";
      } else if (shift) {
        status = "absent";
      } else {
        status = "no_shift";
      }

      if (
        filters.employeeId &&
        filters.employeeId !== profile.id &&
        filters.employeeId !== hr?.id
      ) {
        continue;
      }
      if (filters.positionId && filters.positionId !== positionId) continue;
      if (filters.siteId && filters.siteId !== siteId) continue;
      if (filters.status !== "all" && filters.status !== status) continue;

      rows.push({
        employeeId: profile.id,
        employeeCode,
        employeeName: profile.full_name,
        positionId,
        positionName,
        siteId,
        siteName,
        workDate: date,
        scheduledStart: shift ? shift.startTime.slice(0, 5) : null,
        scheduledEnd: shift ? shift.endTime.slice(0, 5) : null,
        effectiveClockIn: effective.effectiveClockIn,
        effectiveClockOut: effective.effectiveClockOut,
        workedMinutes: effective.workedMinutes,
        lateMinutes,
        status,
        absenceStatus: absence?.status ?? null,
        rejectedCount: rejectedEvents.length,
        warnings: effective.warnings,
      });
    }
  }

  return rows.sort((left, right) => {
    const dateOrder = right.workDate.localeCompare(left.workDate);
    if (dateOrder !== 0) return dateOrder;
    const codeOrder = (left.employeeCode ?? left.employeeName).localeCompare(
      right.employeeCode ?? right.employeeName,
      "es-MX",
    );
    return codeOrder || left.employeeId.localeCompare(right.employeeId);
  });
}

export async function getAttendanceReportRows(
  actor: Pick<Profile, "id" | "role">,
  filters: AttendanceReportFilters,
): Promise<AttendanceReportRow[]> {
  const source = await loadAttendanceSource(actor, filters.from, filters.to);
  return deriveAttendanceReportRows(source, filters);
}

function addUtcDay(date: string): string {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + 1);
  return value.toISOString().slice(0, 10);
}

export async function getIncidentReportRows(
  actor: Pick<Profile, "id" | "role">,
  filters: {
    from: string;
    to: string;
    type: string;
    status: string;
    siteId: string | null;
    supervisorId: string | null;
  },
): Promise<IncidentReportRow[]> {
  const source = await loadAttendanceSource(actor, filters.from, filters.to);
  const attendanceRows = deriveAttendanceReportRows(source, {
    from: filters.from,
    to: filters.to,
    employeeId: null,
    positionId: null,
    siteId: null,
    status: "all",
    page: 1,
  });
  const attendanceByEmployeeDate = new Map(
    attendanceRows.map((row) => [`${row.employeeId}:${row.workDate}`, row]),
  );
  const profileById = new Map(source.profiles.map((profile) => [profile.id, profile]));
  const hrByProfile = source.hrByProfile;
  const rows: IncidentReportRow[] = [];

  const employeeDetails = (employeeId: string, workDate: string) => {
    const profile = profileById.get(employeeId);
    const hr = hrByProfile.get(employeeId);
    const assignments = source.employeeSites.get(employeeId) ?? [];
    const attendance = attendanceByEmployeeDate.get(`${employeeId}:${workDate}`);
    const siteId = attendance?.siteId ?? assignments[0] ?? null;
    return {
      employeeId,
      employeeCode: hr?.employee_code ?? null,
      employeeName: profile?.full_name ?? "Empleado del equipo",
      siteId,
      siteName:
        attendance?.siteName ??
        (siteId ? source.siteById.get(siteId)?.name ?? null : null),
      workDate,
      supervisorIds: supervisorIdsForEmployeeOnDate(
        source.scope,
        employeeId,
        workDate,
      ),
    };
  };

  const matches = (
    row: Omit<IncidentReportRow, "id" | "type" | "status" | "nextAction">,
    type: IncidentReportType,
    status: string,
    nextAction: string,
    id: string,
  ) => {
    if (!scopeAllowsEmployeeOnDate(source.actor, source.scope, row.employeeId, row.workDate)) {
      return false;
    }
    if (filters.type !== "all" && filters.type !== type) return false;
    if (filters.status !== "all" && filters.status !== status) return false;
    if (filters.siteId && filters.siteId !== row.siteId) return false;
    if (
      filters.supervisorId &&
      !row.supervisorIds.includes(filters.supervisorId)
    ) {
      return false;
    }
    rows.push({ ...row, id, type, status, nextAction });
    return true;
  };

  for (const absence of source.absences) {
    const details = employeeDetails(absence.employee_id, absence.work_date);
    matches(
      details,
      "absence",
      absence.status,
      absence.status === "pending_review"
        ? "Revisar y resolver la ausencia"
        : "Verificar resolución registrada",
      `absence:${absence.id}`,
    );
  }

  for (const event of source.events) {
    if (event.result !== "rejected") continue;
    const details = employeeDetails(event.employee_id, event.work_date);
    matches(
      details,
      "rejected",
      "rejected",
      "Revisar el intento rechazado en el detalle de asistencia",
      `rejected:${event.id}`,
    );
  }

  for (const adjustment of source.adjustments) {
    const details = employeeDetails(adjustment.employee_id, adjustment.work_date);
    matches(
      details,
      "correction",
      adjustment.status,
      adjustment.status === "pending"
        ? "Revisar la corrección propuesta"
        : adjustment.status === "approved"
          ? "Validar la corrección aprobada"
          : "Consultar el rechazo de la corrección",
      `correction:${adjustment.id}`,
    );
  }

  for (const attendance of attendanceRows) {
    if (attendance.status !== "incomplete") continue;
    const details = employeeDetails(attendance.employeeId, attendance.workDate);
    matches(
      {
        ...details,
        siteId: attendance.siteId,
        siteName: attendance.siteName,
      },
      "missing",
      "missing",
      "Completar o resolver el registro de asistencia",
      `missing:${attendance.employeeId}:${attendance.workDate}`,
    );
  }

  return rows.sort((left, right) => {
    const dateOrder = right.workDate.localeCompare(left.workDate);
    if (dateOrder !== 0) return dateOrder;
    return left.id.localeCompare(right.id);
  });
}
