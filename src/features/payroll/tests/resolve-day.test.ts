import { describe, it, expect } from "vitest";

import { resolvePayrollDay } from "@/features/payroll/attendance/resolve-day";

describe("resolvePayrollDay", () => {
  it("maps valid clock-in + clock-out on a work day to 'worked'", () => {
    const result = resolvePayrollDay({
      employeeHrId: "emp-1",
      workDate: "2026-01-05",
      hasClockIn: true,
      hasClockOut: true,
      isRestDay: false,
      isHoliday: false,
      scheduledHours: 8,
    });

    expect(result.status).toBe("worked");
    expect(result.warnings).toHaveLength(0);
  });

  it("maps missing clock-out to 'incomplete_attendance'", () => {
    const result = resolvePayrollDay({
      employeeHrId: "emp-1",
      workDate: "2026-01-05",
      hasClockIn: true,
      hasClockOut: false,
      isRestDay: false,
      isHoliday: false,
      scheduledHours: 8,
    });

    expect(result.status).toBe("incomplete_attendance");
    expect(result.warnings).toContain("Falta registro de entrada o salida.");
  });

  it("maps rest day without work to 'rest_day'", () => {
    const result = resolvePayrollDay({
      employeeHrId: "emp-1",
      workDate: "2026-01-04",
      hasClockIn: false,
      hasClockOut: false,
      isRestDay: true,
      isHoliday: false,
      scheduledHours: 0,
    });

    expect(result.status).toBe("rest_day");
  });

  it("maps work on rest day to 'worked_on_rest_day'", () => {
    const result = resolvePayrollDay({
      employeeHrId: "emp-1",
      workDate: "2026-01-04",
      hasClockIn: true,
      hasClockOut: true,
      isRestDay: true,
      isHoliday: false,
      scheduledHours: 8,
    });

    expect(result.status).toBe("worked_on_rest_day");
  });

  it("maps holiday without work to 'holiday_not_worked'", () => {
    const result = resolvePayrollDay({
      employeeHrId: "emp-1",
      workDate: "2026-01-01",
      hasClockIn: false,
      hasClockOut: false,
      isRestDay: false,
      isHoliday: true,
      holidayName: "Año Nuevo",
      scheduledHours: 0,
    });

    expect(result.status).toBe("holiday_not_worked");
  });

  it("maps holiday with work to 'holiday_worked'", () => {
    const result = resolvePayrollDay({
      employeeHrId: "emp-1",
      workDate: "2026-01-01",
      hasClockIn: true,
      hasClockOut: true,
      isRestDay: false,
      isHoliday: true,
      holidayName: "Año Nuevo",
      scheduledHours: 8,
    });

    expect(result.status).toBe("holiday_worked");
  });

  it("maps pending supervisor review to 'pending_capture'", () => {
    const result = resolvePayrollDay({
      employeeHrId: "emp-1",
      workDate: "2026-01-05",
      hasClockIn: true,
      hasClockOut: true,
      isRestDay: false,
      isHoliday: false,
      scheduledHours: 8,
      supervisorReviewStatus: "pending",
    });

    expect(result.status).toBe("pending_capture");
  });

  it("maps needs_correction to 'manual_review'", () => {
    const result = resolvePayrollDay({
      employeeHrId: "emp-1",
      workDate: "2026-01-05",
      hasClockIn: true,
      hasClockOut: true,
      isRestDay: false,
      isHoliday: false,
      scheduledHours: 8,
      supervisorReviewStatus: "needs_correction",
    });

    expect(result.status).toBe("manual_review");
  });

  it("manual override takes precedence", () => {
    const result = resolvePayrollDay({
      employeeHrId: "emp-1",
      workDate: "2026-01-05",
      hasClockIn: true,
      hasClockOut: true,
      isRestDay: false,
      isHoliday: false,
      scheduledHours: 8,
      manualOverride: {
        status: "justified_absence",
        reason: "Permiso especial",
        reviewedBy: "rh-user",
      },
    });

    expect(result.status).toBe("justified_absence");
    expect(result.source).toBe("rh_manual");
  });
});