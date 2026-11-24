import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { calculateWeeklyPayroll } from "@/features/payroll/engine/weekly-calculator";
import { validatePayrollWeek } from "@/features/payroll/engine/validator";
import { resolveEffectiveEmployeeTerms } from "@/features/payroll/domain/effective-terms";
import type { PayrollCalculationInput } from "@/features/payroll/engine/types";

type GoldenDay = string | { status: string; overtimeDoubleHours?: string; overtimeTripleHours?: string };
type GoldenAdjustment = { id: string; conceptCode: string; description: string; amount: string; direction: "earning" | "deduction" };
type GoldenCase = {
  id: string;
  salaryWeekly: string;
  shiftHours: string;
  hireDate?: string;
  termEffectiveFrom?: string;
  rules: Record<string, number>;
  days: GoldenDay[];
  adjustments?: GoldenAdjustment[];
  expectedNet?: string;
  expectedBlocker?: string;
};

const cases = JSON.parse(
  readFileSync(join(process.cwd(), "src/features/payroll/golden/payroll-cases.json"), "utf8"),
) as GoldenCase[];

function makeDay(index: number, day: GoldenDay) {
  const status = typeof day === "string" ? day : day.status;
  return {
    workDate: `2026-01-${String(5 + index).padStart(2, "0")}`,
    status,
    scheduledHours: status === "rest_day" || status === "holiday_not_worked" ? "0.00" : "8.00",
    workedHours: status === "rest_day" || status === "holiday_not_worked" ? "0.00" : "8.00",
    overtimeDoubleHours: typeof day === "string" ? "0.00" : day.overtimeDoubleHours ?? "0.00",
    overtimeTripleHours: typeof day === "string" ? "0.00" : day.overtimeTripleHours ?? "0.00",
    bonusAmount: "0.00",
    warnings: [],
  };
}

describe("payroll golden cases", () => {
  for (const testCase of cases) {
    it(`${testCase.id}: ${testCase.id}`, () => {
      const input: PayrollCalculationInput = {
        payrollWeekId: `golden-${testCase.id}`,
        periodStart: "2026-01-05",
        periodEnd: "2026-01-11",
        engineVersion: "2.0.0",
        parameterVersion: 1,
        employee: {
          employeeHrId: `emp-${testCase.id}`,
          employeeCode: `EMP-${testCase.id}`,
          employmentStatus: "active",
          weeklySalary: testCase.salaryWeekly,
          hireDate: testCase.hireDate ?? "2025-01-01",
          terminationDate: null,
          shiftHoursPerDay: testCase.shiftHours,
          fixedRestDay: 7,
          effectiveTerm: testCase.termEffectiveFrom
            ? {
                status: "resolved",
                termId: `term-${testCase.id}`,
                effectiveFrom: testCase.termEffectiveFrom,
                effectiveTo: null,
                salaryBasis: "weekly",
                applicableTermIds: [`term-${testCase.id}`],
              }
            : undefined,
        },
        days: testCase.days.map((day, index) => makeDay(index, day)),
        approvedAdjustments: (testCase.adjustments ?? []).map((adjustment) => ({
          id: adjustment.id,
          conceptCode: adjustment.conceptCode,
          description: adjustment.description,
          amount: adjustment.amount,
          direction: adjustment.direction,
        })),
        parameters: {
          version: 1,
          currency: "MXN",
          roundingScale: 2,
          roundingMode: "ROUND_HALF_UP",
          configuration: {
            ruleSet: "golden",
            provisional: true,
            ...testCase.rules,
          },
        },
      };

      const result = calculateWeeklyPayroll(input);
      // Golden cases are hand-computed; see payroll-cases.json for arithmetic.

      if (testCase.expectedBlocker) {
        const validation = validatePayrollWeek(input);
        const effectiveTermsBlockers = testCase.termEffectiveFrom
          ? resolveEffectiveEmployeeTerms({
              employee: {
                weekly_salary: Number(testCase.salaryWeekly),
                shift_hours_per_day: Number(testCase.shiftHours),
                fixed_rest_day: 7,
                position_id: null,
                job_title: null,
              },
              terms: [
                {
                  id: `term-${testCase.id}`,
                  employee_hr_id: `emp-${testCase.id}`,
                  effective_from: testCase.termEffectiveFrom,
                  effective_to: null,
                  position_id: null,
                  job_title: null,
                  weekly_salary: Number(testCase.salaryWeekly),
                  salary_basis: "weekly",
                  shift_type: null,
                  shift_hours_per_day: Number(testCase.shiftHours),
                  fixed_rest_day: 7,
                  created_by: null,
                  updated_by: null,
                  created_at: "2026-01-01T00:00:00.000Z",
                  updated_at: "2026-01-01T00:00:00.000Z",
                } as never,
              ],
              periodStart: input.periodStart,
              periodEnd: input.periodEnd,
            }).blockers
          : [];
        const hasBlocker =
          result.blockers.some(
            (blocker) =>
              blocker.code.includes(testCase.expectedBlocker!) ||
              blocker.message.includes(testCase.expectedBlocker!),
          ) ||
          validation.blockers.some(
            (blocker) =>
              blocker.code.includes(testCase.expectedBlocker!) ||
              blocker.message.includes(testCase.expectedBlocker!),
          ) ||
          effectiveTermsBlockers.some((blocker) =>
            blocker.code.includes(testCase.expectedBlocker!),
          );
        expect(hasBlocker).toBe(true);
      } else if (testCase.expectedNet) {
        expect(result.netTotal).toBe(testCase.expectedNet);
      }
    });
  }
});
