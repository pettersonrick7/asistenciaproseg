import type { NextRequest } from "next/server";

import {
  parseAttendanceReportFilters,
  parseReportDateRange,
} from "@/features/reports/domain/filters";
import { getAttendanceReportRows } from "@/features/reports/infrastructure/attendance-report";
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
  const filters = parseAttendanceReportFilters(params);
  const range = parseReportDateRange(params.from, params.to);
  if (range.error) {
    return reportExportError(range.error, 400, "report_export_invalid_range");
  }

  try {
    const rows = await getAttendanceReportRows(authorization.profile, filters);
    return csvResponse(
      [
        "Fecha",
        "Código de empleado",
        "Empleado",
        "Puesto",
        "Estación",
        "Turno desde",
        "Turno hasta",
        "Entrada efectiva",
        "Salida efectiva",
        "Minutos trabajados",
        "Minutos de retardo",
        "Estado",
      ],
      rows.map((row) => [
        row.workDate,
        row.employeeCode,
        row.employeeName,
        row.positionName,
        row.siteName,
        row.scheduledStart,
        row.scheduledEnd,
        row.effectiveClockIn,
        row.effectiveClockOut,
        row.workedMinutes,
        row.lateMinutes,
        row.status,
      ]),
      `reporte-asistencia-${filters.from}-${filters.to}.csv`,
    );
  } catch (error) {
    console.error("No se pudo exportar el reporte de asistencia", {
      message: error instanceof Error ? error.message : "unknown",
    });
    return reportExportError(
      "No se pudo exportar el reporte de asistencia.",
      500,
      "report_export_failed",
    );
  }
}
