import Decimal from "decimal.js";

import type {
  ArtifactConceptDirection,
  ArtifactSnapshot,
} from "@/features/reports/artifacts/types";

export class VariationCompatibilityError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "VariationCompatibilityError";
    this.code = code;
  }
}

export type VariationRow = {
  employeeHrId: string | null;
  employeeCode: string;
  employeeName: string;
  conceptCode: string;
  baselineDirection: ArtifactConceptDirection | null;
  comparisonDirection: ArtifactConceptDirection | null;
  baselineAmount: string | null;
  comparisonAmount: string | null;
  delta: string | null;
  change: "added" | "removed" | "changed" | "unchanged";
  documentedReason: string | null;
  compatibilityWarning: string | null;
};

export type VariationComparison = {
  subtractionDirection: "Comparación - línea base";
  rows: VariationRow[];
};

type ConceptAggregate = {
  amount: Decimal;
  direction: ArtifactConceptDirection;
  reason: string | null;
};

function compareStableText(left: string, right: string): number {
  const a = left.normalize("NFKC");
  const b = right.normalize("NFKC");
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function aggregateConcepts(
  snapshot: ArtifactSnapshot,
  employeeCode: string,
): Map<string, ConceptAggregate> {
  const employee = snapshot.employees.find(
    (candidate) => candidate.employeeCode === employeeCode,
  );
  if (!employee) return new Map();
  const line = snapshot.lines.find(
    (candidate) => candidate.employeeHrId === employee.id,
  );
  if (!line) return new Map();

  const result = new Map<string, ConceptAggregate>();
  for (const concept of line.concepts) {
    const current = result.get(concept.conceptCode) ?? {
      amount: new Decimal(0),
      direction: concept.direction,
      reason: null,
    };
    current.amount = current.amount.plus(concept.amount);
    current.reason = current.reason ?? concept.documentedReason;
    result.set(concept.conceptCode, current);
  }
  return result;
}

export function comparePayrollVariations(
  baseline: ArtifactSnapshot,
  comparison: ArtifactSnapshot,
): VariationComparison {
  if (baseline.snapshotId === comparison.snapshotId) {
    throw new VariationCompatibilityError(
      "variation_same_snapshot",
      "La comparación requiere dos snapshots distintos.",
    );
  }
  if (baseline.parameter.currency !== comparison.parameter.currency) {
    throw new VariationCompatibilityError(
      "variation_currency_mismatch",
      "Las comparaciones requieren la misma moneda.",
    );
  }
  if (baseline.snapshotSchemaVersion !== comparison.snapshotSchemaVersion) {
    throw new VariationCompatibilityError(
      "variation_schema_mismatch",
      "Las comparaciones requieren la misma versión de esquema.",
    );
  }

  const baselineByCode = new Map(
    baseline.employees.map((employee) => [employee.employeeCode, employee]),
  );
  const comparisonByCode = new Map(
    comparison.employees.map((employee) => [employee.employeeCode, employee]),
  );
  const employeeCodes = [...new Set([
    ...baselineByCode.keys(),
    ...comparisonByCode.keys(),
  ])].sort(compareStableText);

  const rows: VariationRow[] = [];
  for (const employeeCode of employeeCodes) {
    const baselineEmployee = baselineByCode.get(employeeCode) ?? null;
    const comparisonEmployee = comparisonByCode.get(employeeCode) ?? null;
    const baselineConcepts = aggregateConcepts(baseline, employeeCode);
    const comparisonConcepts = aggregateConcepts(comparison, employeeCode);
    const conceptCodes = [...new Set([
      ...baselineConcepts.keys(),
      ...comparisonConcepts.keys(),
    ])].sort(compareStableText);

    for (const conceptCode of conceptCodes) {
      const baselineConcept = baselineConcepts.get(conceptCode) ?? null;
      const comparisonConcept = comparisonConcepts.get(conceptCode) ?? null;
      const baselineAmount = baselineConcept
        ? baselineConcept.amount.toFixed(2)
        : null;
      const comparisonAmount = comparisonConcept
        ? comparisonConcept.amount.toFixed(2)
        : null;
      const delta =
        baselineAmount !== null && comparisonAmount !== null
          ? new Decimal(comparisonAmount).minus(baselineAmount).toFixed(2)
          : null;
      let change: VariationRow["change"];
      if (baselineAmount === null && comparisonAmount !== null) {
        change = "added";
      } else if (baselineAmount !== null && comparisonAmount === null) {
        change = "removed";
      } else if (delta !== null && new Decimal(delta).isZero()) {
        change = "unchanged";
      } else {
        change = "changed";
      }
      const directionMismatch =
        baselineConcept &&
        comparisonConcept &&
        baselineConcept.direction !== comparisonConcept.direction;

      rows.push({
        employeeHrId:
          comparisonEmployee?.id ?? baselineEmployee?.id ?? null,
        employeeCode,
        employeeName:
          comparisonEmployee?.fullName ??
          baselineEmployee?.fullName ??
          employeeCode,
        conceptCode,
        baselineDirection: baselineConcept?.direction ?? null,
        comparisonDirection: comparisonConcept?.direction ?? null,
        baselineAmount,
        comparisonAmount,
        delta,
        change,
        documentedReason:
          comparisonConcept?.reason ?? baselineConcept?.reason ?? null,
        compatibilityWarning: directionMismatch
          ? "La dirección del concepto cambió entre snapshots."
          : null,
      });
    }
  }

  return {
    subtractionDirection: "Comparación - línea base",
    rows,
  };
}
