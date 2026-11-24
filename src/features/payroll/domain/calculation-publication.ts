import type { Json } from "@/types/database";
import type { PayrollCalculationInput } from "@/features/payroll/engine/types";
import { add, compare, subtract } from "@/features/payroll/domain/money";

export type PayrollPublicationLineItem = {
  concept_code: string;
  description: string;
  quantity: string;
  rate: string;
  amount: string;
  source_type: string;
  source_id: string | null;
  metadata: Json;
};

export type PayrollPublicationLine = {
  employee_hr_id: string;
  currency: string;
  weekly_salary_snapshot: string;
  earnings_total: string;
  deductions_total: string;
  gross_total: string;
  net_total: string;
  calculation_input_hash: string;
  calculation_engine_version: string;
  parameter_version_id: string;
  parameter_checksum: string;
  validation_status: "valid" | "blocked";
  source_input_version: number;
  input_snapshot: Json;
  line_items: PayrollPublicationLineItem[];
};

export type PayrollPublicationDiagnostics = {
  blockers: Array<{ code: string; message: string; employeeHrId?: string }>;
  warnings: Array<{ code: string; message: string; employeeHrId?: string }>;
  reconciliation: {
    matchCount: number;
    varianceCount: number;
    totalVariance: string;
    checks: Array<{
      employeeHrId: string;
      label: string;
      calculatedAmount: string;
      expectedAmount: string;
      variance: string;
      status: "match" | "variance";
    }>;
  };
  input_summary: {
    employeeCount: number;
    sourceInputVersion: number;
    employeeCodes: string[];
    dayCount: number;
  };
};

export type PayrollCalculationPublication = PayrollPublicationDiagnostics & {
  payroll_week_id: string;
  calculation_revision: number;
  expected_input_version: number;
  parameter_version_id: string;
  parameter_checksum: string;
  calculation_engine_version: string;
  input_hash: string;
  gross_total: string;
  deductions_total: string;
  net_total: string;
  employee_count: number;
  blocker_count: number;
  lines: PayrollPublicationLine[];
};

export type CalculationResultForPublication = {
  input: PayrollCalculationInput;
  result: {
    currency: string;
    grossTotal: string;
    deductionsTotal: string;
    netTotal: string;
    inputHash: string;
    engineVersion: string;
    earnings: Array<{
      conceptCode: string;
      description: string;
      quantity: string;
      rate: string;
      amount: string;
      sourceType: string;
      sourceId: string | null;
      documentedReason?: string | null;
    }>;
    deductions: Array<{
      conceptCode: string;
      description: string;
      quantity: string;
      rate: string;
      amount: string;
      sourceType: string;
      sourceId: string | null;
      documentedReason?: string | null;
    }>;
    warnings: Array<{ code: string; message: string; severity: string }>;
    blockers: Array<{ code: string; message: string }>;
  };
  validation: {
    blockers: Array<{ code: string; message: string; field?: string }>;
    warnings: Array<{ code: string; message: string }>;
  };
};

function sumAmounts(amounts: string[]): string {
  return amounts.reduce((total, amount) => add(total, amount), "0.00");
}

export function buildCalculationPublication(input: {
  payrollWeekId: string;
  calculationRevision: number;
  expectedInputVersion: number;
  parameterVersionId: string;
  parameterChecksum: string;
  calculationEngineVersion: string;
  inputHash: string;
  results: CalculationResultForPublication[];
}): PayrollCalculationPublication {
  const blockers: PayrollPublicationDiagnostics["blockers"] = [];
  const warnings: PayrollPublicationDiagnostics["warnings"] = [];
  const checks: PayrollPublicationDiagnostics["reconciliation"]["checks"] = [];
  const lines: PayrollPublicationLine[] = [];

  for (const item of input.results) {
    const employeeId = item.input.employee.employeeHrId;
    for (const blocker of [...item.validation.blockers, ...item.result.blockers]) {
      blockers.push({
        code: blocker.code,
        message: blocker.message,
        employeeHrId: employeeId,
      });
    }
    for (const warning of [...item.validation.warnings, ...item.result.warnings]) {
      warnings.push({
        code: warning.code,
        message: warning.message,
        employeeHrId: employeeId,
      });
    }

    const earningsItems: PayrollPublicationLineItem[] = item.result.earnings.map(
      (concept) => ({
        concept_code: concept.conceptCode,
        description: concept.description,
        quantity: concept.quantity,
        rate: concept.rate,
        amount: concept.amount,
        source_type: concept.sourceType,
        source_id: concept.sourceId,
        metadata: {
          direction: "earning",
          ...(concept.documentedReason
            ? { documented_reason: concept.documentedReason }
            : {}),
        },
      }),
    );
    const deductionItems: PayrollPublicationLineItem[] = item.result.deductions.map(
      (concept) => ({
        concept_code: concept.conceptCode,
        description: concept.description,
        quantity: concept.quantity,
        rate: concept.rate,
        amount: concept.amount,
        source_type: concept.sourceType,
        source_id: concept.sourceId,
        metadata: {
          direction: "deduction",
          ...(concept.documentedReason
            ? { documented_reason: concept.documentedReason }
            : {}),
        },
      }),
    );
    const lineItems = [...earningsItems, ...deductionItems];
    const earnings = sumAmounts(earningsItems.map((entry) => entry.amount));
    const deductions = sumAmounts(deductionItems.map((entry) => entry.amount));
    const net = subtract(earnings, deductions);
    const addCheck = (
      label: string,
      calculated: string,
      expected: string,
    ) => {
      const variance = subtract(calculated, expected);
      checks.push({
        employeeHrId: employeeId,
        label,
        calculatedAmount: calculated,
        expectedAmount: expected,
        variance,
        status: compare(variance, "0.00") === 0 ? "match" : "variance",
      });
    };
    addCheck("Percepciones", earnings, item.result.grossTotal);
    addCheck("Deducciones", deductions, item.result.deductionsTotal);
    addCheck("Neto", net, item.result.netTotal);

    lines.push({
      employee_hr_id: employeeId,
      currency: item.result.currency,
      weekly_salary_snapshot: item.input.employee.weeklySalary,
      earnings_total: item.result.grossTotal,
      deductions_total: item.result.deductionsTotal,
      gross_total: item.result.grossTotal,
      net_total: item.result.netTotal,
      calculation_input_hash: item.result.inputHash,
      calculation_engine_version: item.result.engineVersion,
      parameter_version_id: input.parameterVersionId,
      parameter_checksum: input.parameterChecksum,
      validation_status:
        item.result.blockers.length + item.validation.blockers.length > 0
          ? "blocked"
          : "valid",
      source_input_version: input.expectedInputVersion,
      input_snapshot: {
        input: item.input,
        validation: item.validation,
        engine_warnings: item.result.warnings,
        engine_blockers: item.result.blockers,
      } as unknown as Json,
      line_items: lineItems,
    });
  }

  const grossTotal = sumAmounts(lines.map((line) => line.gross_total));
  const deductionsTotal = sumAmounts(lines.map((line) => line.deductions_total));
  const netTotal = sumAmounts(lines.map((line) => line.net_total));
  const varianceCount = checks.filter((check) => check.status === "variance").length;
  const totalVariance = checks.reduce(
    (total, check) =>
      compare(check.variance, "0.00") === 0
        ? total
        : add(total, check.variance),
    "0.00",
  );

  return {
    payroll_week_id: input.payrollWeekId,
    calculation_revision: input.calculationRevision,
    expected_input_version: input.expectedInputVersion,
    parameter_version_id: input.parameterVersionId,
    parameter_checksum: input.parameterChecksum,
    calculation_engine_version: input.calculationEngineVersion,
    input_hash: input.inputHash,
    gross_total: grossTotal,
    deductions_total: deductionsTotal,
    net_total: netTotal,
    employee_count: lines.length,
    blocker_count: blockers.length,
    blockers,
    warnings,
    reconciliation: {
      matchCount: checks.length - varianceCount,
      varianceCount,
      totalVariance,
      checks,
    },
    input_summary: {
      employeeCount: lines.length,
      sourceInputVersion: input.expectedInputVersion,
      employeeCodes: input.results
        .map((item) => item.input.employee.employeeCode)
        .sort((a, b) => a.localeCompare(b)),
      dayCount: input.results.reduce(
        (total, item) => total + item.input.days.length,
        0,
      ),
    },
    lines,
  };
}
