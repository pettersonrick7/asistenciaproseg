import type { Schedule, ScheduleException } from "@/types/database";

export type EffectiveShift = {
  siteId: string | null;
  startTime: string;
  endTime: string;
  graceMinutes: number;
  source: "schedule" | "override";
};

export function toShift(
  schedule: Schedule | null,
  exception: ScheduleException | null,
): EffectiveShift | null {
  if (exception?.kind === "day_off") {
    return null;
  }

  if (exception?.kind === "override") {
    return {
      siteId: exception.site_id,
      startTime: exception.start_time as string,
      endTime: exception.end_time as string,
      graceMinutes: exception.grace_minutes as number,
      source: "override",
    };
  }

  if (!schedule) {
    return null;
  }

  return {
    siteId: schedule.site_id,
    startTime: schedule.start_time,
    endTime: schedule.end_time,
    graceMinutes: schedule.grace_minutes,
    source: "schedule",
  };
}
