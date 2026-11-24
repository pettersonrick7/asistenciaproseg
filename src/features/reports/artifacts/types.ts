export const ARTIFACT_RENDERER_VERSION = "payroll-artifact-v2";
export const PAYROLL_REGISTER_TEMPLATE_VERSION = "registro-nomina-v1";
export const PAYROLL_SUMMARY_TEMPLATE_VERSION = "resumen-nomina-v1";
export const RECEIPT_TEMPLATE_VERSION = "recibo-interno-nomina-v1";
export const SUPPORTED_SNAPSHOT_SCHEMA_VERSIONS = [1, 2] as const;

export type ArtifactConceptDirection = "earning" | "deduction";

export type ArtifactEmployee = {
  id: string;
  profileId: string | null;
  employeeCode: string;
  fullName: string;
  positionId: string | null;
  positionName: string | null;
  siteId: string | null;
  siteName: string | null;
};

export type ArtifactConcept = {
  id: string;
  payrollLineId: string;
  employeeHrId: string;
  conceptCode: string;
  description: string;
  direction: ArtifactConceptDirection;
  quantity: string;
  rate: string;
  amount: string;
  documentedReason: string | null;
};

export type ArtifactLine = {
  id: string;
  employeeHrId: string;
  calculationRevision: number;
  currency: string;
  grossTotal: string;
  deductionsTotal: string;
  netTotal: string;
  concepts: ArtifactConcept[];
};

export type ArtifactSnapshot = {
  snapshotId: string;
  snapshotChecksum: string;
  snapshotSchemaVersion: number;
  closedAt: string | null;
  week: {
    id: string;
    periodStart: string;
    periodEnd: string;
    calculationRevision: number;
    sourceInputVersion: number | null;
  };
  employer: {
    displayName: string | null;
  };
  payment: {
    date: string | null;
  };
  parameter: {
    id: string | null;
    version: number | null;
    schemaVersion: number | null;
    currency: string;
    checksum: string | null;
  };
  engineVersion: string;
  revision: {
    calculationRevision: number;
    inputHash: string;
    grossTotal: string;
    deductionsTotal: string;
    netTotal: string;
    employeeCount: number;
  };
  employees: ArtifactEmployee[];
  lines: ArtifactLine[];
};

export type ArtifactSelection = {
  employeeHrIds: string[];
};

export type ArtifactMetadata = {
  artifactType: "payroll-xlsx" | "payroll-summary-pdf" | "receipt-pdf" | "receipt-batch-pdf";
  rendererVersion: string;
  templateVersion: string;
  snapshotId: string;
  snapshotChecksum: string;
};
