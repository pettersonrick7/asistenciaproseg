import {
  RECEIPT_TEMPLATE_VERSION,
  type ArtifactConcept,
  type ArtifactEmployee,
  type ArtifactSnapshot,
} from "@/features/reports/artifacts/types";
import {
  employeeForId,
  lineForEmployee,
  selectArtifactEmployees,
} from "@/features/reports/artifacts/snapshot";

export type ReceiptItem = {
  conceptCode: string;
  description: string;
  amount: string;
};

export type ReceiptModel = {
  title: "Recibo interno de nómina";
  templateVersion: string;
  employerDisplayName: string | null;
  employee: ArtifactEmployee;
  periodStart: string;
  periodEnd: string;
  currency: string;
  calculationRevision: number;
  snapshotId: string;
  snapshotChecksum: string;
  internalReceiptId: string;
  paymentDate: string | null;
  earnings: ReceiptItem[];
  deductions: ReceiptItem[];
  grossTotal: string;
  deductionsTotal: string;
  netTotal: string;
};

function receiptItems(concepts: ArtifactConcept[], direction: "earning" | "deduction") {
  return concepts
    .filter((concept) => concept.direction === direction)
    .map((concept) => ({
      conceptCode: concept.conceptCode,
      description: concept.description,
      amount: concept.amount,
    }));
}

export function createReceiptModel(
  snapshot: ArtifactSnapshot,
  employeeHrId: string,
  templateVersion: string = RECEIPT_TEMPLATE_VERSION,
): ReceiptModel {
  const employee = employeeForId(snapshot, employeeHrId);
  const line = lineForEmployee(snapshot, employeeHrId);
  return {
    title: "Recibo interno de nómina",
    templateVersion,
    employerDisplayName: snapshot.employer.displayName,
    employee,
    periodStart: snapshot.week.periodStart,
    periodEnd: snapshot.week.periodEnd,
    currency: snapshot.parameter.currency,
    calculationRevision: snapshot.week.calculationRevision,
    snapshotId: snapshot.snapshotId,
    snapshotChecksum: snapshot.snapshotChecksum,
    internalReceiptId: `INT-${snapshot.snapshotId}-${employee.id}`,
    paymentDate: snapshot.payment.date,
    earnings: receiptItems(line.concepts, "earning"),
    deductions: receiptItems(line.concepts, "deduction"),
    grossTotal: line.grossTotal,
    deductionsTotal: line.deductionsTotal,
    netTotal: line.netTotal,
  };
}

export function createBatchReceiptModels(
  snapshot: ArtifactSnapshot,
  employeeHrIds?: string[],
  templateVersion: string = RECEIPT_TEMPLATE_VERSION,
): ReceiptModel[] {
  const selection = employeeHrIds
    ? { employeeHrIds: employeeHrIds.slice() }
    : undefined;
  return selectArtifactEmployees(snapshot, selection).map((employee) =>
    createReceiptModel(snapshot, employee.id, templateVersion),
  );
}
