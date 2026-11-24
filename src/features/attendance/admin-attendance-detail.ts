import "server-only";

import { createClient } from "@/lib/supabase/server";
import { resolveEffectiveDay } from "@/features/attendance/effective-day";
import { applyApprovedAttendanceAdjustments, type EffectiveEvent } from "@/features/attendance/attendance-adjustments";
import { toShift } from "@/features/attendance/shift";
import type {
  AbsenceCase,
  AttendanceAdjustment,
  AttendanceEvent,
  DailySupervisorReview,
  Holiday,
  Profile,
  Schedule,
  ScheduleException,
  WorkSite,
} from "@/types/database";

export type AttendanceDetail = {
  workDate: string;
  profile: Profile | null;
  schedule: Schedule | null;
  exception: ScheduleException | null;
  holiday: Holiday | null;
  site: WorkSite | null;
  rawEvents: AttendanceEvent[];
  effectiveEvents: EffectiveEvent[];
  effective: ReturnType<typeof resolveEffectiveDay>;
  absence: AbsenceCase | null;
  review: DailySupervisorReview | null;
  adjustments: AttendanceAdjustment[];
};

export async function getAdminAttendanceDetail(
  profileId: string,
  workDate: string,
): Promise<AttendanceDetail | null> {
  const supabase = await createClient();
  const weekday = new Date(`${workDate}T12:00:00Z`).getUTCDay();
  const [profileResult, scheduleResult, exceptionResult, holidayResult, eventsResult, absenceResult, reviewResult, adjustmentsResult] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", profileId).maybeSingle(),
      supabase.from("schedules").select("*").eq("employee_id", profileId).eq("weekday", weekday).maybeSingle(),
      supabase.from("schedule_exceptions").select("*").eq("employee_id", profileId).eq("work_date", workDate).maybeSingle(),
      supabase.from("holidays").select("*").eq("date", workDate).maybeSingle(),
      supabase.from("attendance_events").select("*").eq("employee_id", profileId).eq("work_date", workDate).order("server_time"),
      supabase.from("absence_cases").select("*").eq("employee_id", profileId).eq("work_date", workDate).maybeSingle(),
      supabase.from("daily_supervisor_reviews").select("*").eq("employee_id", profileId).eq("work_date", workDate).maybeSingle(),
      supabase.from("attendance_adjustments").select("*").eq("employee_id", profileId).eq("work_date", workDate).order("created_at"),
    ]);

  if (!profileResult.data) return null;
  const schedule = scheduleResult.data ?? null;
  const exception = exceptionResult.data ?? null;
  const rawEvents = (eventsResult.data ?? []) as AttendanceEvent[];
  const adjustments = (adjustmentsResult.data ?? []) as AttendanceAdjustment[];
  const effectiveEvents = applyApprovedAttendanceAdjustments(rawEvents, adjustments);
  const shift = toShift(schedule, exception);
  let site: WorkSite | null = null;
  if (shift?.siteId) {
    const { data } = await supabase.from("work_sites").select("*").eq("id", shift.siteId).maybeSingle();
    site = data ?? null;
  }
  const effective = resolveEffectiveDay({
    workDate,
    shift: { schedule, exception },
    acceptedEvents: effectiveEvents
      .filter((event) => event.result === "accepted")
      .map((event) => ({ id: event.id, kind: event.kind, server_time: event.server_time })),
    hasRejectedEvents: rawEvents.some((event) => event.result === "rejected"),
  });

  return {
    workDate,
    profile: profileResult.data,
    schedule,
    exception,
    holiday: holidayResult.data ?? null,
    site,
    rawEvents,
    effectiveEvents,
    effective,
    absence: absenceResult.data ?? null,
    review: reviewResult.data ?? null,
    adjustments,
  };
}
