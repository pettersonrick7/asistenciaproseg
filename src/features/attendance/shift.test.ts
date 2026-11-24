import { describe, expect, it } from "vitest";

import { toShift } from "@/features/attendance/shift";
import type { Schedule, ScheduleException } from "@/types/database";

const schedule: Schedule = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  employee_id: "11111111-1111-4111-8111-111111111111",
  weekday: 1,
  site_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  start_time: "08:00:00",
  end_time: "17:00:00",
  grace_minutes: 10,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

const exception: ScheduleException = {
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  employee_id: schedule.employee_id,
  work_date: "2026-01-05",
  kind: "override",
  site_id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  start_time: "09:30:00",
  end_time: "18:30:00",
  grace_minutes: 5,
  reason: "Cambio de turno",
  created_by: null,
  created_at: "2026-01-04T00:00:00Z",
};

describe("toShift", () => {
  it("returns the weekly schedule when there is no exception", () => {
    expect(toShift(schedule, null)).toEqual({
      siteId: schedule.site_id,
      startTime: "08:00:00",
      endTime: "17:00:00",
      graceMinutes: 10,
      source: "schedule",
    });
  });

  it("prefers a date override over the weekly schedule", () => {
    expect(toShift(schedule, exception)).toEqual({
      siteId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      startTime: "09:30:00",
      endTime: "18:30:00",
      graceMinutes: 5,
      source: "override",
    });
  });

  it("returns null without a schedule or override", () => {
    expect(toShift(null, null)).toBeNull();
  });

  it("returns null for a day off exception", () => {
    const dayOff: ScheduleException = {
      ...exception,
      kind: "day_off",
      site_id: null,
      start_time: null,
      end_time: null,
      grace_minutes: null,
    };

    expect(toShift(schedule, dayOff)).toBeNull();
  });
});
