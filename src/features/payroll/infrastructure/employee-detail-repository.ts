import "server-only";

import { createClient } from "@/lib/supabase/server";
import type {
  AuditLog,
  AttendanceEvent,
  Device,
  EmployeeHr,
  EmployeeHrTerm,
  EmployeeSite,
  PayrollAdjustment,
  PayrollDayEntry,
  PayrollLine,
  PayrollWeek,
  Profile,
  Schedule,
  ScheduleException,
  WorkSite,
} from "@/types/database";

const EMPLOYEE_PUBLIC_COLUMNS =
  "id, profile_id, employee_code, full_name, position_id, job_title, employment_status, hire_date, termination_date, weekly_salary, shift_type, shift_hours_per_day, fixed_rest_day, infonavit_deduction_type, infonavit_deduction_value, sdi_reference, created_at, updated_at, created_by, updated_by";

export type EmployeeDetailData = {
  employee: EmployeeHr;
  profile: Profile | null;
  terms: EmployeeHrTerm[];
  sites: Array<EmployeeSite & { site: WorkSite | null }>;
  schedules: Schedule[];
  exceptions: ScheduleException[];
  devices: Device[];
  attendance: AttendanceEvent[];
  payrollWeeks: PayrollWeek[];
  payrollLines: PayrollLine[];
  dayEntries: PayrollDayEntry[];
  adjustments: PayrollAdjustment[];
  audit: AuditLog[];
  sensitive: {
    tax_identifier: string | null;
    nss: string | null;
  } | null;
};

export async function getEmployeeDetail(
  employeeHrId: string,
): Promise<EmployeeDetailData | null> {
  const supabase = await createClient();
  const { data: employeeData, error: employeeError } = await supabase
    .from("employee_hr")
    .select(EMPLOYEE_PUBLIC_COLUMNS)
    .eq("id", employeeHrId)
    .maybeSingle();
  if (employeeError || !employeeData) {
    if (employeeError) {
      console.error("No se pudo cargar el detalle HR", {
        employeeHrId,
        code: employeeError.code,
      });
    }
    return null;
  }
  const employee = {
    ...employeeData,
    tax_identifier: null,
    nss: null,
  } as EmployeeHr;

  const profileId = employee.profile_id;
  const [profileResult, termsResult, sitesResult, schedulesResult, exceptionsResult, devicesResult, attendanceResult, weeksResult, linesResult, daysResult, adjustmentsResult, auditResult, profileAuditResult, sensitiveResult] =
    await Promise.all([
      profileId
        ? supabase.from("profiles").select("*").eq("id", profileId).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      supabase
        .from("employee_hr_terms")
        .select("*")
        .eq("employee_hr_id", employeeHrId)
        .order("effective_from", { ascending: false }),
      profileId
        ? supabase.from("employee_sites").select("*").eq("employee_id", profileId)
        : Promise.resolve({ data: [], error: null }),
      profileId
        ? supabase.from("schedules").select("*").eq("employee_id", profileId).order("weekday")
        : Promise.resolve({ data: [], error: null }),
      profileId
        ? supabase
            .from("schedule_exceptions")
            .select("*")
            .eq("employee_id", profileId)
            .order("work_date", { ascending: false })
            .limit(100)
        : Promise.resolve({ data: [], error: null }),
      profileId
        ? supabase.from("devices").select("*").eq("employee_id", profileId).order("created_at", { ascending: false })
        : Promise.resolve({ data: [], error: null }),
      profileId
        ? supabase
            .from("attendance_events")
            .select("*")
            .eq("employee_id", profileId)
            .order("work_date", { ascending: false })
            .limit(100)
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from("payroll_weeks")
        .select("*")
        .order("period_start", { ascending: false })
        .limit(50),
      supabase
        .from("payroll_lines")
        .select("*")
        .eq("employee_hr_id", employeeHrId)
        .order("calculated_at", { ascending: false })
        .limit(50),
      supabase
        .from("payroll_day_entries")
        .select("*")
        .eq("employee_hr_id", employeeHrId)
        .order("work_date", { ascending: false })
        .limit(100),
      supabase
        .from("payroll_adjustments")
        .select("*")
        .eq("employee_hr_id", employeeHrId)
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("audit_logs")
        .select("*")
        .eq("entity_table", "employee_hr")
        .eq("entity_id", employeeHrId)
        .order("created_at", { ascending: false })
        .limit(50),
      profileId
        ? supabase
            .from("audit_logs")
            .select("*")
            .eq("entity_table", "profiles")
            .eq("entity_id", profileId)
            .order("created_at", { ascending: false })
            .limit(50)
        : Promise.resolve({ data: [], error: null }),
      supabase.rpc("get_employee_hr_sensitive", {
        p_employee_hr_id: employeeHrId,
      }),
    ]);

  const siteIds = (sitesResult.data ?? []).map((row) => row.site_id);
  const { data: workSites } = siteIds.length
    ? await supabase.from("work_sites").select("*").in("id", siteIds)
    : { data: [] };
  const siteMap = new Map((workSites ?? []).map((site) => [site.id, site]));
  const sensitiveRow =
    sensitiveResult.data && typeof sensitiveResult.data === "object" && !Array.isArray(sensitiveResult.data)
      ? (sensitiveResult.data as Record<string, unknown>)
      : null;

  return {
    employee,
    profile: (profileResult.data as Profile | null) ?? null,
    terms: (termsResult.data ?? []) as EmployeeHrTerm[],
    sites: (sitesResult.data ?? []).map((row) => ({
      ...row,
      site: siteMap.get(row.site_id) ?? null,
    })),
    schedules: (schedulesResult.data ?? []) as Schedule[],
    exceptions: (exceptionsResult.data ?? []) as ScheduleException[],
    devices: (devicesResult.data ?? []) as Device[],
    attendance: (attendanceResult.data ?? []) as AttendanceEvent[],
    payrollWeeks: (weeksResult.data ?? []) as PayrollWeek[],
    payrollLines: (linesResult.data ?? []) as PayrollLine[],
    dayEntries: (daysResult.data ?? []) as PayrollDayEntry[],
    adjustments: (adjustmentsResult.data ?? []) as PayrollAdjustment[],
    audit: [
      ...((auditResult.data ?? []) as AuditLog[]),
      ...((profileAuditResult.data ?? []) as AuditLog[]),
    ].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    sensitive: sensitiveResult.error
      ? null
      : {
          tax_identifier:
            typeof sensitiveRow?.tax_identifier === "string"
              ? sensitiveRow.tax_identifier
              : null,
          nss:
            typeof sensitiveRow?.nss === "string"
              ? sensitiveRow.nss
              : null,
        },
  };
}
