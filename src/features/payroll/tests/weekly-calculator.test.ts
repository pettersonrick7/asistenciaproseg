import { describe, it, expect } from "vitest";

import { calculateWeeklyPayroll } from "@/features/payroll/engine/weekly-calculator";
import { validatePayrollWeek } from "@/features/payroll/engine/validator";
import type { PayrollCalculationInput } from "@/features/payroll/engine/types";

const baseInput: PayrollCalculationInput = {
  payrollWeekId: "week-1",
  periodStart: "2026-01-05",
  periodEnd: "2026-01-11",
  engineVersion: "1.0.0",
  parameterVersion: 1,
  employee: {
    employeeHrId: "emp-1",
    employeeCode: "EMP-001",
    employmentStatus: "active",
    weeklySalary: "1000.00",
    hireDate: "2025-01-01",
    terminationDate: null,
    shiftHoursPerDay: "8",
    fixedRestDay: 7,
  },
  days: [
    { workDate: "2026-01-05", status: "worked", scheduledHours: "8.00", workedHours: "8.00", overtimeDoubleHours: "0.00", overtimeTripleHours: "0.00", bonusAmount: "0.00", warnings: [] },
    { workDate: "2026-01-06", status: "worked", scheduledHours: "8.00", workedHours: "8.00", overtimeDoubleHours: "0.00", overtimeTripleHours: "0.00", bonusAmount: "0.00", warnings: [] },
    { workDate: "2026-01-07", status: "worked", scheduledHours: "8.00", workedHours: "8.00", overtimeDoubleHours: "0.00", overtimeTripleHours: "0.00", bonusAmount: "0.00", warnings: [] },
    { workDate: "2026-01-08", status: "worked", scheduledHours: "8.00", workedHours: "8.00", overtimeDoubleHours: "0.00", overtimeTripleHours: "0.00", bonusAmount: "0.00", warnings: [] },
    { workDate: "2026-01-09", status: "worked", scheduledHours: "8.00", workedHours: "8.00", overtimeDoubleHours: "0.00", overtimeTripleHours: "0.00", bonusAmount: "0.00", warnings: [] },
    { workDate: "2026-01-10", status: "rest_day", scheduledHours: "0.00", workedHours: "0.00", overtimeDoubleHours: "0.00", overtimeTripleHours: "0.00", bonusAmount: "0.00", warnings: [] },
    { workDate: "2026-01-11", status: "rest_day", scheduledHours: "0.00", workedHours: "0.00", overtimeDoubleHours: "0.00", overtimeTripleHours: "0.00", bonusAmount: "0.00", warnings: [] },
  ],
  approvedAdjustments: [],
  parameters: {
    version: 1,
    currency: "MXN",
    roundingScale: 2,
    roundingMode: "ROUND_HALF_UP",
  },
};

describe("calculateWeeklyPayroll", () => {
  it("produces deterministic output for identical input", () => {
    const result1 = calculateWeeklyPayroll(baseInput);
    const result2 = calculateWeeklyPayroll(baseInput);

    expect(result1.inputHash).toBe(result2.inputHash);
    expect(result1.grossTotal).toBe(result2.grossTotal);
    expect(result1.netTotal).toBe(result2.netTotal);
  });

  it("calculates base salary for a full week", () => {
    const result = calculateWeeklyPayroll(baseInput);
    expect(result.grossTotal).toBe("1000.00");
    expect(result.blockers).toHaveLength(0);
  });

  it("detects unresolved days as blockers", () => {
    const input = {
      ...baseInput,
      days: baseInput.days.map((d, i) =>
        i === 0 ? { ...d, status: "incomplete_attendance" } : d,
      ),
    };
    const result = calculateWeeklyPayroll(input);
    expect(result.blockers.length).toBeGreaterThan(0);
    expect(result.blockers.some((b) => b.code === "UNRESOLVED_DAY")).toBe(true);
  });

  it("includes each approved earning adjustment exactly once", () => {
    const input = {
      ...baseInput,
      approvedAdjustments: [
        {
          id: "adj-1",
          conceptCode: "BONUS",
          description: "Bono de productividad",
          amount: "200.00",
          direction: "earning" as const,
          documentedReason: "Meta.colors",
        },
      ],
    };
    const result = calculateWeeklyPayroll(input);

    expect(result.grossTotal).toBe("1200.00");
    expect(result.netTotal).toBe("1200.00");
    expect(
      result.earnings.filter((concept) => concept.sourceId === "adj-1"),
    ).toHaveLength(1);
    expect(
      result.earnings.find((concept) => concept.sourceId === "adj-1")
        ?.documentedReason,
    ).toBe("Meta.colors");
  });

  it("handles deductions", () => {
    const input = {
      ...baseInput,
      approvedAdjustments: [
        {
          id: "adj-2",
          conceptCode: "OTHER_DEDUCTION",
          description: "Deducción autorizada",
          amount: "150.00",
          direction: "deduction" as const,
        },
      ],
    };
    const result = calculateWeeklyPayroll(input);
    expect(result.deductionsTotal).toBe("150.00");
    expect(result.netTotal).toBe("850.00");
  });

  it("reconciles an earning and a deduction in the same period", () => {
    const result = calculateWeeklyPayroll({
      ...baseInput,
      approvedAdjustments: [
        {
          id: "adj-1",
          conceptCode: "BONUS",
          description: "Bono de productividad",
          amount: "200.00",
          direction: "earning",
          documentedReason: "Meta.colors",
        },
        {
          id: "adj-2",
          conceptCode: "OTHER_DEDUCTION",
          description: "Deducción autorizada",
          amount: "150.00",
          direction: "deduction",
          documentedReason: "Autorización interna",
        },
      ],
    });

    expect(result.grossTotal).toBe("1200.00");
    expect(result.deductionsTotal).toBe("150.00");
    expect(result.netTotal).toBe("1050.00");
  });

  it("records engine version and parameter version", () => {
    const result = calculateWeeklyPayroll(baseInput);
    expect(result.engineVersion).toBe("2.0.0");
    expect(result.parameterVersion).toBe(1);
  });
});

describe("validatePayrollWeek", () => {
  it("validates a complete input", () => {
    const validation = validatePayrollWeek(baseInput);
    expect(validation.isValid).toBe(true);
    expect(validation.blockers).toHaveLength(0);
  });

  it("detects missing employee", () => {
    const input = { ...baseInput, employee: { ...baseInput.employee, employeeHrId: "" } };
    const validation = validatePayrollWeek(input);
    expect(validation.isValid).toBe(false);
  });

  it("detects invalid period", () => {
    const input = { ...baseInput, periodStart: "2026-01-11", periodEnd: "2026-01-05" };
    const validation = validatePayrollWeek(input);
    expect(validation.isValid).toBe(false);
  });

  it("detects no days", () => {
    const input = { ...baseInput, days: [] };
    const validation = validatePayrollWeek(input);
    expect(validation.isValid).toBe(false);
  });

  it("blocks an employee whose labor status is not active", () => {
    const validation = validatePayrollWeek({
      ...baseInput,
      employee: { ...baseInput.employee, employmentStatus: "inactive" },
    });
    expect(validation.blockers.some((blocker) => blocker.code === "EMPLOYEE_NOT_ACTIVE")).toBe(true);
  });

  it("blocks mid-period hiring until prorating is approved", () => {
    const validation = validatePayrollWeek({
      ...baseInput,
      employee: { ...baseInput.employee, hireDate: "2026-01-08" },
    });
    expect(validation.blockers.some((blocker) => blocker.code === "MID_PERIOD_HIRE")).toBe(true);
  });

  it("blocks mid-period termination until prorating is approved", () => {
    const validation = validatePayrollWeek({
      ...baseInput,
      employee: { ...baseInput.employee, terminationDate: "2026-01-08" },
    });
    expect(validation.blockers.some((blocker) => blocker.code === "MID_PERIOD_TERMINATION")).toBe(true);
  });
});