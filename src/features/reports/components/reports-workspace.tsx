import Link from "next/link";
import {
  AlertCircle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  ReceiptText,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/shell/page-header";
import {
  firstSearchValue,
  paginate,
  parseAttendanceReportFilters,
  parseIncidentReportFilters,
  parsePayrollReportFilters,
  parseReportDateRange,
  parseReportKey,
  parseVariationsReportFilters,
  type ReportKey,
  type SearchParamsRecord,
} from "@/features/reports/domain/filters";
import {
  comparePayrollVariations,
  type VariationComparison,
} from "@/features/reports/domain/variations";
import {
  getAttendanceReportRows,
  getIncidentReportRows,
  type AttendanceReportStatus,
  type IncidentReportType,
} from "@/features/reports/infrastructure/attendance-report";
import { getReportFilterOptions } from "@/features/reports/infrastructure/filter-options";
import {
  getClosedSnapshotModel,
  getPayrollReportRows,
  listClosedSnapshotOptions,
} from "@/features/reports/infrastructure/payroll-report";
import type { Profile } from "@/types/database";
import type { ArtifactSnapshot } from "@/features/reports/artifacts/types";

const REPORT_LABELS: Record<ReportKey, string> = {
  attendance: "Asistencia",
  incidents: "Incidencias",
  payroll: "Registro de nómina",
  variations: "Variaciones",
};

const ATTENDANCE_STATUS_LABELS: Record<AttendanceReportStatus, string> = {
  worked: "Completado",
  late: "Retardo",
  incomplete: "Incompleto",
  absent: "Falta",
  justified: "Justificada",
  day_off: "Descanso",
  holiday: "Feriado",
  no_shift: "Sin turno",
  rejected_only: "Solo rechazos",
};

const INCIDENT_TYPE_LABELS: Record<IncidentReportType, string> = {
  missing: "Registro incompleto",
  rejected: "Intento rechazado",
  absence: "Ausencia",
  correction: "Corrección",
};

const CHANGE_LABELS = {
  added: "Agregado",
  removed: "Eliminado",
  changed: "Cambió",
  unchanged: "Sin cambio",
} as const;

function makeHref(
  basePath: string,
  params: SearchParamsRecord,
  updates: Record<string, string | number | null | undefined>,
): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    const normalized = firstSearchValue(value);
    if (normalized !== undefined && normalized !== "") query.set(key, normalized);
  }
  for (const [key, value] of Object.entries(updates)) {
    if (value === null || value === undefined || value === "") query.delete(key);
    else query.set(key, String(value));
  }
  const serialized = query.toString();
  return serialized ? `${basePath}?${serialized}` : basePath;
}

function exportHref(
  path: string,
  params: SearchParamsRecord,
  keys: string[],
): string {
  const query = new URLSearchParams();
  for (const key of keys) {
    const value = firstSearchValue(params[key]);
    if (value !== undefined && value !== "") query.set(key, value);
  }
  const serialized = query.toString();
  return serialized ? `${path}?${serialized}` : path;
}

function reportTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleTimeString("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Hermosillo",
  });
}

function money(value: string, currency: string): string {
  return `${currency} ${Number(value).toFixed(2)}`;
}

function minutes(value: number): string {
  if (value <= 0) return "—";
  const hours = Math.floor(value / 60);
  const remainder = value % 60;
  return `${hours} h ${String(remainder).padStart(2, "0")} min`;
}

function statusTone(status: AttendanceReportStatus) {
  switch (status) {
    case "worked":
    case "justified":
      return "success" as const;
    case "late":
    case "incomplete":
    case "rejected_only":
      return "warning" as const;
    case "absent":
      return "error" as const;
    default:
      return "neutral" as const;
  }
}

function inputClass() {
  return "rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm";
}

function FilterShell({
  action,
  children,
}: {
  action: string;
  children: React.ReactNode;
}) {
  return (
    <form
      action={action}
      method="GET"
      className="grid gap-3 md:grid-cols-2 xl:grid-cols-4"
    >
      {children}
    </form>
  );
}

function Pagination({
  basePath,
  params,
  page,
  pageCount,
  hasPrevious,
  hasNext,
  total,
}: {
  basePath: string;
  params: SearchParamsRecord;
  page: number;
  pageCount: number;
  hasPrevious: boolean;
  hasNext: boolean;
  total: number;
}) {
  if (total === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] px-4 py-3 text-sm">
      <p className="text-[var(--muted-foreground)]">
        Página {page} de {pageCount} · {total} resultados
      </p>
      <div className="flex gap-2">
        <Link
          href={makeHref(basePath, params, { page: page - 1 })}
          aria-disabled={!hasPrevious}
          className={`inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm font-medium ${
            hasPrevious
              ? "hover:bg-[var(--muted)]"
              : "pointer-events-none opacity-40"
          }`}
        >
          <ChevronLeft className="h-4 w-4" /> Anterior
        </Link>
        <Link
          href={makeHref(basePath, params, { page: page + 1 })}
          aria-disabled={!hasNext}
          className={`inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm font-medium ${
            hasNext ? "hover:bg-[var(--muted)]" : "pointer-events-none opacity-40"
          }`}
        >
          Siguiente <ChevronRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}

export async function ReportsWorkspace({
  actor,
  basePath,
  allowedReports,
  searchParams,
}: {
  actor: Profile;
  basePath: string;
  allowedReports: ReportKey[];
  searchParams: SearchParamsRecord;
}) {
  const requestedReport = parseReportKey(searchParams.report);
  const report = allowedReports.includes(requestedReport)
    ? requestedReport
    : allowedReports[0];
  let loadError: string | null = null;
  let resultCount = 0;
  let page = 1;
  let pageCount = 1;
  let hasPrevious = false;
  let hasNext = false;

  const attendanceFilters = parseAttendanceReportFilters(searchParams);
  const incidentFilters = parseIncidentReportFilters(searchParams);
  const payrollFilters = parsePayrollReportFilters(searchParams);
  const variationFilters = parseVariationsReportFilters(searchParams);
  const dateRange = parseReportDateRange(
    searchParams.from,
    searchParams.to,
  );

  let options: Awaited<ReturnType<typeof getReportFilterOptions>> = {
    employees: [],
    positions: [],
    sites: [],
    supervisors: [],
  };

  let attendanceRows: Awaited<ReturnType<typeof getAttendanceReportRows>> = [];
  let incidentRows: Awaited<ReturnType<typeof getIncidentReportRows>> = [];
  let payrollRows: ReturnType<typeof getPayrollReportRows> = [];
  let snapshotOptions: Awaited<ReturnType<typeof listClosedSnapshotOptions>> = [];
  let selectedSnapshot: ArtifactSnapshot | null = null;
  let variationResult: VariationComparison | null = null;
  let variationOptions: {
    employees: Array<{ id: string; name: string; code: string }>;
    concepts: string[];
  } = { employees: [], concepts: [] };

  try {
    if (
      (report === "attendance" || report === "incidents") &&
      !dateRange.error
    ) {
      options = await getReportFilterOptions(
        actor,
        attendanceFilters.from,
        attendanceFilters.to,
      );
    }
    if (report === "attendance") {
      if (dateRange.error) {
        loadError = dateRange.error;
      } else {
        attendanceRows = await getAttendanceReportRows(actor, attendanceFilters);
        const paginated = paginate(attendanceRows, attendanceFilters.page);
        attendanceRows = paginated.items;
        resultCount = paginated.total;
        page = paginated.page;
        pageCount = paginated.pageCount;
        hasPrevious = paginated.hasPrevious;
        hasNext = paginated.hasNext;
      }
    } else if (report === "incidents") {
      if (dateRange.error) {
        loadError = dateRange.error;
      } else {
        incidentRows = await getIncidentReportRows(actor, incidentFilters);
        const paginated = paginate(incidentRows, incidentFilters.page);
        incidentRows = paginated.items;
        resultCount = paginated.total;
        page = paginated.page;
        pageCount = paginated.pageCount;
        hasPrevious = paginated.hasPrevious;
        hasNext = paginated.hasNext;
      }
    } else if (report === "payroll") {
      snapshotOptions = await listClosedSnapshotOptions();
      if (payrollFilters.snapshotId) {
        selectedSnapshot = await getClosedSnapshotModel(
          payrollFilters.snapshotId,
        );
        if (!selectedSnapshot) {
          loadError =
            "El snapshot seleccionado no existe o su periodo ya no está cerrado.";
        } else {
          payrollRows = getPayrollReportRows(selectedSnapshot, payrollFilters);
          const paginated = paginate(payrollRows, payrollFilters.page);
          payrollRows = paginated.items;
          resultCount = paginated.total;
          page = paginated.page;
          pageCount = paginated.pageCount;
          hasPrevious = paginated.hasPrevious;
          hasNext = paginated.hasNext;
        }
      }
    } else if (report === "variations") {
      snapshotOptions = await listClosedSnapshotOptions();
      if (
        !variationFilters.baselineSnapshotId ||
        !variationFilters.comparisonSnapshotId
      ) {
        loadError =
          "Selecciona exactamente dos snapshots cerrados: una línea base y una comparación.";
      } else if (
        variationFilters.baselineSnapshotId ===
        variationFilters.comparisonSnapshotId
      ) {
        loadError = "La línea base y la comparación deben ser snapshots distintos.";
      } else {
        const [baseline, comparison] = await Promise.all([
          getClosedSnapshotModel(variationFilters.baselineSnapshotId),
          getClosedSnapshotModel(variationFilters.comparisonSnapshotId),
        ]);
        if (!baseline || !comparison) {
          loadError =
            "Uno de los snapshots seleccionados no existe o ya no está cerrado.";
        } else {
          variationResult = comparePayrollVariations(baseline, comparison);
          const employeeMap = new Map<
            string,
            { id: string; name: string; code: string }
          >();
          const conceptSet = new Set<string>();
          for (const model of [baseline, comparison]) {
            for (const employee of model.employees) {
              employeeMap.set(employee.employeeCode, {
                id: employee.id,
                name: employee.fullName,
                code: employee.employeeCode,
              });
              for (const line of model.lines) {
                for (const concept of line.concepts) {
                  conceptSet.add(concept.conceptCode);
                }
              }
            }
          }
          variationOptions = {
            employees: [...employeeMap.values()],
            concepts: [...conceptSet].sort(),
          };
          const filtered = variationResult.rows.filter((row) => {
            if (
              variationFilters.employeeId &&
              variationFilters.employeeId !== row.employeeHrId &&
              variationFilters.employeeId !== row.employeeCode
            ) {
              return false;
            }
            if (
              variationFilters.conceptCode &&
              variationFilters.conceptCode !== row.conceptCode
            ) {
              return false;
            }
            return true;
          });
          const paginated = paginate(filtered, variationFilters.page);
          variationResult = {
            ...variationResult,
            rows: paginated.items,
          };
          resultCount = paginated.total;
          page = paginated.page;
          pageCount = paginated.pageCount;
          hasPrevious = paginated.hasPrevious;
          hasNext = paginated.hasNext;
        }
      }
    }
  } catch (error) {
    console.error("No se pudo cargar el reporte", {
      report,
      message: error instanceof Error ? error.message : "unknown",
    });
    loadError =
      "No se pudo cargar el reporte. Revisa los filtros e inténtalo de nuevo.";
  }

  const reportTabs = allowedReports.map((key) => ({
    key,
    href: makeHref(basePath, searchParams, {
      report: key,
      page: null,
      snapshotId:
        key === "payroll" ? firstSearchValue(searchParams.snapshotId) : null,
      baselineSnapshotId:
        key === "variations"
          ? firstSearchValue(searchParams.baselineSnapshotId)
          : null,
      comparisonSnapshotId:
        key === "variations"
          ? firstSearchValue(searchParams.comparisonSnapshotId)
          : null,
    }),
    label: REPORT_LABELS[key],
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reportes"
        description="Consulta con filtros en la URL, paginación del servidor y totales reconciliables. Los datos de nómina provienen únicamente de snapshots cerrados."
        actions={
          <Badge tone="neutral">
            <CalendarDays className="mr-1 h-3.5 w-3.5" />
            {resultCount} resultados
          </Badge>
        }
      />

      <nav className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
        {reportTabs.map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={report === tab.key ? "page" : undefined}
            className={`rounded-lg px-3 py-2 text-sm font-medium ${
              report === tab.key
                ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                : "text-[var(--muted-foreground)] hover:bg-[var(--muted)]"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {loadError ? (
        <div className="flex gap-3 rounded-lg border border-[var(--destructive)]/30 bg-[var(--destructive)]/10 p-4 text-sm text-[var(--destructive)]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{loadError}</p>
        </div>
      ) : null}

      {report === "attendance" ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Filtros de asistencia</CardTitle>
              <CardDescription>
                Rango inclusivo, máximo 31 días. Las entradas y minutos usan el contrato efectivo compartido con nómina.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FilterShell action={basePath}>
                <input type="hidden" name="report" value="attendance" />
                <label className="text-xs font-medium">Desde<input className={`${inputClass()} mt-1 w-full`} type="date" name="from" defaultValue={attendanceFilters.from} /></label>
                <label className="text-xs font-medium">Hasta<input className={`${inputClass()} mt-1 w-full`} type="date" name="to" defaultValue={attendanceFilters.to} /></label>
                <label className="text-xs font-medium">Persona<select className={`${inputClass()} mt-1 w-full`} name="employeeId" defaultValue={attendanceFilters.employeeId ?? ""}><option value="">Todas</option>{options.employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name}{employee.employeeCode ? ` · ${employee.employeeCode}` : ""}</option>)}</select></label>
                <label className="text-xs font-medium">Puesto<select className={`${inputClass()} mt-1 w-full`} name="positionId" defaultValue={attendanceFilters.positionId ?? ""}><option value="">Todos</option>{options.positions.map((position) => <option key={position.id} value={position.id}>{position.name}</option>)}</select></label>
                <label className="text-xs font-medium">Estación<select className={`${inputClass()} mt-1 w-full`} name="siteId" defaultValue={attendanceFilters.siteId ?? ""}><option value="">Todas</option>{options.sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select></label>
                <label className="text-xs font-medium">Estado<select className={`${inputClass()} mt-1 w-full`} name="status" defaultValue={attendanceFilters.status}><option value="all">Todos</option>{Object.entries(ATTENDANCE_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                <div className="flex items-end"><button type="submit" className="rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-medium text-[var(--primary-foreground)]">Aplicar filtros</button></div>
              </FilterShell>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href={exportHref("/api/reports/attendance.csv", searchParams, [
                    "from",
                    "to",
                    "employeeId",
                    "positionId",
                    "siteId",
                    "status",
                  ])}
                  className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-medium hover:bg-[var(--muted)]"
                >
                  <Download className="h-4 w-4" /> Exportar CSV con todos los resultados filtrados
                </Link>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Detalle de asistencia</CardTitle><CardDescription>{resultCount} filas calculadas en el servidor. No se incluyen coordenadas GPS.</CardDescription></CardHeader>
            <CardContent className="p-0">
              {attendanceRows.length === 0 && !loadError ? (
                <EmptyState title="Sin resultados" description="No hay registros que coincidan con el rango y los filtros seleccionados." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1100px] text-sm">
                    <thead><tr className="border-b border-[var(--border)] bg-[var(--muted)] text-left text-xs uppercase tracking-wide text-[var(--muted-foreground)]"><th className="px-3 py-2">Fecha</th><th className="px-3 py-2">Persona</th><th className="px-3 py-2">Puesto</th><th className="px-3 py-2">Estación</th><th className="px-3 py-2">Turno</th><th className="px-3 py-2">Entrada / salida efectiva</th><th className="px-3 py-2">Minutos</th><th className="px-3 py-2">Retardo</th><th className="px-3 py-2">Estado</th><th className="px-3 py-2">Detalle</th></tr></thead>
                    <tbody>{attendanceRows.map((row) => <tr key={`${row.employeeId}:${row.workDate}`} className="border-b border-[var(--border)]"><td className="px-3 py-3 tabular-nums">{row.workDate}</td><td className="px-3 py-3"><p className="font-medium">{row.employeeName}</p><p className="text-xs text-[var(--muted-foreground)]">{row.employeeCode ?? "Código no disponible"}</p></td><td className="px-3 py-3">{row.positionName ?? "—"}</td><td className="px-3 py-3">{row.siteName ?? "—"}</td><td className="px-3 py-3 tabular-nums">{row.scheduledStart && row.scheduledEnd ? `${row.scheduledStart}–${row.scheduledEnd}` : "—"}</td><td className="px-3 py-3 tabular-nums">{reportTime(row.effectiveClockIn)} / {reportTime(row.effectiveClockOut)}</td><td className="px-3 py-3 tabular-nums">{minutes(row.workedMinutes)}</td><td className="px-3 py-3 tabular-nums">{row.lateMinutes === null ? "—" : `${row.lateMinutes} min`}</td><td className="px-3 py-3"><Badge tone={statusTone(row.status)}>{ATTENDANCE_STATUS_LABELS[row.status]}</Badge></td><td className="px-3 py-3"><Link className="text-xs font-medium text-[var(--primary)] hover:underline" href={actor.role === "supervisor" ? `/supervisor/review?date=${row.workDate}&employee=${row.employeeId}` : `/admin/attendance?date=${row.workDate}&employeeId=${row.employeeId}&workDate=${row.workDate}`}>Abrir evidencia</Link></td></tr>)}</tbody>
                  </table>
                </div>
              )}
              <Pagination basePath={basePath} params={searchParams} page={page} pageCount={pageCount} hasPrevious={hasPrevious} hasNext={hasNext} total={resultCount} />
            </CardContent>
          </Card>
        </>
      ) : null}

      {report === "incidents" ? (
        <>
          <Card>
            <CardHeader><CardTitle>Filtros de incidencias</CardTitle><CardDescription>La consulta se limita a las personas autorizadas para tu rol y a las fechas indicadas.</CardDescription></CardHeader>
            <CardContent>
              <FilterShell action={basePath}>
                <input type="hidden" name="report" value="incidents" />
                <label className="text-xs font-medium">Desde<input className={`${inputClass()} mt-1 w-full`} type="date" name="from" defaultValue={incidentFilters.from} /></label>
                <label className="text-xs font-medium">Hasta<input className={`${inputClass()} mt-1 w-full`} type="date" name="to" defaultValue={incidentFilters.to} /></label>
                <label className="text-xs font-medium">Tipo<select className={`${inputClass()} mt-1 w-full`} name="type" defaultValue={incidentFilters.type}><option value="all">Todos</option>{Object.entries(INCIDENT_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                <label className="text-xs font-medium">Estado<select className={`${inputClass()} mt-1 w-full`} name="status" defaultValue={incidentFilters.status}><option value="all">Todos</option><option value="pending_review">Ausencia pendiente</option><option value="confirmed_absence">Falta confirmada</option><option value="justified">Justificada</option><option value="cancelled">Cancelada</option><option value="pending">Corrección pendiente</option><option value="approved">Corrección aprobada</option><option value="rejected">Corrección rechazada</option><option value="rejected">Intento rechazado</option><option value="missing">Registro incompleto</option></select></label>
                <label className="text-xs font-medium">Estación<select className={`${inputClass()} mt-1 w-full`} name="siteId" defaultValue={incidentFilters.siteId ?? ""}><option value="">Todas</option>{options.sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select></label>
                <label className="text-xs font-medium">Supervisor<select className={`${inputClass()} mt-1 w-full`} name="supervisorId" defaultValue={incidentFilters.supervisorId ?? ""}><option value="">Todos</option>{options.supervisors.map((supervisor) => <option key={supervisor.id} value={supervisor.id}>{supervisor.name}</option>)}</select></label>
                <div className="flex items-end"><button type="submit" className="rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-medium text-[var(--primary-foreground)]">Aplicar filtros</button></div>
              </FilterShell>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href={exportHref("/api/reports/incidents.csv", searchParams, [
                    "from",
                    "to",
                    "type",
                    "status",
                    "siteId",
                    "supervisorId",
                  ])}
                  className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-medium hover:bg-[var(--muted)]"
                >
                  <Download className="h-4 w-4" /> Exportar CSV con todos los resultados filtrados
                </Link>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Incidencias</CardTitle><CardDescription>La evidencia cruda permanece en el detalle autorizado; este reporte no exporta coordenadas ni notas internas.</CardDescription></CardHeader>
            <CardContent className="p-0">
              {incidentRows.length === 0 && !loadError ? (
                <EmptyState title="Sin incidencias" description="No hay incidencias que coincidan con los filtros seleccionados." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[980px] text-sm">
                    <thead><tr className="border-b border-[var(--border)] bg-[var(--muted)] text-left text-xs uppercase tracking-wide text-[var(--muted-foreground)]"><th className="px-3 py-2">Fecha</th><th className="px-3 py-2">Persona</th><th className="px-3 py-2">Tipo</th><th className="px-3 py-2">Estado</th><th className="px-3 py-2">Estación</th><th className="px-3 py-2">Siguiente acción</th><th className="px-3 py-2">Evidencia</th></tr></thead>
                    <tbody>{incidentRows.map((row) => <tr key={row.id} className="border-b border-[var(--border)]"><td className="px-3 py-3 tabular-nums">{row.workDate}</td><td className="px-3 py-3"><p className="font-medium">{row.employeeName}</p><p className="text-xs text-[var(--muted-foreground)]">{row.employeeCode ?? "Código no disponible"}</p></td><td className="px-3 py-3">{INCIDENT_TYPE_LABELS[row.type]}</td><td className="px-3 py-3"><Badge tone={row.status === "approved" || row.status === "justified" ? "success" : row.status === "rejected" || row.status === "confirmed_absence" ? "error" : "warning"}>{row.status}</Badge></td><td className="px-3 py-3">{row.siteName ?? "—"}</td><td className="px-3 py-3">{row.nextAction}</td><td className="px-3 py-3"><Link className="text-xs font-medium text-[var(--primary)] hover:underline" href={actor.role === "supervisor" ? `/supervisor/review?date=${row.workDate}&employee=${row.employeeId}` : `/admin/attendance?date=${row.workDate}&employeeId=${row.employeeId}&workDate=${row.workDate}`}>Ver detalle</Link></td></tr>)}</tbody>
                  </table>
                </div>
              )}
              <Pagination basePath={basePath} params={searchParams} page={page} pageCount={pageCount} hasPrevious={hasPrevious} hasNext={hasNext} total={resultCount} />
            </CardContent>
          </Card>
        </>
      ) : null}

      {report === "payroll" ? (
        <>
          <Card>
            <CardHeader><CardTitle>Filtros del registro de nómina</CardTitle><CardDescription>Solo snapshots inmutables cuyo periodo continúa cerrado. La exportación conserva el snapshot completo, no únicamente la página visible.</CardDescription></CardHeader>
            <CardContent>
              <FilterShell action={basePath}>
                <input type="hidden" name="report" value="payroll" />
                <label className="text-xs font-medium">Periodo y revisión<select className={`${inputClass()} mt-1 w-full`} name="snapshotId" defaultValue={payrollFilters.snapshotId ?? ""}><option value="">Selecciona un periodo cerrado</option>{snapshotOptions.map((option) => <option key={option.id} value={option.id}>{option.periodStart} a {option.periodEnd} · rev. {option.calculationRevision}</option>)}</select></label>
                <label className="text-xs font-medium">Persona<select className={`${inputClass()} mt-1 w-full`} name="employeeId" defaultValue={payrollFilters.employeeId ?? ""} disabled={!selectedSnapshot}><option value="">Todas</option>{selectedSnapshot?.employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.employeeCode} · {employee.fullName}</option>)}</select></label>
                <label className="text-xs font-medium">Puesto<select className={`${inputClass()} mt-1 w-full`} name="positionId" defaultValue={payrollFilters.positionId ?? ""} disabled={!selectedSnapshot}><option value="">Todos</option>{selectedSnapshot ? [...new Map(selectedSnapshot.employees.filter((employee): employee is typeof employee & { positionId: string } => employee.positionId !== null).map((employee) => [employee.positionId, employee.positionName ?? "Puesto"])).entries()].map(([id, name]) => <option key={id} value={id}>{name}</option>) : null}</select></label>
                <label className="text-xs font-medium">Estación<select className={`${inputClass()} mt-1 w-full`} name="siteId" defaultValue={payrollFilters.siteId ?? ""} disabled={!selectedSnapshot}><option value="">Todas</option>{selectedSnapshot ? [...new Map(selectedSnapshot.employees.filter((employee): employee is typeof employee & { siteId: string } => employee.siteId !== null).map((employee) => [employee.siteId, employee.siteName ?? "Estación"])).entries()].map(([id, name]) => <option key={id} value={id}>{name}</option>) : null}</select></label>
                <div className="flex items-end"><button type="submit" className="rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-medium text-[var(--primary-foreground)]">Aplicar filtros</button></div>
              </FilterShell>
              {selectedSnapshot ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-medium hover:bg-[var(--muted)]" href={`/api/admin/reports/payroll/${selectedSnapshot.snapshotId}/xlsx`}><FileSpreadsheet className="h-4 w-4" /> XLSX completo</Link>
                  <Link className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-medium hover:bg-[var(--muted)]" href={`/api/admin/reports/payroll/${selectedSnapshot.snapshotId}/summary.pdf`}><FileText className="h-4 w-4" /> Resumen PDF</Link>
                  <Link className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-medium hover:bg-[var(--muted)]" href={`/api/admin/reports/payroll/${selectedSnapshot.snapshotId}/receipts.pdf`}><ReceiptText className="h-4 w-4" /> Recibos por lote</Link>
                </div>
              ) : null}
            </CardContent>
          </Card>

          {selectedSnapshot ? (
            <div className="grid gap-4 sm:grid-cols-3">
              <Card><CardContent className="p-4"><p className="text-xs uppercase text-[var(--muted-foreground)]">Percepciones del snapshot</p><p className="mt-1 text-xl font-semibold tabular-nums">{money(selectedSnapshot.revision.grossTotal, selectedSnapshot.parameter.currency)}</p></CardContent></Card>
              <Card><CardContent className="p-4"><p className="text-xs uppercase text-[var(--muted-foreground)]">Deducciones del snapshot</p><p className="mt-1 text-xl font-semibold tabular-nums">{money(selectedSnapshot.revision.deductionsTotal, selectedSnapshot.parameter.currency)}</p></CardContent></Card>
              <Card><CardContent className="p-4"><p className="text-xs uppercase text-[var(--muted-foreground)]">Neto del snapshot</p><p className="mt-1 text-xl font-semibold tabular-nums">{money(selectedSnapshot.revision.netTotal, selectedSnapshot.parameter.currency)}</p></CardContent></Card>
            </div>
          ) : null}

          <Card>
            <CardHeader><CardTitle>Empleados incluidos</CardTitle><CardDescription>{resultCount} empleados después de los filtros de pantalla.</CardDescription></CardHeader>
            <CardContent className="p-0">
              {payrollRows.length === 0 ? (
                <EmptyState title={selectedSnapshot ? "Sin empleados filtrados" : "Selecciona un periodo cerrado"} description={selectedSnapshot ? "No hay empleados que coincidan con los filtros." : "Elige un snapshot de la lista para consultar el registro."} />
              ) : (
                <div className="overflow-x-auto"><table className="w-full min-w-[1050px] text-sm"><thead><tr className="border-b border-[var(--border)] bg-[var(--muted)] text-left text-xs uppercase tracking-wide text-[var(--muted-foreground)]"><th className="px-3 py-2">Código</th><th className="px-3 py-2">Empleado</th><th className="px-3 py-2">Puesto</th><th className="px-3 py-2">Estación</th><th className="px-3 py-2">Percepciones</th><th className="px-3 py-2">Deducciones</th><th className="px-3 py-2">Neto</th><th className="px-3 py-2">Conceptos</th><th className="px-3 py-2">Recibo</th></tr></thead><tbody>{payrollRows.map((row) => <tr key={row.employeeHrId} className="border-b border-[var(--border)]"><td className="px-3 py-3 tabular-nums">{row.employeeCode}</td><td className="px-3 py-3 font-medium">{row.employeeName}</td><td className="px-3 py-3">{row.positionName ?? "No capturado"}</td><td className="px-3 py-3">{row.siteName ?? "No capturado"}</td><td className="px-3 py-3 tabular-nums">{money(row.grossTotal, row.currency)}</td><td className="px-3 py-3 tabular-nums">{money(row.deductionsTotal, row.currency)}</td><td className="px-3 py-3 font-semibold tabular-nums">{money(row.netTotal, row.currency)}</td><td className="px-3 py-3 tabular-nums">{row.conceptCount}</td><td className="px-3 py-3"><Link className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary)] hover:underline" href={`/api/admin/reports/payroll/${selectedSnapshot!.snapshotId}/receipts/${row.employeeHrId}.pdf`}><Download className="h-3.5 w-3.5" /> PDF</Link></td></tr>)}</tbody></table></div>
              )}
              <Pagination basePath={basePath} params={searchParams} page={page} pageCount={pageCount} hasPrevious={hasPrevious} hasNext={hasNext} total={resultCount} />
            </CardContent>
          </Card>
        </>
      ) : null}

      {report === "variations" ? (
        <>
          <Card>
            <CardHeader><CardTitle>Comparación de variaciones</CardTitle><CardDescription>Selecciona exactamente dos snapshots cerrados. La resta siempre es comparación menos línea base; una ausencia no se representa como cero.</CardDescription></CardHeader>
            <CardContent>
              <FilterShell action={basePath}>
                <input type="hidden" name="report" value="variations" />
                <label className="text-xs font-medium">Línea base<select className={`${inputClass()} mt-1 w-full`} name="baselineSnapshotId" defaultValue={variationFilters.baselineSnapshotId ?? ""}><option value="">Selecciona un periodo</option>{snapshotOptions.map((option) => <option key={option.id} value={option.id}>{option.periodStart} a {option.periodEnd} · rev. {option.calculationRevision}</option>)}</select></label>
                <label className="text-xs font-medium">Comparación<select className={`${inputClass()} mt-1 w-full`} name="comparisonSnapshotId" defaultValue={variationFilters.comparisonSnapshotId ?? ""}><option value="">Selecciona un periodo</option>{snapshotOptions.map((option) => <option key={option.id} value={option.id}>{option.periodStart} a {option.periodEnd} · rev. {option.calculationRevision}</option>)}</select></label>
                <label className="text-xs font-medium">Persona<select className={`${inputClass()} mt-1 w-full`} name="employeeId" defaultValue={variationFilters.employeeId ?? ""}><option value="">Todas</option>{variationOptions.employees.map((employee) => <option key={employee.code} value={employee.id}>{employee.code} · {employee.name}</option>)}</select></label>
                <label className="text-xs font-medium">Concepto<select className={`${inputClass()} mt-1 w-full`} name="conceptCode" defaultValue={variationFilters.conceptCode ?? ""}><option value="">Todos</option>{variationOptions.concepts.map((concept) => <option key={concept} value={concept}>{concept}</option>)}</select></label>
                <div className="flex items-end"><button type="submit" className="rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-medium text-[var(--primary-foreground)]">Comparar</button></div>
              </FilterShell>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href={exportHref("/api/reports/variations.csv", searchParams, [
                    "baselineSnapshotId",
                    "comparisonSnapshotId",
                    "employeeId",
                    "conceptCode",
                  ])}
                  className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-medium hover:bg-[var(--muted)]"
                >
                  <Download className="h-4 w-4" /> Exportar CSV con todos los resultados filtrados
                </Link>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Variaciones por persona y concepto</CardTitle><CardDescription>{variationResult?.subtractionDirection ?? "Comparación - línea base"} · {resultCount} resultados.</CardDescription></CardHeader>
            <CardContent className="p-0">
              {!variationResult ? (
                <EmptyState title="Comparación pendiente" description="Selecciona una línea base y una comparación para ver las diferencias." />
              ) : variationResult.rows.length === 0 ? (
                <EmptyState title="Sin variaciones" description="Los filtros seleccionados no contienen comparaciones." />
              ) : (
                <div className="overflow-x-auto"><table className="w-full min-w-[1100px] text-sm"><thead><tr className="border-b border-[var(--border)] bg-[var(--muted)] text-left text-xs uppercase tracking-wide text-[var(--muted-foreground)]"><th className="px-3 py-2">Persona</th><th className="px-3 py-2">Concepto</th><th className="px-3 py-2">Línea base</th><th className="px-3 py-2">Comparación</th><th className="px-3 py-2">Diferencia</th><th className="px-3 py-2">Cambio</th><th className="px-3 py-2">Motivo documentado</th></tr></thead><tbody>{variationResult.rows.map((row) => <tr key={`${row.employeeCode}:${row.conceptCode}`} className="border-b border-[var(--border)]"><td className="px-3 py-3"><p className="font-medium">{row.employeeName}</p><p className="text-xs text-[var(--muted-foreground)]">{row.employeeCode}</p></td><td className="px-3 py-3"><p>{row.conceptCode}</p>{row.compatibilityWarning ? <p className="text-xs text-[var(--warning-strong)]">{row.compatibilityWarning}</p> : null}</td><td className="px-3 py-3 tabular-nums">{row.baselineAmount ?? "Ausente en línea base"}</td><td className="px-3 py-3 tabular-nums">{row.comparisonAmount ?? "Ausente en comparación"}</td><td className="px-3 py-3 font-semibold tabular-nums">{row.delta ?? "No comparable"}</td><td className="px-3 py-3"><Badge tone={row.change === "added" ? "info" : row.change === "removed" ? "warning" : row.change === "changed" ? "warning" : "neutral"}>{CHANGE_LABELS[row.change]}</Badge></td><td className="px-3 py-3">{row.documentedReason ?? "Sin motivo documentado"}</td></tr>)}</tbody></table></div>
              )}
              <Pagination basePath={basePath} params={searchParams} page={page} pageCount={pageCount} hasPrevious={hasPrevious} hasNext={hasNext} total={resultCount} />
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
