import ExcelJS from "exceljs";
import JSZip from "jszip";

import type { ArtifactSnapshot } from "@/features/reports/artifacts/types";

const FIXED_DOCUMENT_DATE = new Date("2000-01-01T00:00:00.000Z");

function numeric(value: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error("El snapshot contiene un importe que no puede representarse en XLSX.");
  }
  return parsed;
}

function text(value: string | null, fallback = "No capturado"): string {
  return value ?? fallback;
}

function styleHeader(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF1F4E78" },
  };
  row.alignment = { vertical: "middle" };
  row.height = 22;
}

function styleCurrency(cell: ExcelJS.Cell) {
  cell.numFmt = '"$"#,##0.00';
  cell.alignment = { horizontal: "right" };
}

function styleNumber(cell: ExcelJS.Cell) {
  cell.numFmt = "#,##0.0000";
  cell.alignment = { horizontal: "right" };
}

export async function renderPayrollWorkbook(
  snapshot: ArtifactSnapshot,
): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Asistencia";
  workbook.lastModifiedBy = "Asistencia";
  workbook.created = FIXED_DOCUMENT_DATE;
  workbook.modified = FIXED_DOCUMENT_DATE;
  workbook.company = "Asistencia";
  workbook.manager = "";
  workbook.calcProperties.fullCalcOnLoad = false;

  const summary = workbook.addWorksheet("Resumen", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  summary.columns = [
    { key: "label", width: 34 },
    { key: "value", width: 52 },
  ];
  summary.addRow(["REGISTRO DE NÓMINA", ""]);
  summary.getRow(1).font = { bold: true, size: 16 };
  summary.addRow(["Periodo", `${snapshot.week.periodStart} a ${snapshot.week.periodEnd}`]);
  summary.addRow(["Moneda", snapshot.parameter.currency]);
  summary.addRow(["Revisión", snapshot.week.calculationRevision]);
  summary.addRow([
    "Versión de reglas",
    snapshot.parameter.version === null
      ? "No capturada"
      : `v${snapshot.parameter.version}${
          snapshot.parameter.schemaVersion === null
            ? ""
            : ` · esquema ${snapshot.parameter.schemaVersion}`
        }`,
  ]);
  summary.addRow(["Motor de cálculo", snapshot.engineVersion]);
  summary.addRow(["Identificador del snapshot", snapshot.snapshotId]);
  summary.addRow(["Checksum del snapshot", snapshot.snapshotChecksum]);
  summary.addRow(["Empleador", text(snapshot.employer.displayName, "No capturado en el snapshot")]);
  summary.addRow([]);
  summary.addRow(["Concepto", "Valor"]);
  styleHeader(summary.getRow(11));
  summary.addRow(["Empleados incluidos", snapshot.revision.employeeCount]);
  summary.addRow(["Percepciones", numeric(snapshot.revision.grossTotal)]);
  summary.addRow(["Deducciones", numeric(snapshot.revision.deductionsTotal)]);
  summary.addRow(["Neto", numeric(snapshot.revision.netTotal)]);
  for (let row = 13; row <= 15; row += 1) styleCurrency(summary.getCell(`B${row}`));
  summary.autoFilter = {
    from: { row: 11, column: 1 },
    to: { row: 15, column: 2 },
  };

  const employees = workbook.addWorksheet("Empleados", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  employees.columns = [
    { header: "Código", key: "code", width: 18 },
    { header: "Empleado", key: "name", width: 34 },
    { header: "Puesto", key: "position", width: 28 },
    { header: "Estación", key: "site", width: 28 },
    { header: "Moneda", key: "currency", width: 10 },
    { header: "Percepciones", key: "gross", width: 16 },
    { header: "Deducciones", key: "deductions", width: 16 },
    { header: "Neto", key: "net", width: 16 },
  ];
  styleHeader(employees.getRow(1));
  for (const employee of snapshot.employees) {
    const line = snapshot.lines.find(
      (candidate) => candidate.employeeHrId === employee.id,
    );
    if (!line) continue;
    const row = employees.addRow({
      code: employee.employeeCode,
      name: employee.fullName,
      position: text(employee.positionName, "No capturado en el snapshot"),
      site: text(employee.siteName, "No capturado en el snapshot"),
      currency: line.currency,
      gross: numeric(line.grossTotal),
      deductions: numeric(line.deductionsTotal),
      net: numeric(line.netTotal),
    });
    styleCurrency(row.getCell("gross"));
    styleCurrency(row.getCell("deductions"));
    styleCurrency(row.getCell("net"));
  }
  employees.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, employees.rowCount), column: employees.columnCount },
  };

  const concepts = workbook.addWorksheet("Conceptos", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  concepts.columns = [
    { header: "Código de empleado", key: "employeeCode", width: 18 },
    { header: "Empleado", key: "employeeName", width: 34 },
    { header: "Código de concepto", key: "conceptCode", width: 24 },
    { header: "Descripción", key: "description", width: 38 },
    { header: "Tipo", key: "direction", width: 16 },
    { header: "Cantidad", key: "quantity", width: 14 },
    { header: "Tasa", key: "rate", width: 14 },
    { header: "Importe", key: "amount", width: 16 },
  ];
  styleHeader(concepts.getRow(1));
  for (const employee of snapshot.employees) {
    const line = snapshot.lines.find(
      (candidate) => candidate.employeeHrId === employee.id,
    );
    if (!line) continue;
    for (const concept of line.concepts) {
      const row = concepts.addRow({
        employeeCode: employee.employeeCode,
        employeeName: employee.fullName,
        conceptCode: concept.conceptCode,
        description: concept.description,
        direction: concept.direction === "earning" ? "Percepción" : "Deducción",
        quantity: numeric(concept.quantity),
        rate: numeric(concept.rate),
        amount: numeric(concept.amount),
      });
      styleNumber(row.getCell("quantity"));
      styleNumber(row.getCell("rate"));
      styleCurrency(row.getCell("amount"));
    }
  }
  concepts.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, concepts.rowCount), column: concepts.columnCount },
  };

  const output = await workbook.xlsx.writeBuffer();
  const sourceZip = await JSZip.loadAsync(output);
  const normalizedZip = new JSZip();
  for (const name of Object.keys(sourceZip.files).sort()) {
    const entry = sourceZip.files[name];
    if (entry.dir) continue;
    const content = await entry.async("nodebuffer");
    normalizedZip.file(name, content, {
      binary: true,
      createFolders: false,
      date: FIXED_DOCUMENT_DATE,
    });
  }
  return normalizedZip.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
    compressionOptions: { level: 9 },
    platform: "UNIX",
    streamFiles: false,
  });
}
