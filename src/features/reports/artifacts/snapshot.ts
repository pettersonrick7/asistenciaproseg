import Decimal from "decimal.js";

import {
  SUPPORTED_SNAPSHOT_SCHEMA_VERSIONS,
  type ArtifactConcept,
  type ArtifactConceptDirection,
  type ArtifactEmployee,
  type ArtifactLine,
  type ArtifactSelection,
  type ArtifactSnapshot,
} from "@/features/reports/artifacts/types";

export class SnapshotValidationError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "SnapshotValidationError";
    this.code = code;
  }
}

export class SnapshotSelectionError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "SnapshotSelectionError";
    this.code = code;
  }
}

type RecordValue = Record<string, unknown>;

export type ClosedSnapshotInput = {
  snapshotId: string;
  snapshotChecksum: string;
  snapshotSchemaVersion: number;
  closedAt?: string | null;
  snapshotData: unknown;
};

function record(value: unknown): RecordValue {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as RecordValue)
    : {};
}

function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function requiredString(
  value: unknown,
  field: string,
  code = "snapshot_field_invalid",
): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new SnapshotValidationError(code, `El snapshot no contiene ${field}.`);
  }
  return value.trim();
}

function optionalString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized === "" ? null : normalized;
}

function requiredInteger(value: unknown, field: string): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(parsed)) {
    throw new SnapshotValidationError(
      "snapshot_field_invalid",
      `El snapshot no contiene un ${field} válido.`,
    );
  }
  return parsed;
}

function optionalInteger(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isInteger(parsed) ? parsed : null;
}

function money(value: unknown, field: string): string {
  try {
    const decimal = new Decimal(
      typeof value === "number" || typeof value === "string" ? value : Number.NaN,
    );
    if (!decimal.isFinite()) throw new Error("not finite");
    return decimal.toFixed(2);
  } catch {
    throw new SnapshotValidationError(
      "snapshot_amount_invalid",
      `El snapshot contiene un importe inválido en ${field}.`,
    );
  }
}

function sumMoney(values: string[]): string {
  return values
    .reduce((total, value) => total.plus(value), new Decimal(0))
    .toFixed(2);
}

function compareStableText(left: string, right: string): number {
  const a = left.normalize("NFKC");
  const b = right.normalize("NFKC");
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function compareArtifactEmployees(
  left: ArtifactEmployee,
  right: ArtifactEmployee,
): number {
  return (
    compareStableText(left.employeeCode, right.employeeCode) ||
    compareStableText(left.id, right.id)
  );
}

function directionOf(
  item: RecordValue,
  conceptCode: string,
): ArtifactConceptDirection {
  const metadata = record(item.metadata);
  if (metadata.direction === "earning" || metadata.direction === "deduction") {
    return metadata.direction;
  }
  if (conceptCode.toUpperCase().includes("DEDUCT")) return "deduction";
  return "earning";
}

function capturedSite(
  employee: RecordValue,
  line: RecordValue,
  siteAssignments: Map<string, { id: string | null; name: string | null }>,
): { id: string | null; name: string | null } {
  const direct = {
    id:
      optionalString(employee.site_id) ??
      optionalString(employee.siteId) ??
      optionalString(record(employee.site).id),
    name:
      optionalString(employee.site_name) ??
      optionalString(employee.siteName) ??
      optionalString(record(employee.site).name),
  };
  if (direct.id || direct.name) return direct;

  const input = record(line.input_snapshot);
  const inputEmployee = record(record(input.input).employee);
  const fromInput = {
    id:
      optionalString(inputEmployee.site_id) ?? optionalString(inputEmployee.siteId),
    name:
      optionalString(inputEmployee.site_name) ?? optionalString(inputEmployee.siteName),
  };
  if (fromInput.id || fromInput.name) return fromInput;

  return siteAssignments.get(requiredString(employee.id, "identificador de empleado")) ?? {
    id: null,
    name: null,
  };
}

function parseEmployees(
  rows: unknown[],
  lines: RecordValue[],
  siteAssignments: Map<string, { id: string | null; name: string | null }>,
): Map<string, ArtifactEmployee> {
  const lineByEmployee = new Map<string, RecordValue>();
  for (const line of lines) {
    lineByEmployee.set(requiredString(line.employee_hr_id, "empleado de la línea"), line);
  }

  const employees = new Map<string, ArtifactEmployee>();
  for (const raw of rows) {
    const row = record(raw);
    const id = requiredString(row.id, "identificador de empleado");
    const line = lineByEmployee.get(id) ?? {};
    const site = capturedSite(row, line, siteAssignments);
    const position = record(row.position);
    const employee: ArtifactEmployee = {
      id,
      profileId:
        optionalString(row.profile_id) ?? optionalString(row.profileId),
      employeeCode: requiredString(
        row.employee_code ?? row.employeeCode,
        "código de empleado",
      ),
      fullName: requiredString(
        row.full_name ?? row.fullName,
        "nombre de empleado",
      ),
      positionId:
        optionalString(row.position_id) ?? optionalString(row.positionId),
      positionName:
        optionalString(row.job_title) ??
        optionalString(row.jobTitle) ??
        optionalString(row.position_name) ??
        optionalString(row.positionName) ??
        optionalString(position.name),
      siteId: site.id,
      siteName: site.name,
    };
    employees.set(id, employee);
  }
  return employees;
}

function parseSiteAssignments(
  rows: unknown[],
): Map<string, { id: string | null; name: string | null }> {
  const result = new Map<string, { id: string | null; name: string | null }>();
  for (const raw of rows) {
    const row = record(raw);
    const employeeHrId =
      optionalString(row.employee_hr_id) ?? optionalString(row.employeeHrId);
    if (!employeeHrId) continue;
    result.set(employeeHrId, {
      id: optionalString(row.site_id) ?? optionalString(row.siteId),
      name: optionalString(row.site_name) ?? optionalString(row.siteName),
    });
  }
  return result;
}

function parseEmployer(data: RecordValue): string | null {
  const employer = record(data.employer);
  const week = record(data.week);
  const parameter = record(data.parameter);
  const configuration = record(parameter.configuration);
  return (
    optionalString(employer.display_name) ??
    optionalString(employer.displayName) ??
    optionalString(employer.name) ??
    optionalString(week.employer_name) ??
    optionalString(week.employerName) ??
    optionalString(configuration.employer_name) ??
    optionalString(configuration.employerName)
  );
}

function parsePaymentDate(data: RecordValue): string | null {
  const payment = record(data.payment);
  const week = record(data.week);
  const paymentVerified = payment.verified === true;
  const weekVerified = week.payment_date_verified === true;
  const paymentDate =
    optionalString(payment.date) ?? optionalString(payment.payment_date);
  const weekDate =
    optionalString(week.payment_date) ?? optionalString(week.paymentDate);
  if (paymentVerified && paymentDate) return paymentDate;
  if (weekVerified && weekDate) return weekDate;
  return null;
}

/**
 * Parses only the allow-listed fields needed by payroll documents. Raw days,
 * coordinates, notes and arbitrary employee metadata never leave this
 * boundary.
 */
export function buildClosedSnapshotModel(
  input: ClosedSnapshotInput,
): ArtifactSnapshot {
  const data = record(input.snapshotData);
  const schemaVersion = requiredInteger(
    data.schema_version ?? input.snapshotSchemaVersion,
    "esquema del snapshot",
  );
  if (!SUPPORTED_SNAPSHOT_SCHEMA_VERSIONS.includes(schemaVersion as 1 | 2)) {
    throw new SnapshotValidationError(
      "snapshot_schema_unsupported",
      `La versión de snapshot ${schemaVersion} no es compatible con este renderer.`,
    );
  }
  if (
    input.snapshotSchemaVersion > 0 &&
    input.snapshotSchemaVersion !== schemaVersion
  ) {
    throw new SnapshotValidationError(
      "snapshot_schema_mismatch",
      "La versión del snapshot no coincide con sus metadatos.",
    );
  }

  const week = record(data.week);
  const parameter = record(data.parameter);
  const revision = record(data.revision);
  const weekId = requiredString(week.id, "identificador del periodo");
  const periodStart = requiredString(
    week.period_start ?? week.periodStart,
    "fecha inicial del periodo",
  );
  const periodEnd = requiredString(
    week.period_end ?? week.periodEnd,
    "fecha final del periodo",
  );
  const calculationRevision = requiredInteger(
    revision.calculation_revision ??
      revision.calculationRevision ??
      week.calculation_revision ??
      week.calculationRevision,
    "número de revisión",
  );

  const currency = requiredString(
    parameter.currency ?? record(data.currency).code,
    "moneda",
  ).toUpperCase();

  const rawLines = array(data.lines).map(record);
  const employees = parseEmployees(
    array(data.employees),
    rawLines,
    parseSiteAssignments(array(data.site_assignments ?? data.siteAssignments)),
  );

  const conceptsByLine = new Map<string, ArtifactConcept[]>();
  for (const raw of array(data.line_items ?? data.lineItems)) {
    const item = record(raw);
    const payrollLineId = requiredString(
      item.payroll_line_id ?? item.payrollLineId,
      "identificador de línea",
    );
    const line = rawLines.find(
      (candidate) =>
        requiredString(candidate.id, "identificador de línea") === payrollLineId,
    );
    if (!line) {
      throw new SnapshotValidationError(
        "snapshot_line_item_orphan",
        "El snapshot contiene un concepto sin su línea de nómina.",
      );
    }
    const employeeHrId = requiredString(
      line.employee_hr_id ?? line.employeeHrId,
      "empleado de la línea",
    );
    const conceptCode = requiredString(
      item.concept_code ?? item.conceptCode,
      "código de concepto",
    );
    const concept: ArtifactConcept = {
      id: requiredString(item.id, "identificador de concepto"),
      payrollLineId,
      employeeHrId,
      conceptCode,
      description:
        optionalString(item.description) ?? conceptCode,
      direction: directionOf(item, conceptCode),
      quantity: money(item.quantity ?? 0, "cantidad del concepto"),
      rate: money(item.rate ?? 0, "tasa del concepto"),
      amount: money(item.amount ?? 0, "importe del concepto"),
      documentedReason:
        optionalString(item.documented_reason) ??
        optionalString(item.documentedReason) ??
        optionalString(item.reason) ??
        optionalString(record(item.metadata).documented_reason) ??
        optionalString(record(item.metadata).reason),
    };
    const list = conceptsByLine.get(payrollLineId) ?? [];
    list.push(concept);
    conceptsByLine.set(payrollLineId, list);
  }

  const lines: ArtifactLine[] = [];
  for (const raw of rawLines) {
    const lineId = requiredString(raw.id, "identificador de línea");
    const employeeHrId = requiredString(
      raw.employee_hr_id ?? raw.employeeHrId,
      "empleado de la línea",
    );
    if (!employees.has(employeeHrId)) {
      throw new SnapshotValidationError(
        "snapshot_line_employee_missing",
        "El snapshot contiene una línea sin la identidad capturada del empleado.",
      );
    }
    const lineCurrency = requiredString(
      raw.currency ?? currency,
      "moneda de la línea",
    ).toUpperCase();
    if (lineCurrency !== currency) {
      throw new SnapshotValidationError(
        "snapshot_currency_mismatch",
        "El snapshot contiene líneas con monedas distintas.",
      );
    }
    const lineRevision = requiredInteger(
      raw.calculation_revision ?? raw.calculationRevision,
      "revisión de la línea",
    );
    if (lineRevision !== calculationRevision) {
      throw new SnapshotValidationError(
        "snapshot_revision_mismatch",
        "El snapshot contiene líneas de una revisión diferente.",
      );
    }

    const concepts = (conceptsByLine.get(lineId) ?? []).sort((left, right) =>
      compareStableText(left.conceptCode, right.conceptCode) ||
      compareStableText(left.id, right.id),
    );
    const earnings = sumMoney(
      concepts
        .filter((concept) => concept.direction === "earning")
        .map((concept) => concept.amount),
    );
    const deductions = sumMoney(
      concepts
        .filter((concept) => concept.direction === "deduction")
        .map((concept) => concept.amount),
    );
    const grossTotal = money(
      raw.gross_total ?? raw.grossTotal,
      "percepciones de la línea",
    );
    const deductionsTotal = money(
      raw.deductions_total ?? raw.deductionsTotal,
      "deducciones de la línea",
    );
    const netTotal = money(
      raw.net_total ?? raw.netTotal,
      "neto de la línea",
    );
    const earningsTotal = money(
      raw.earnings_total ?? raw.earningsTotal ?? grossTotal,
      "percepciones guardadas de la línea",
    );

    if (
      new Decimal(earnings).minus(grossTotal).abs().greaterThan("0.001") ||
      new Decimal(earningsTotal).minus(grossTotal).abs().greaterThan("0.001")
    ) {
      throw new SnapshotValidationError(
        "snapshot_line_gross_mismatch",
        "Las percepciones por concepto no coinciden con la línea capturada.",
      );
    }
    if (
      new Decimal(deductions).minus(deductionsTotal).abs().greaterThan("0.001")
    ) {
      throw new SnapshotValidationError(
        "snapshot_line_deductions_mismatch",
        "Las deducciones por concepto no coinciden con la línea capturada.",
      );
    }
    if (
      new Decimal(grossTotal)
        .minus(deductionsTotal)
        .minus(netTotal)
        .abs()
        .greaterThan("0.001")
    ) {
      throw new SnapshotValidationError(
        "snapshot_line_net_mismatch",
        "El neto de la línea no coincide con percepciones menos deducciones.",
      );
    }

    lines.push({
      id: lineId,
      employeeHrId,
      calculationRevision: lineRevision,
      currency: lineCurrency,
      grossTotal,
      deductionsTotal,
      netTotal,
      concepts,
    });
  }

  lines.sort((left, right) => {
    const leftEmployee = employees.get(left.employeeHrId);
    const rightEmployee = employees.get(right.employeeHrId);
    if (!leftEmployee || !rightEmployee) return 0;
    return compareArtifactEmployees(leftEmployee, rightEmployee);
  });

  if (lines.length === 0) {
    throw new SnapshotValidationError(
      "snapshot_empty_roster",
      "El snapshot no contiene una nómina válida para exportar.",
    );
  }

  const revisionGross = money(
    revision.gross_total ?? revision.grossTotal,
    "percepciones de la revisión",
  );
  const revisionDeductions = money(
    revision.deductions_total ?? revision.deductionsTotal,
    "deducciones de la revisión",
  );
  const revisionNet = money(
    revision.net_total ?? revision.netTotal,
    "neto de la revisión",
  );
  const employeeCount = requiredInteger(
    revision.employee_count ?? revision.employeeCount,
    "número de empleados de la revisión",
  );
  const calculatedGross = sumMoney(lines.map((line) => line.grossTotal));
  const calculatedDeductions = sumMoney(lines.map((line) => line.deductionsTotal));
  const calculatedNet = sumMoney(lines.map((line) => line.netTotal));
  if (
    new Decimal(calculatedGross).minus(revisionGross).abs().greaterThan("0.001") ||
    new Decimal(calculatedDeductions)
      .minus(revisionDeductions)
      .abs()
      .greaterThan("0.001") ||
    new Decimal(calculatedNet).minus(revisionNet).abs().greaterThan("0.001")
  ) {
    throw new SnapshotValidationError(
      "snapshot_revision_totals_mismatch",
      "Los totales de la revisión no coinciden con sus líneas capturadas.",
    );
  }
  if (employeeCount !== lines.length) {
    throw new SnapshotValidationError(
      "snapshot_employee_count_mismatch",
      "El número de empleados del snapshot no coincide con sus líneas.",
    );
  }

  const employeeList = [...employees.values()].sort(compareArtifactEmployees);
  const includedEmployeeIds = new Set(lines.map((line) => line.employeeHrId));
  if (employeeList.length !== lines.length) {
    throw new SnapshotValidationError(
      "snapshot_employee_count_mismatch",
      "El snapshot no tiene una correspondencia uno a uno entre empleados y líneas.",
    );
  }
  if (employeeList.some((employee) => !includedEmployeeIds.has(employee.id))) {
    throw new SnapshotValidationError(
      "snapshot_employee_count_mismatch",
      "El snapshot contiene empleados que no pertenecen a la nómina cerrada.",
    );
  }

  return {
    snapshotId: input.snapshotId,
    snapshotChecksum: input.snapshotChecksum,
    snapshotSchemaVersion: schemaVersion,
    closedAt: input.closedAt ?? null,
    week: {
      id: weekId,
      periodStart,
      periodEnd,
      calculationRevision,
      sourceInputVersion: optionalInteger(
        week.source_input_version ?? week.sourceInputVersion,
      ),
    },
    employer: {
      displayName: parseEmployer(data),
    },
    payment: {
      date: parsePaymentDate(data),
    },
    parameter: {
      id: optionalString(parameter.id),
      version: optionalInteger(parameter.version),
      schemaVersion: optionalInteger(parameter.schema_version ?? parameter.schemaVersion),
      currency,
      checksum: optionalString(parameter.checksum),
    },
    engineVersion: requiredString(
      data.engine_version ?? data.engineVersion,
      "versión del motor",
    ),
    revision: {
      calculationRevision,
      inputHash: requiredString(
        revision.input_hash ?? revision.inputHash,
        "hash de entrada",
      ),
      grossTotal: revisionGross,
      deductionsTotal: revisionDeductions,
      netTotal: revisionNet,
      employeeCount,
    },
    employees: employeeList,
    lines,
  };
}

export function selectArtifactEmployees(
  snapshot: ArtifactSnapshot,
  selection?: ArtifactSelection,
): ArtifactEmployee[] {
  const available = new Map(
    snapshot.employees.map((employee) => [employee.id, employee]),
  );

  if (!selection) {
    return snapshot.employees.slice().sort(compareArtifactEmployees);
  }

  if (selection.employeeHrIds.length === 0) {
    throw new SnapshotSelectionError(
      "artifact_empty_selection",
      "La selección de empleados no puede estar vacía.",
    );
  }
  if (new Set(selection.employeeHrIds).size !== selection.employeeHrIds.length) {
    throw new SnapshotSelectionError(
      "artifact_duplicate_selection",
      "La selección de empleados contiene identificadores duplicados.",
    );
  }

  const selected: ArtifactEmployee[] = [];
  for (const employeeHrId of selection.employeeHrIds) {
    const employee = available.get(employeeHrId);
    if (!employee) {
      throw new SnapshotSelectionError(
        "artifact_employee_not_in_snapshot",
        "La selección incluye un empleado que no pertenece al snapshot.",
      );
    }
    selected.push(employee);
  }
  return selected.sort(compareArtifactEmployees);
}

export function lineForEmployee(
  snapshot: ArtifactSnapshot,
  employeeHrId: string,
): ArtifactLine {
  const line = snapshot.lines.find(
    (candidate) => candidate.employeeHrId === employeeHrId,
  );
  if (!line) {
    throw new SnapshotSelectionError(
      "artifact_employee_not_in_snapshot",
      "El empleado no pertenece al snapshot seleccionado.",
    );
  }
  return line;
}

export function employeeForId(
  snapshot: ArtifactSnapshot,
  employeeHrId: string,
): ArtifactEmployee {
  const employee = snapshot.employees.find(
    (candidate) => candidate.id === employeeHrId,
  );
  if (!employee) {
    throw new SnapshotSelectionError(
      "artifact_employee_not_in_snapshot",
      "El empleado no pertenece al snapshot seleccionado.",
    );
  }
  return employee;
}
