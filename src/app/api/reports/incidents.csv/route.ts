import type { NextRequest } from "next/server";

import {
  parseIncidentReportFilters,
  parseReportDateRange,
} from "@/features/reports/domain/filters";
import { getIncidentReportRows } from "@/features/reports/infrastructure/attendance-report";
import {
  csvResponse,
  reportExportError,
  requireReportExportRole,
} from "@/features/reports/infrastructure/export";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const authorization = await requireReportExportRole([
    "admin",
    "rh",
    "supervisor",
  ]);
  if ("response" in authorization) return authorization.response;

  const params = Object.fromEntries(request.nextUrl.searchParams.entries());
  const filters = parseIncidentReportFilters(params);
  const range = parseReportDateRange(params.from, params.to);
  if (range.error) {
    return reportExportError(range.error, 400, "report_export_invalid_range");
  }

  try {
    const rows = await getIncidentReportRows(authorization.profile, filters);
    return csvResponse(
      [
        "Fecha",
        "Código de empleado",
        "Empleado",
        "Tipo",
        "Estado",
        "Estación",
        "Siguiente acción",
      ],
      rows.map((row) => [
        row.workDate,
        row.employeeCode,
        row.employeeName,
        row.type,
        row.status,
        row.siteName,
        row.nextAction,
      ]),
      `reporte-incidencias-${filters.from}-${filters.to}.csv`,
    );
  } catch (error) {
    console.error("No se pudo exportar el reporte de incidencias", {
      message: error instanceof Error ? error.message : "unknown",
    });
    return reportExportError(
      "No se pudo exportar el reporte de incidencias.",
      500,
      "report_export_failed",
    );
  }
}
