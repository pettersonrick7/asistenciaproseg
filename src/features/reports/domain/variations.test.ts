import { describe, expect, it } from "vitest";

import {
  comparePayrollVariations,
  VariationCompatibilityError,
} from "@/features/reports/domain/variations";
import type { ArtifactSnapshot } from "@/features/reports/artifacts/types";

function snapshot(
  id: string,
  currency: string,
  employees: Array<{
    id: string;
    code: string;
    name: string;
    conceptCode: string;
    amount: string;
  }>,
): ArtifactSnapshot {
  return {
    snapshotId: id,
    snapshotChecksum: `checksum-${id}`,
    snapshotSchemaVersion: 1,
    closedAt: "2026-01-12T12:00:00.000Z",
    week: {
      id: `week-${id}`,
      periodStart: "2026-01-05",
      periodEnd: "2026-01-11",
      calculationRevision: 1,
      sourceInputVersion: 1,
    },
    employer: { displayName: "Empresa de prueba" },
    payment: { date: null },
    parameter: {
      id: `parameter-${id}`,
      version: 1,
      schemaVersion: 1,
      currency,
      checksum: "parameter-checksum",
    },
    engineVersion: "engine-v1",
    revision: {
      calculationRevision: 1,
      inputHash: "input-hash",
      grossTotal: employees
        .reduce((total, employee) => total + Number(employee.amount), 0)
        .toFixed(2),
      deductionsTotal: "0.00",
      netTotal: employees
        .reduce((total, employee) => total + Number(employee.amount), 0)
        .toFixed(2),
      employeeCount: employees.length,
    },
    employees: employees.map((employee) => ({
      id: employee.id,
      profileId: null,
      employeeCode: employee.code,
      fullName: employee.name,
      positionId: null,
      positionName: null,
      siteId: null,
      siteName: null,
    })),
    lines: employees.map((employee) => ({
      id: `line-${employee.id}`,
      employeeHrId: employee.id,
      calculationRevision: 1,
      currency,
      grossTotal: employee.amount,
      deductionsTotal: "0.00",
      netTotal: employee.amount,
      concepts: [
        {
          id: `concept-${employee.id}`,
          payrollLineId: `line-${employee.id}`,
          employeeHrId: employee.id,
          conceptCode: employee.conceptCode,
          description: employee.conceptCode,
          direction: "earning",
          quantity: "1.00",
          rate: employee.amount,
          amount: employee.amount,
          documentedReason: null,
        },
      ],
    })),
  };
}

describe("payroll variations", () => {
  it("subtracts baseline from comparison and keeps a missing baseline distinct", () => {
    const baseline = snapshot("baseline", "MXN", [
      {
        id: "employee-1",
        code: "EMP-001",
        name: "Ana",
        conceptCode: "BASE",
        amount: "1000.00",
      },
    ]);
    const comparison = snapshot("comparison", "MXN", [
      {
        id: "employee-1",
        code: "EMP-001",
        name: "Ana",
        conceptCode: "BASE",
        amount: "1200.00",
      },
      {
        id: "employee-2",
        code: "EMP-002",
        name: "Luis",
        conceptCode: "BONUS",
        amount: "100.00",
      },
    ]);

    const result = comparePayrollVariations(baseline, comparison);
    const changed = result.rows.find(
      (row) => row.employeeCode === "EMP-001" && row.conceptCode === "BASE",
    );
    const added = result.rows.find(
      (row) => row.employeeCode === "EMP-002" && row.conceptCode === "BONUS",
    );

    expect(result.subtractionDirection).toBe("Comparación - línea base");
    expect(changed).toMatchObject({
      baselineAmount: "1000.00",
      comparisonAmount: "1200.00",
      delta: "200.00",
      change: "changed",
    });
    expect(added).toMatchObject({
      baselineAmount: null,
      comparisonAmount: "100.00",
      delta: null,
      change: "added",
    });
  });

  it("rejects the same snapshot and incompatible currencies", () => {
    const baseline = snapshot("baseline", "MXN", [
      {
        id: "employee-1",
        code: "EMP-001",
        name: "Ana",
        conceptCode: "BASE",
        amount: "1000.00",
      },
    ]);
    const comparison = snapshot("comparison", "USD", [
      {
        id: "employee-1",
        code: "EMP-001",
        name: "Ana",
        conceptCode: "BASE",
        amount: "1000.00",
      },
    ]);

    expect(() => comparePayrollVariations(baseline, baseline)).toThrowError(
      VariationCompatibilityError,
    );
    expect(() => comparePayrollVariations(baseline, comparison)).toThrowError(
      VariationCompatibilityError,
    );
  });
});
