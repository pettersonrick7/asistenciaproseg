import { createHash } from "crypto";

import type {
  PayrollCalculationInput,
  PayrollCalculationResult,
} from "./types";
import { subtract } from "../domain/money";
import { stableStringify } from "../domain/stable-json";
import { calculateWeeklyEarnings } from "./earnings-calculator";
import { calculateDeductions } from "./deductions-calculator";

export const ENGINE_VERSION = "2.0.0";

export function calculateWeeklyPayroll(input: PayrollCalculationInput): PayrollCalculationResult {
  const earningsResult = calculateWeeklyEarnings(input);
  const deductionsResult = calculateDeductions(input);

  // Combine warnings and blockers
  const allWarnings = [
    ...earningsResult.warnings.map((w) => ({ code: "EARNINGS_WARNING", message: w, severity: "warning" as const })),
    ...deductionsResult.warnings.map((w) => ({ code: "DEDUCTIONS_WARNING", message: w, severity: "warning" as const })),
  ];

  const allBlockers = [
    ...earningsResult.blockers.map((b) => ({ code: "EARNINGS_BLOCKER", message: b })),
    ...deductionsResult.blockers.map((b) => ({ code: "DEDUCTIONS_BLOCKER", message: b })),
  ];

  // Check for unresolved days
  const unresolvedStatuses = ["incomplete_attendance", "pending_capture", "manual_review"];
  for (const day of input.days) {
    if (unresolvedStatuses.includes(day.status)) {
      allBlockers.push({
        code: "UNRESOLVED_DAY",
        message: `${day.workDate}: Día no resuelto (${day.status}).`,
      });
    }
  }

  // Calculate totals
  const grossTotal = earningsResult.total;
  const deductionsTotal = deductionsResult.total;
  const netTotal = subtract(grossTotal, deductionsTotal);

  // Calculate input hash for determinism verification
  const hashInput = {
    ...input,
    days: [...input.days].sort((a, b) => a.workDate.localeCompare(b.workDate)),
  };
  const inputHash = createHash("sha256")
    .update(stableStringify(hashInput))
    .digest("hex");

  return {
    employeeHrId: input.employee.employeeHrId,
    currency: input.parameters.currency as string,
    earnings: earningsResult.concepts,
    deductions: deductionsResult.concepts,
    grossTotal,
    deductionsTotal,
    netTotal,
    warnings: allWarnings,
    blockers: allBlockers,
    inputHash,
    engineVersion: ENGINE_VERSION,
    parameterVersion: input.parameterVersion,
    parameterVersionId: input.parameterVersionId ?? input.parameters.versionId ?? null,
    parameterChecksum: input.parameterChecksum ?? input.parameters.checksum ?? null,
  };
}

export function getEngineVersion(): string {
  return ENGINE_VERSION;
}