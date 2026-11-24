import "server-only";

import { createClient } from "@/lib/supabase/server";
import { buildClosedSnapshotModel } from "@/features/reports/artifacts/snapshot";
import type { ArtifactSnapshot } from "@/features/reports/artifacts/types";
import type { Database } from "@/types/database";

export type ClosedSnapshotOption = {
  id: string;
  payrollWeekId: string;
  periodStart: string;
  periodEnd: string;
  calculationRevision: number;
  snapshotChecksum: string;
  closedAt: string | null;
};

export type PayrollReportRow = {
  employeeHrId: string;
  employeeCode: string;
  employeeName: string;
  positionId: string | null;
  positionName: string | null;
  siteId: string | null;
  siteName: string | null;
  currency: string;
  grossTotal: string;
  deductionsTotal: string;
  netTotal: string;
  conceptCount: number;
};

export async function listClosedSnapshotOptions(): Promise<ClosedSnapshotOption[]> {
  const supabase = await createClient();
  const [snapshotsResult, weeksResult] = await Promise.all([
    supabase
      .from("payroll_snapshots")
      .select(
        "id, payroll_week_id, calculation_revision, snapshot_checksum, closed_at",
      )
      .order("closed_at", { ascending: false })
      .limit(500),
    supabase
      .from("payroll_weeks")
      .select("id, period_start, period_end, status")
      .order("period_start", { ascending: false })
      .limit(500),
  ]);
  if (snapshotsResult.error || weeksResult.error) {
    throw new Error("No se pudieron cargar los snapshots cerrados.");
  }
  const weeks = new Map(
    ((weeksResult.data ?? []) as Database["public"]["Tables"]["payroll_weeks"]["Row"][]).map(
      (week) => [week.id, week],
    ),
  );
  return ((snapshotsResult.data ?? []) as Database["public"]["Tables"]["payroll_snapshots"]["Row"][])
    .filter((snapshot) => weeks.has(snapshot.payroll_week_id))
    .map((snapshot) => {
      const week = weeks.get(snapshot.payroll_week_id)!;
      return {
        id: snapshot.id,
        payrollWeekId: snapshot.payroll_week_id,
        periodStart: week.period_start,
        periodEnd: week.period_end,
        calculationRevision: snapshot.calculation_revision,
        snapshotChecksum: snapshot.snapshot_checksum,
        closedAt: snapshot.closed_at,
      };
    });
}

export async function getClosedSnapshotModel(
  snapshotId: string,
): Promise<ArtifactSnapshot | null> {
  const supabase = await createClient();
  const { data: snapshot, error } = await supabase
    .from("payroll_snapshots")
    .select("*")
    .eq("id", snapshotId)
    .maybeSingle();
  if (error || !snapshot) return null;
  if (!snapshot.closed_at || !snapshot.closed_by) return null;

  // A snapshot is itself the immutable proof that its revision was closed.
  // The week may later be reopened or recalculated; that must not hide the
  // historical closed artifact or prevent a verifiable export.
  return buildClosedSnapshotModel({
    snapshotId: snapshot.id,
    snapshotChecksum: snapshot.snapshot_checksum,
    snapshotSchemaVersion: snapshot.snapshot_schema_version,
    closedAt: snapshot.closed_at,
    snapshotData: snapshot.snapshot_data,
  });
}

export function getPayrollReportRows(
  snapshot: ArtifactSnapshot,
  filters: {
    employeeId: string | null;
    siteId: string | null;
    positionId: string | null;
  },
): PayrollReportRow[] {
  return snapshot.employees
    .map((employee) => {
      const line = snapshot.lines.find(
        (candidate) => candidate.employeeHrId === employee.id,
      );
      if (!line) return null;
      return {
        employeeHrId: employee.id,
        employeeCode: employee.employeeCode,
        employeeName: employee.fullName,
        positionId: employee.positionId,
        positionName: employee.positionName,
        siteId: employee.siteId,
        siteName: employee.siteName,
        currency: line.currency,
        grossTotal: line.grossTotal,
        deductionsTotal: line.deductionsTotal,
        netTotal: line.netTotal,
        conceptCount: line.concepts.length,
      };
    })
    .filter((row): row is PayrollReportRow => row !== null)
    .filter((row) => {
      if (
        filters.employeeId &&
        filters.employeeId !== row.employeeHrId &&
        filters.employeeId !== row.employeeCode
      ) {
        return false;
      }
      if (filters.siteId && filters.siteId !== row.siteId) return false;
      if (filters.positionId && filters.positionId !== row.positionId) return false;
      return true;
    })
    .sort((left, right) =>
      left.employeeCode < right.employeeCode
        ? -1
        : left.employeeCode > right.employeeCode
          ? 1
          : left.employeeHrId.localeCompare(right.employeeHrId),
    );
}
