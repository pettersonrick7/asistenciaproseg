import { describe, expect, it } from "vitest";

import { resolveEffectiveEmployeeTerms } from "@/features/payroll/domain/effective-terms";
import type { EmployeeHrTerm } from "@/types/database";

const employee = {
  weekly_salary: 500,
  shift_hours_per_day: 8,
  fixed_rest_day: 7,
  position_id: null,
  job_title: null,
};

function term(overrides: Partial<EmployeeHrTerm> = {}): EmployeeHrTerm {
  return {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    employee_hr_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    effective_from: "2026-01-01",
    effective_to: null,
    position_id: null,
    job_title: null,
    weekly_salary: 1200,
    salary_basis: "weekly",
    shift_type: null,
    shift_hours_per_day: 8,
    fixed_rest_day: 7,
    created_by: null,
    updated_by: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("resolveEffectiveEmployeeTerms", () => {
  it("uses the effective term salary for the period", () => {
    const result = resolveEffectiveEmployeeTerms({
      employee,
      terms: [term()],
      periodStart: "2026-01-05",
      periodEnd: "2026-01-11",
    });

    expect(result.status).toBe("resolved");
    expect(result.weeklySalary).toBe("1200.00");
    expect(result.blockers).toHaveLength(0);
  });

  it("blocks legacy employees without an effective term", () => {
    const result = resolveEffectiveEmployeeTerms({
      employee,
      terms: [],
      periodStart: "2026-01-05",
      periodEnd: "2026-01-11",
    });

    expect(result.status).toBe("missing");
    expect(result.blockers[0]?.code).toBe("MISSING_EFFECTIVE_TERM");
  });

  it("blocks multiple different terms within one period", () => {
    const result = resolveEffectiveEmployeeTerms({
      employee,
      terms: [
        term(),
        term({
          id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          effective_from: "2026-01-08",
          weekly_salary: 1300,
        }),
      ],
      periodStart: "2026-01-05",
      periodEnd: "2026-01-11",
    });

    expect(result.status).toBe("ambiguous");
    expect(result.blockers.some((blocker) => blocker.code === "MID_PERIOD_TERM_CHANGE")).toBe(true);
  });
});
