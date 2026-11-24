import "server-only";

import { createClient } from "@/lib/supabase/server";
import { formatDateInputValue } from "@/lib/utils";
import { toShift, type EffectiveShift } from "@/features/attendance/shift";
import type {
  AttendanceEvent,
  Profile,
  ScheduleException,
  WorkSite,
} from "@/types/database";

export type TeamMemberStatus = {
  employee: Profile;
  shift: EffectiveShift | null;
  site: WorkSite | null;
  state: "no_shift" | "day_off" | "holiday" | "pending" | "clocked_in" | "closed";
  clockIn: AttendanceEvent | null;
  clockOut: AttendanceEvent | null;
};

export async function getTeamStatus(
  employeeIds: string[],
  date = new Date(),
): Promise<{ statuses: TeamMemberStatus[]; holidayName: string | null }> {
  if (employeeIds.length === 0) {
    return { statuses: [], holidayName: null };
  }

  const supabase = await createClient();
  const workDate = formatDateInputValue(date);
  const weekday = new Date(`${workDate}T12:00:00Z`).getUTCDay();

  const [
    profilesResult,
    eventsResult,
    schedulesResult,
    exceptionsResult,
    holidayResult,
    sitesResult,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("*")
      .in("id", employeeIds)
      .order("full_name"),
    supabase
      .from("attendance_events")
      .select("*")
      .in("employee_id", employeeIds)
      .eq("work_date", workDate)
      .eq("result", "accepted")
      .order("server_time", { ascending: true }),
    supabase
      .from("schedules")
      .select("*")
      .in("employee_id", employeeIds)
      .eq("weekday", weekday),
    supabase
      .from("schedule_exceptions")
      .select("*")
      .in("employee_id", employeeIds)
      .eq("work_date", workDate),
    supabase.from("holidays").select("*").eq("date", workDate).maybeSingle(),
    supabase.from("work_sites").select("*"),
  ]);

  const profiles = profilesResult.data ?? [];
  const events = eventsResult.data ?? [];
  const schedules = schedulesResult.data ?? [];
  const exceptions = exceptionsResult.data ?? [];
  const holidayName = holidayResult.data?.name ?? null;
  const sites = new Map(
    (sitesResult.data ?? []).map((site) => [site.id, site]),
  );

  const eventsByEmployee = new Map<string, AttendanceEvent[]>();
  events.forEach((event) => {
    const current = eventsByEmployee.get(event.employee_id) ?? [];
    current.push(event);
    eventsByEmployee.set(event.employee_id, current);
  });

  const scheduleByEmployee = new Map(
    schedules.map((schedule) => [schedule.employee_id, schedule]),
  );
  const exceptionByEmployee = new Map<string, ScheduleException>(
    exceptions.map((exception) => [exception.employee_id, exception]),
  );

  const statuses = profiles.map((employee) => {
    const schedule = scheduleByEmployee.get(employee.id) ?? null;
    const exception = exceptionByEmployee.get(employee.id) ?? null;
    const shift = toShift(schedule, exception);
    const site = shift && shift.siteId ? (sites.get(shift.siteId) ?? null) : null;
    const employeeEvents = eventsByEmployee.get(employee.id) ?? [];
    const clockIn =
      employeeEvents.find((event) => event.kind === "in") ?? null;
    const clockOut =
      employeeEvents.find((event) => event.kind === "out") ?? null;

    let state: TeamMemberStatus["state"];

    if (holidayName) {
      state = "holiday";
    } else if (exception?.kind === "day_off") {
      state = "day_off";
    } else if (!shift) {
      state = "no_shift";
    } else if (clockIn && clockOut) {
      state = "closed";
    } else if (clockIn) {
      state = "clocked_in";
    } else {
      state = "pending";
    }

    return { employee, shift, site, state, clockIn, clockOut };
  });

  return { statuses, holidayName };
}
