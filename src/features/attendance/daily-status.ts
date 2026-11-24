import "server-only";

import { createClient } from "@/lib/supabase/server";
import { formatDateInputValue } from "@/lib/utils";
import {
  toShift,
  type EffectiveShift,
} from "@/features/attendance/shift";
import type {
  AttendanceEvent,
  Schedule,
  ScheduleException,
  WorkSite,
} from "@/types/database";

export type DailyStatusState =
  | "no_shift"
  | "day_off"
  | "holiday"
  | "pending"
  | "clocked_in"
  | "closed";

export type DailyStatus = {
  workDate: string;
  weekday: number;
  state: DailyStatusState;
  shift: EffectiveShift | null;
  site: WorkSite | null;
  holidayName: string | null;
  exception: ScheduleException | null;
  schedule: Schedule | null;
  events: AttendanceEvent[];
  clockIn: AttendanceEvent | null;
  clockOut: AttendanceEvent | null;
};

export async function getDailyStatus(
  employeeId: string,
  date = new Date(),
): Promise<DailyStatus> {
  const supabase = await createClient();
  const workDate = formatDateInputValue(date);
  const weekday = new Date(`${workDate}T12:00:00Z`).getUTCDay();

  const [exceptionResult, holidayResult, scheduleResult, eventsResult] =
    await Promise.all([
      supabase
        .from("schedule_exceptions")
        .select("*")
        .eq("employee_id", employeeId)
        .eq("work_date", workDate)
        .maybeSingle(),
      supabase
        .from("holidays")
        .select("*")
        .eq("date", workDate)
        .maybeSingle(),
      supabase
        .from("schedules")
        .select("*")
        .eq("employee_id", employeeId)
        .eq("weekday", weekday)
        .maybeSingle(),
      supabase
        .from("attendance_events")
        .select("*")
        .eq("employee_id", employeeId)
        .eq("work_date", workDate)
        .eq("result", "accepted")
        .order("server_time", { ascending: true }),
    ]);

  const exception = exceptionResult.data ?? null;
  const holiday = holidayResult.data ?? null;
  const schedule = scheduleResult.data ?? null;
  const events = eventsResult.data ?? [];
  const shift = toShift(schedule, exception);
  const clockIn = events.find((event) => event.kind === "in") ?? null;
  const clockOut = events.find((event) => event.kind === "out") ?? null;

  let site: WorkSite | null = null;

  if (shift) {
    // Resolve site: from schedule/exception, or from employee_sites if station-agnostic
    let resolvedSiteId = shift.siteId;

    if (!resolvedSiteId) {
      const { data: assignment } = await supabase
        .from("employee_sites")
        .select("site_id")
        .eq("employee_id", employeeId)
        .limit(1)
        .maybeSingle();

      resolvedSiteId = assignment?.site_id ?? null;
    }

    if (resolvedSiteId) {
      const { data } = await supabase
        .from("work_sites")
        .select("*")
        .eq("id", resolvedSiteId)
        .maybeSingle();

      site = data ?? null;
    }
  }

  let state: DailyStatusState;

  if (holiday) {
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

  return {
    workDate,
    weekday,
    state,
    shift,
    site,
    holidayName: holiday?.name ?? null,
    exception,
    schedule,
    events,
    clockIn,
    clockOut,
  };
}
