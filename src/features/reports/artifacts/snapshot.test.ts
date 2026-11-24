import { describe, expect, it } from "vitest";

import {
  buildClosedSnapshotModel,
  selectArtifactEmployees,
  SnapshotSelectionError,
  SnapshotValidationError,
} from "@/features/reports/artifacts/snapshot";
import {
  createBatchReceiptModels,
  createReceiptModel,
} from "@/features/reports/artifacts/receipt";

function validSnapshotData() {
  return {
    schema_version: 1,
    week: {
      id: "40000000-0000-4000-8000-000000000001",
      period_start: "2026-01-05",
      period_end: "2026-01-11",
      calculation_revision: 3,
      source_input_version: 8,
    },
    parameter: {
      id: "50000000-0000-4000-8000-000000000001",
      version: 2,
      schema_version: 1,
      currency: "MXN",
      checksum: "parameter-checksum",
    },
    engine_version: "payroll-engine-v3",
    revision: {
      calculation_revision: 3,
      input_hash: "input-hash",
      gross_total: 1200,
      deductions_total: 150,
      net_total: 1050,
      employee_count: 2,
    },
    employees: [
      {
        id: "20000000-0000-4000-8000-000000000002",
        profile_id: "30000000-0000-4000-8000-000000000002",
        employee_code: "EMP-002",
        full_name: "Ana Gómez",
        position_id: "60000000-0000-4000-8000-000000000001",
        job_title: "Analista",
        tax_identifier: "SECRET-TAX",
        bank_account: "SECRET-BANK",
        notes: "NOTA INTERNA",
        lat: 29.1,
        lng: -110.9,
      },
      {
        id: "20000000-0000-4000-8000-000000000001",
        profile_id: "30000000-0000-4000-8000-000000000001",
        employee_code: "EMP-001",
        full_name: "Ángel Ñúñez",
        job_title: "Supervisor",
        tax_identifier: "OTHER-TAX",
        bank_account: "OTHER-BANK",
      },
    ],
    lines: [
      {
        id: "10000000-0000-4000-8000-000000000002",
        employee_hr_id: "20000000-0000-4000-8000-000000000002",
        calculation_revision: 3,
        currency: "MXN",
        earnings_total: 200,
        gross_total: 200,
        deductions_total: 150,
        net_total: 50,
      },
      {
        id: "10000000-0000-4000-8000-000000000001",
        employee_hr_id: "20000000-0000-4000-8000-000000000001",
        calculation_revision: 3,
        currency: "MXN",
        earnings_total: 1000,
        gross_total: 1000,
        deductions_total: 0,
        net_total: 1000,
      },
    ],
    line_items: [
      {
        id: "11000000-0000-4000-8000-000000000001",
        payroll_line_id: "10000000-0000-4000-8000-000000000001",
        concept_code: "BASE_SALARY",
        description: "Salario base",
        quantity: 1,
        rate: 1000,
        amount: 1000,
        metadata: { direction: "earning" },
      },
      {
        id: "11000000-0000-4000-8000-000000000002",
        payroll_line_id: "10000000-0000-4000-8000-000000000002",
        concept_code: "BONUS",
        description: "Bono",
        quantity: 1,
        rate: 200,
        amount: 200,
        metadata: { direction: "earning" },
      },
      {
        id: "11000000-0000-4000-8000-000000000003",
        payroll_line_id: "10000000-0000-4000-8000-000000000002",
        concept_code: "INFONAVIT",
        description: "INFONAVIT",
        quantity: 1,
        rate: 150,
        amount: 150,
        metadata: { direction: "deduction", reason: "Concepto documentado" },
      },
    ],
    days: [
      {
        employee_hr_id: "20000000-0000-4000-8000-000000000001",
        work_date: "2026-01-05",
        notes: "NOTA DE DÍA",
        source_snapshot: { lat: 1, lng: 2 },
      },
    ],
  };
}

function model() {
  return buildClosedSnapshotModel({
    snapshotId: "70000000-0000-4000-8000-000000000001",
    snapshotChecksum: "snapshot-checksum",
    snapshotSchemaVersion: 1,
    closedAt: "2026-01-12T12:00:00.000Z",
    snapshotData: validSnapshotData(),
  });
}

describe("closed payroll snapshot model", () => {
  it("derives sanitized rows and validates snapshot totals", () => {
    const result = model();

    expect(result.employees.map((employee) => employee.employeeCode)).toEqual([
      "EMP-001",
      "EMP-002",
    ]);
    expect(result.revision).toMatchObject({
      grossTotal: "1200.00",
      deductionsTotal: "150.00",
      netTotal: "1050.00",
      employeeCount: 2,
    });
    expect(result.lines[1]?.concepts.map((concept) => concept.conceptCode)).toEqual([
      "BONUS",
      "INFONAVIT",
    ]);

    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("SECRET-TAX");
    expect(serialized).not.toContain("SECRET-BANK");
    expect(serialized).not.toContain("NOTA INTERNA");
    expect(serialized).not.toContain("NOTA DE DÍA");
    expect(serialized).not.toContain("source_snapshot");
  });

  it("rejects a snapshot whose captured totals do not reconcile", () => {
    const data = validSnapshotData();
    data.revision.net_total = 999;

    expect(() =>
      buildClosedSnapshotModel({
        snapshotId: "70000000-0000-4000-8000-000000000001",
        snapshotChecksum: "snapshot-checksum",
        snapshotSchemaVersion: 1,
        snapshotData: data,
      }),
    ).toThrowError(SnapshotValidationError);
  });

  it("rejects an empty roster", () => {
    const data = validSnapshotData();
    data.employees = [];
    data.lines = [];
    data.line_items = [];
    data.revision.employee_count = 0;
    data.revision.gross_total = 0;
    data.revision.deductions_total = 0;
    data.revision.net_total = 0;

    expect(() =>
      buildClosedSnapshotModel({
        snapshotId: "70000000-0000-4000-8000-000000000001",
        snapshotChecksum: "snapshot-checksum",
        snapshotSchemaVersion: 1,
        snapshotData: data,
      }),
    ).toThrowError(SnapshotValidationError);
  });
});

describe("artifact selection and receipts", () => {
  it("sorts a valid selection by employee code", () => {
    const result = model();
    const selected = selectArtifactEmployees(result, {
      employeeHrIds: [
        "20000000-0000-4000-8000-000000000002",
        "20000000-0000-4000-8000-000000000001",
      ],
    });

    expect(selected.map((employee) => employee.employeeCode)).toEqual([
      "EMP-001",
      "EMP-002",
    ]);
  });

  it("rejects empty, duplicate, and unknown selections", () => {
    const result = model();

    expect(() =>
      selectArtifactEmployees(result, { employeeHrIds: [] }),
    ).toThrowError(SnapshotSelectionError);
    expect(() =>
      selectArtifactEmployees(result, {
        employeeHrIds: [
          "20000000-0000-4000-8000-000000000001",
          "20000000-0000-4000-8000-000000000001",
        ],
      }),
    ).toThrowError(SnapshotSelectionError);
    expect(() =>
      selectArtifactEmployees(result, { employeeHrIds: ["not-in-snapshot"] }),
    ).toThrowError(SnapshotSelectionError);
  });

  it("builds an internal receipt without inventing a payment date", () => {
    const result = model();
    const receipt = createReceiptModel(
      result,
      "20000000-0000-4000-8000-000000000001",
    );

    expect(receipt.title).toBe("Recibo interno de nómina");
    expect(receipt.paymentDate).toBeNull();
    expect(receipt.employee.fullName).toBe("Ángel Ñúñez");
    expect(receipt.grossTotal).toBe("1000.00");
    expect(receipt.deductionsTotal).toBe("0.00");
    expect(receipt.netTotal).toBe("1000.00");
    expect(receipt.internalReceiptId).toContain(result.snapshotId);
  });

  it("uses stable employee-code ordering for a batch", () => {
    const result = model();
    const receipts = createBatchReceiptModels(result, [
      "20000000-0000-4000-8000-000000000002",
      "20000000-0000-4000-8000-000000000001",
    ]);

    expect(receipts.map((receipt) => receipt.employee.employeeCode)).toEqual([
      "EMP-001",
      "EMP-002",
    ]);
  });
});
