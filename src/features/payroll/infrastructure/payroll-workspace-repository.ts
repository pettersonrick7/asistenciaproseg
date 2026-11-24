import "server-only";

import { createClient } from "@/lib/supabase/server";
import type {
  PayrollLine,
  PayrollLineItem,
  PayrollSnapshot,
  PayrollWeekRevision,
} from "@/types/database";

export type PayrollRevisionDiagnostic = {
  code: string;
  message: string;
  employeeHrId?: string;
};

export type PayrollRevisionReconciliation = {
  matchCount: number;
  varianceCount: number;
  totalVariance: string;
  checks?: Array<{
    employeeHrId: string;
    label: string;
    calculatedAmount: string;
    expectedAmount: string;
    variance: string;
    status: "match" | "variance";
  }>;
};

export type PayrollRevisionInputSummary = {
  employeeCount: number;
  sourceInputVersion: number;
  employeeCodes: string[];
  dayCount: number;
};

export type PayrollRevisionDiagnostics = Omit<
  PayrollWeekRevision,
  "blockers" | "warnings" | "reconciliation" | "input_summary"
> & {
  blockers: PayrollRevisionDiagnostic[];
  warnings: PayrollRevisionDiagnostic[];
  reconciliation: PayrollRevisionReconciliation | null;
  input_summary: PayrollRevisionInputSummary | null;
};

export type PayrollWorkspace = {
  revisions: PayrollRevisionDiagnostics[];
  lines: PayrollLine[];
  lineItems: PayrollLineItem[];
  snapshots: PayrollSnapshot[];
};

function diagnostics(value: unknown): Pick<
  PayrollRevisionDiagnostics,
  "blockers" | "warnings" | "reconciliation" | "input_summary"
> {
  const row = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const blockers = Array.isArray(row.blockers)
    ? (row.blockers as PayrollRevisionDiagnostics["blockers"])
    : [];
  const warnings = Array.isArray(row.warnings)
    ? (row.warnings as PayrollRevisionDiagnostics["warnings"])
    : [];
  const reconciliation =
    row.reconciliation && typeof row.reconciliation === "object"
      ? (row.reconciliation as PayrollRevisionDiagnostics["reconciliation"])
      : null;
  const summary =
    row.input_summary && typeof row.input_summary === "object"
      ? (row.input_summary as PayrollRevisionDiagnostics["input_summary"])
      : null;
  return { blockers, warnings, reconciliation, input_summary: summary };
}

export async function getPayrollWorkspace(
  payrollWeekId: string,
): Promise<PayrollWorkspace> {
  const supabase = await createClient();
  const [revisionsResult, linesResult, snapshotsResult] = await Promise.all([
    supabase
      .from("payroll_week_revisions")
      .select("*")
      .eq("payroll_week_id", payrollWeekId)
      .order("calculation_revision", { ascending: false }),
    supabase
      .from("payroll_lines")
      .select("*")
      .eq("payroll_week_id", payrollWeekId)
      .order("calculation_revision", { ascending: false })
      .order("employee_hr_id"),
    supabase
      .from("payroll_snapshots")
      .select("*")
      .eq("payroll_week_id", payrollWeekId)
      .order("calculation_revision", { ascending: false }),
  ]);

  if (revisionsResult.error) {
    console.error("No se pudieron cargar las revisiones de nómina", {
      payrollWeekId,
      code: revisionsResult.error.code,
    });
  }
  if (linesResult.error) {
    console.error("No se pudieron cargar las líneas de nómina", {
      payrollWeekId,
      code: linesResult.error.code,
    });
  }
  if (snapshotsResult.error) {
    console.error("No se pudieron cargar los snapshots de nómina", {
      payrollWeekId,
      code: snapshotsResult.error.code,
    });
  }

  const lines = (linesResult.data ?? []) as PayrollLine[];
  const lineIds = lines.map((line) => line.id);
  const lineItemsResult = lineIds.length
    ? await supabase
        .from("payroll_line_items")
        .select("*")
        .in("payroll_line_id", lineIds)
        .order("payroll_line_id")
        .order("concept_code")
    : { data: [], error: null };

  if (lineItemsResult.error) {
    console.error("No se pudieron cargar los conceptos de nómina", {
      payrollWeekId,
      code: lineItemsResult.error.code,
    });
  }

  const revisions = ((revisionsResult.data ?? []) as PayrollWeekRevision[]).map(
    (revision) => ({ ...revision, ...diagnostics(revision) }),
  );

  return {
    revisions,
    lines,
    lineItems: (lineItemsResult.data ?? []) as PayrollLineItem[],
    snapshots: (snapshotsResult.data ?? []) as PayrollSnapshot[],
  };
}
