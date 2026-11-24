import { describe, expect, it } from "vitest";

import { holidaySchema } from "@/features/holidays/schemas";
import {
  createScheduleSchema,
  weeklyScheduleSchema,
} from "@/features/schedules/schemas";
import { workSiteSchema } from "@/features/sites/schemas";
import { createSupervisorAssignmentSchema } from "@/features/supervisors/schemas";

describe("workSiteSchema", () => {
  it("coerces numeric strings and accepts a valid geofence", () => {
    const parsed = workSiteSchema.parse({
      name: "  Oficina Centro  ",
      lat: "29.0729",
      lng: "-110.9559",
      radius_m: "80",
    });

    expect(parsed.name).toBe("Oficina Centro");
    expect(parsed.lat).toBeCloseTo(29.0729);
    expect(parsed.lng).toBeCloseTo(-110.9559);
    expect(parsed.radius_m).toBe(80);
  });

  it("rejects a radius outside the operational range", () => {
    expect(
      workSiteSchema.safeParse({
        name: "Oficina Centro",
        lat: "29.0729",
        lng: "-110.9559",
        radius_m: "5",
      }).success,
    ).toBe(false);

    expect(
      workSiteSchema.safeParse({
        name: "Oficina Centro",
        lat: "29.0729",
        lng: "-110.9559",
        radius_m: "501",
      }).success,
    ).toBe(false);
  });
});

describe("createScheduleSchema", () => {
  const validSchedule = {
    employee_id: "11111111-1111-4111-8111-111111111111",
    weekday: "1",
    site_id: "22222222-2222-4222-8222-222222222222",
    start_time: "08:00",
    end_time: "17:00",
    grace_minutes: "10",
  };

  it("normalizes times to seconds and coerces numbers", () => {
    const parsed = createScheduleSchema.parse(validSchedule);

    expect(parsed.start_time).toBe("08:00:00");
    expect(parsed.end_time).toBe("17:00:00");
    expect(parsed.weekday).toBe(1);
    expect(parsed.grace_minutes).toBe(10);
  });

  it("allows overnight shifts (end before start)", () => {
    expect(
      createScheduleSchema.safeParse({
        ...validSchedule,
        end_time: "06:00",
      }).success,
    ).toBe(true);
  });
});

describe("weeklyScheduleSchema", () => {
  const validWeekly = {
    employee_id: "11111111-1111-4111-8111-111111111111",
    site_id: "22222222-2222-4222-8222-222222222222",
    start_time: "08:00",
    end_time: "16:00",
    grace_minutes: "10",
    weekdays: ["1", "2", "3", "4", "5"],
    clear_unselected: "true",
  };

  it("parses valid weekly schedule with coerced weekday numbers and boolean", () => {
    const parsed = weeklyScheduleSchema.parse(validWeekly);

    expect(parsed.start_time).toBe("08:00:00");
    expect(parsed.end_time).toBe("16:00:00");
    expect(parsed.weekdays).toEqual([1, 2, 3, 4, 5]);
    expect(parsed.clear_unselected).toBe(true);
  });

  it("rejects empty weekdays list", () => {
    expect(
      weeklyScheduleSchema.safeParse({
        ...validWeekly,
        weekdays: [],
      }).success,
    ).toBe(false);
  });
});

describe("holidaySchema", () => {
  it("trims the name and accepts a valid date", () => {
    const parsed = holidaySchema.parse({
      date: "2026-09-16",
      name: "  Día de la Independencia  ",
    });

    expect(parsed.name).toBe("Día de la Independencia");
  });

  it("rejects an invalid date and a blank name", () => {
    expect(
      holidaySchema.safeParse({ date: "2026-13-01", name: "Feriado" }).success,
    ).toBe(false);
    expect(
      holidaySchema.safeParse({ date: "2026-09-16", name: "  " }).success,
    ).toBe(false);
  });
});

describe("createSupervisorAssignmentSchema", () => {
  it("rejects self-supervision", () => {
    const result = createSupervisorAssignmentSchema.safeParse({
      supervisor_id: "11111111-1111-4111-8111-111111111111",
      employee_id: "11111111-1111-4111-8111-111111111111",
      active_from: "2026-09-16",
    });

    expect(result.success).toBe(false);
  });

  it("accepts a supervisor assigned to an employee", () => {
    expect(
      createSupervisorAssignmentSchema.safeParse({
        supervisor_id: "11111111-1111-4111-8111-111111111111",
        employee_id: "22222222-2222-4222-8222-222222222222",
        active_from: "2026-09-16",
      }).success,
    ).toBe(true);
  });
});
