import { describe, expect, it } from "vitest";

import { buildCalculationPublication } from "@/features/payroll/domain/calculation-publication";
import type { CalculationResultForPublication } from "@/features/payroll/domain/calculation-publication";

const result: CalculationResultForPublication = {
  input: {
    payrollWeekId: "week-1",
    periodStart: "2026-01-05",
    periodEnd: "2026-01-11",
    engineVersion: "1.1.0",
    parameterVersion: 1,
    parameterVersionId: "parameter-1",
    parameterChecksum: "checksum-1",
    sourceInputVersion: 4,
    employee: {
      employeeHrId: "employee-1",
      employeeCode: "EMP-001",
      employmentStatus: "active",
      weeklySalary: "1000.00",
      hireDate: "2026-01-01",
      terminationDate: null,
      shiftHoursPerDay: "8.00",
      fixedRestDay: 7,
    },
    days: [],
    approvedAdjustments: [],
    parameters: {
      version: 1,
      versionId: "parameter-1",
      checksum: "checksum-1",
      currency: "MXN",
      roundingScale: 2,
      roundingMode: "ROUND_HALF_UP",
      configuration: { ruleSet: "test" },
    },
  },
  result: {
    currency: "MXN",
    grossTotal: "1200.00",
    deductionsTotal: "150.00",
    netTotal: "1050.00",
    inputHash: "employee-hash",
    engineVersion: "1.1.0",
    earnings: [
      {
        conceptCode: "SALARY",
        description: "Salario",
        quantity: "1",
        rate: "1000.00",
        amount: "1000.00",
        sourceType: "calculation",
        sourceId: null,
      },
      {
        conceptCode: "BONUS",
        description: "Bono",
        quantity: "1",
        rate: "200.00",
        amount: "200.00",
        sourceType: "adjustment",
        sourceId: "adjustment-1",
      },
    ],
    deductions: [
      {
        conceptCode: "DEDUCTION",
        description: "Deducción",
        quantity: "1",
        rate: "150.00",
        amount: "150.00",
        sourceType: "adjustment",
        sourceId: "adjustment-2",
      },
    ],
    warnings: [],
    blockers: [],
  },
  validation: { blockers: [], warnings: [] },
};

describe("buildCalculationPublication", () => {
  it("keeps exact totals and records concept direction", () => {
    const publication = buildCalculationPublication({
      payrollWeekId: "week-1",
      calculationRevision: 2,
      expectedInputVersion: 4,
      parameterVersionId: "parameter-1",
      parameterChecksum: "checksum-1",
      calculationEngineVersion: "1.1.0",
      inputHash: "aggregate-hash",
      results: [result],
    });

    expect(publication.gross_total).toBe("1200.00");
    expect(publication.deductions_total).toBe("150.00");
    expect(publication.net_total).toBe("1050.00");
    expect(publication.reconciliation.varianceCount).toBe(0);
    expect(publication.lines[0]?.line_items.map((item) => item.metadata)).toEqual([
      { direction: "earning" },
      { direction: "earning" },
      { direction: "deduction" },
    ]);
  });

  it("builds the same request payload for concurrent retries", () => {
    const input = {
      payrollWeekId: "week-1",
      calculationRevision: 2,
      expectedInputVersion: 4,
      parameterVersionId: "parameter-1",
      parameterChecksum: "checksum-1",
      calculationEngineVersion: "1.1.0",
      inputHash: "aggregate-hash",
      results: [result],
    };

    expect(buildCalculationPublication(input)).toEqual(
      buildCalculationPublication(input),
    );
  });

  it("reports a reconciliation variance instead of hiding it", () => {
    const publication = buildCalculationPublication({
      payrollWeekId: "week-1",
      calculationRevision: 2,
      expectedInputVersion: 4,
      parameterVersionId: "parameter-1",
      parameterChecksum: "checksum-1",
      calculationEngineVersion: "1.1.0",
      inputHash: "aggregate-hash",
      results: [
        {
          ...result,
          result: { ...result.result, grossTotal: "1199.00" },
        },
      ],
    });

    expect(publication.reconciliation.varianceCount).toBe(1);
    expect(publication.reconciliation.totalVariance).toBe("1.00");
  });
});
