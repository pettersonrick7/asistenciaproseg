import { createHash } from "node:crypto";

import type { ArtifactMetadata } from "@/features/reports/artifacts/types";

export type PayrollArtifactType = ArtifactMetadata["artifactType"];

export function payrollArtifactScopeKey(
  artifactType: PayrollArtifactType,
  employeeHrIds: readonly string[] = [],
): string {
  if (artifactType === "payroll-xlsx" || artifactType === "payroll-summary-pdf") {
    return "all";
  }

  if (artifactType === "receipt-pdf") {
    if (employeeHrIds.length !== 1) {
      throw new Error("Un recibo individual requiere exactamente un empleado.");
    }
    return `employee:${employeeHrIds[0]}`;
  }

  const canonicalSelection = Array.from(new Set(employeeHrIds)).sort();
  if (canonicalSelection.length === 0) {
    throw new Error("Un lote de recibos requiere al menos un empleado.");
  }
  const selectionChecksum = createHash("sha256")
    .update(JSON.stringify(canonicalSelection))
    .digest("hex");
  return `selection:${selectionChecksum}`;
}
