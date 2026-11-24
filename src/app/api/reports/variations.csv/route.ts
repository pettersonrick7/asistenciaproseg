import type { NextRequest } from "next/server";

import { parseVariationsReportFilters } from "@/features/reports/domain/filters";
import { comparePayrollVariations } from "@/features/reports/domain/variations";
import {
  csvResponse,
  reportExportError,
  requireReportExportRole,
} from "@/features/reports/infrastructure/export";
import { getClosedSnapshotModel } from "@/features/reports/infrastructure/payroll-report";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const authorization = await requireReportExportRole(["admin", "rh"]);
  if ("response" in authorization) return authorization.response;

  const params = Object.fromEntries(request.nextUrl.searchParams.entries());
  const filters = parseVariationsReportFilters(params);
  if (
    !filters.baselineSnapshotId ||
    !filters.comparisonSnapshotId ||
    filters.baselineSnapshotId === filters.comparisonSnapshotId
  ) {
    return reportExportError(
      "Selecciona exactamente dos snapshots cerrados distintos.",
      400,
      "report_export_invalid_selection",
    );
  }

  try {
    const [baseline, comparison] = await Promise.all([
      getClosedSnapshotModel(filters.baselineSnapshotId),
      getClosedSnapshotModel(filters.comparisonSnapshotId),
    ]);
    if (!baseline || !comparison) {
      return reportExportError(
        "Uno de los snapshots seleccionados no existe o ya no está cerrado.",
        404,
        "report_export_snapshot_not_closed",
      );
    }
    const result = comparePayrollVariations(baseline, comparison);
    const rows = result.rows.filter((row) => {
      if (
        filters.employeeId &&
        filters.employeeId !== row.employeeHrId &&
        filters.employeeId !== row.employeeCode
      ) {
        return false;
      }
      if (filters.conceptCode && filters.conceptCode !== row.conceptCode) {
        return false;
      }
      return true;
    });
    return csvResponse(
      [
        "Dirección de resta",
        "Código de empleado",
        "Empleado",
        "Concepto",
        "Línea base",
        "Comparación",
        "Diferencia",
        "Cambio",
        "Motivo documentado",
      ],
      rows.map((row) => [
        result.subtractionDirection,
        row.employeeCode,
        row.employeeName,
        row.conceptCode,
        row.baselineAmount,
        row.comparisonAmount,
        row.delta,
        row.change,
        row.documentedReason,
      ]),
      "reporte-variaciones.csv",
    );
  } catch (error) {
    console.error("No se pudo exportar el reporte de variaciones", {
      message: error instanceof Error ? error.message : "unknown",
    });
    return reportExportError(
      "No se pudo exportar el reporte de variaciones.",
      500,
      "report_export_failed",
    );
  }
}
