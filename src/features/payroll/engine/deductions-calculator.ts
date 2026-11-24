import type { PayrollConceptResult, PayrollCalculationInput } from "./types";
import { add } from "../domain/money";

export interface DeductionsResult {
  concepts: PayrollConceptResult[];
  total: string;
  warnings: string[];
  blockers: string[];
}

export function calculateDeductions(input: PayrollCalculationInput): DeductionsResult {
  const concepts: PayrollConceptResult[] = [];
  const warnings: string[] = [];
  const blockers: string[] = [];

  // Approved deduction adjustments
  for (const adj of input.approvedAdjustments) {
    if (adj.direction === "deduction") {
      concepts.push({
        conceptCode: adj.conceptCode,
        description: adj.description,
        quantity: "1",
        rate: adj.amount,
        amount: adj.amount,
        sourceType: "adjustment",
        sourceId: adj.id,
        documentedReason: adj.documentedReason ?? null,
      });
    }
  }

  // INFONAVIT deduction (if configured)
  // Note: employee HR data would need to be passed in; for now, skip if not available
  // This is a placeholder - actual INFONAVIT calculation needs accountant approval

  // Calculate total
  let total = "0.00";
  for (const concept of concepts) {
    total = add(total, concept.amount);
  }

  if (concepts.length === 0) {
    warnings.push("Sin deducciones configuradas.");
  }

  return {
    concepts,
    total,
    warnings,
    blockers,
  };
}