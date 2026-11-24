import ExcelJS from "exceljs";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";

import { renderReceipt, renderReceiptBatch } from "@/features/reports/artifacts/pdf";
import { createReceiptModel } from "@/features/reports/artifacts/receipt";
import type { ArtifactSnapshot } from "@/features/reports/artifacts/types";
import { renderPayrollSummaryPdf } from "@/features/reports/artifacts/pdf";
import { renderPayrollWorkbook } from "@/features/reports/artifacts/xlsx";

function model(): ArtifactSnapshot {
  const employees = [
    {
      id: "employee-1",
      profileId: null,
      employeeCode: "EMP-001",
      fullName: "Ángel Ñúñez",
      positionId: "position-1",
      positionName: "Analista",
      siteId: "site-1",
      siteName: "Estación Centro",
    },
    {
      id: "employee-2",
      profileId: null,
      employeeCode: "EMP-002",
      fullName: "Ana Gómez",
      positionId: "position-1",
      positionName: "Analista",
      siteId: "site-1",
      siteName: "Estación Centro",
    },
  ];
  return {
    snapshotId: "snapshot-1",
    snapshotChecksum: "snapshot-checksum",
    snapshotSchemaVersion: 1,
    closedAt: "2026-01-12T12:00:00.000Z",
    week: {
      id: "week-1",
      periodStart: "2026-01-05",
      periodEnd: "2026-01-11",
      calculationRevision: 2,
      sourceInputVersion: 4,
    },
    employer: { displayName: "Empresa de Prueba" },
    payment: { date: null },
    parameter: {
      id: "parameter-1",
      version: 3,
      schemaVersion: 1,
      currency: "MXN",
      checksum: "parameter-checksum",
    },
    engineVersion: "engine-v3",
    revision: {
      calculationRevision: 2,
      inputHash: "input-hash",
      grossTotal: "1500.00",
      deductionsTotal: "100.00",
      netTotal: "1400.00",
      employeeCount: 2,
    },
    employees,
    lines: employees.map((employee, index) => ({
      id: `line-${index + 1}`,
      employeeHrId: employee.id,
      calculationRevision: 2,
      currency: "MXN",
      grossTotal: index === 0 ? "1000.00" : "500.00",
      deductionsTotal: index === 0 ? "0.00" : "100.00",
      netTotal: index === 0 ? "1000.00" : "400.00",
      concepts: [
        {
          id: `concept-${index + 1}`,
          payrollLineId: `line-${index + 1}`,
          employeeHrId: employee.id,
          conceptCode: "BASE_SALARY",
          description: "Salario base",
          direction: "earning",
          quantity: "1.00",
          rate: index === 0 ? "1000.00" : "500.00",
          amount: index === 0 ? "1000.00" : "500.00",
          documentedReason: null,
        },
        ...(index === 1
          ? [
              {
                id: "concept-3",
                payrollLineId: "line-2",
                employeeHrId: employee.id,
                conceptCode: "INFONAVIT",
                description: "INFONAVIT",
                direction: "deduction" as const,
                quantity: "1.00",
                rate: "100.00",
                amount: "100.00",
                documentedReason: null,
              },
            ]
          : []),
      ],
    })),
  };
}

describe("payroll renderers", () => {
  it("writes a typed, formula-free and deterministic XLSX register", async () => {
    const snapshot = model();
    const first = await renderPayrollWorkbook(snapshot);
    const second = await renderPayrollWorkbook(snapshot);

    expect(Buffer.from(first).equals(Buffer.from(second))).toBe(true);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(first) as never);
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      "Resumen",
      "Empleados",
      "Conceptos",
    ]);

    const employees = workbook.getWorksheet("Empleados")!;
    expect(employees.getCell("F2").value).toBe(1000);
    expect(employees.getCell("F2").type).toBe(ExcelJS.ValueType.Number);
    expect(employees.autoFilter).toBeTruthy();

    const concepts = workbook.getWorksheet("Conceptos")!;
    concepts.eachRow((row) => {
      row.eachCell((cell) => {
        expect(cell.type).not.toBe(ExcelJS.ValueType.Formula);
      });
    });
  });

  it("renders a deterministic and loadable summary PDF", async () => {
    const first = await renderPayrollSummaryPdf(model());
    const second = await renderPayrollSummaryPdf(model());
    const document = await PDFDocument.load(first);

    expect(Buffer.from(first).equals(Buffer.from(second))).toBe(true);
    expect(document.getPageCount()).toBe(1);
    expect(document.getTitle()).toContain("Registro de nómina");
  });

  it("uses the same receipt layout for individual and batch output", async () => {
    const snapshot = model();
    const receipts = snapshot.employees.map((employee) =>
      createReceiptModel(snapshot, employee.id),
    );
    const individual = await PDFDocument.load(
      await renderReceipt(receipts[0]!),
    );
    const batch = await PDFDocument.load(
      await renderReceiptBatch(receipts),
    );

    expect(individual.getPageCount()).toBe(1);
    expect(batch.getPageCount()).toBe(2);
  });
});
