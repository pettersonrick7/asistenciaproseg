import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  History,
  Lock,
  RefreshCw,
  ShieldCheck,
  Users,
  Wallet,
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
import { requireRole } from "@/lib/auth/guards";
import { ADMIN_ROLES } from "@/lib/auth/permissions";
import { getPayrollWeek, getPayrollDayEntries } from "@/features/payroll/infrastructure/payroll-repository";
import { getPayrollAdjustments } from "@/features/payroll/infrastructure/payroll-adjustment-repository";
import { listEmployeeHr } from "@/features/payroll/infrastructure/employee-hr-repository";
import { getPayrollWorkspace } from "@/features/payroll/infrastructure/payroll-workspace-repository";
import { getPayrollParameterVersion } from "@/features/payroll/infrastructure/payroll-parameter-repository";
import { reconcilePayrollWorkspace } from "@/features/payroll/domain/workspace-reconciliation";
import {
  ApproveButton,
  CalculateButton,
  CloseButton,
  ReopenButton,
  SyncButton,
} from "@/app/(admin)/admin/payroll/weeks/[id]/week-actions";
import {
  ManualDayResolutionForm,
  PayrollAdjustmentCreateForm,
  PayrollAdjustmentReview,
} from "@/app/(admin)/admin/payroll/weeks/[id]/week-review-actions";
import type { PayrollDayStatus, PayrollWeekStatus } from "@/types/database";

const unresolvedStatuses = new Set<PayrollDayStatus>([
  "incomplete_attendance",
  "pending_capture",
  "manual_review",
]);

function statusTone(status: PayrollWeekStatus) {
  switch (status) {
    case "closed":
      return "neutral" as const;
    case "ready_for_approval":
      return "success" as const;
    case "calculating":
      return "warning" as const;
    case "reconciling":
      return "info" as const;
    default:
      return "neutral" as const;
  }
}

function weekStatusLabel(status: PayrollWeekStatus): string {
  const labels: Record<PayrollWeekStatus, string> = {
    draft: "Borrador",
    capturing: "Capturando",
    calculating: "Calculando",
    reconciling: "Reconciliando",
    ready_for_approval: "Listo para aprobar",
    closed: "Cerrado",
  };
  return labels[status];
}

function dayStatusTone(status: PayrollDayStatus) {
  switch (status) {
    case "worked":
    case "holiday_worked":
    case "worked_on_rest_day":
      return "success" as const;
    case "justified_absence":
    case "rest_day":
    case "holiday_not_worked":
      return "neutral" as const;
    case "unjustified_absence":
      return "error" as const;
    default:
      return "warning" as const;
  }
}

function dayStatusLabel(status: PayrollDayStatus): string {
  const labels: Record<PayrollDayStatus, string> = {
    worked: "Trabajado",
    rest_day: "Descanso",
    worked_on_rest_day: "Trabajo en descanso",
    holiday_not_worked: "Feriado",
    holiday_worked: "Trabajo en feriado",
    justified_absence: "Ausencia justificada",
    unjustified_absence: "Falta",
    incomplete_attendance: "Incompleto",
    pending_capture: "Pendiente",
    manual_review: "Revisión manual",
  };
  return labels[status];
}

function dateRange(start: string, end: string): string[] {
  const dates: string[] = [];
  const current = new Date(`${start}T12:00:00Z`);
  const last = new Date(`${end}T12:00:00Z`);
  while (current <= last) {
    dates.push(current.toISOString().slice(0, 10));
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return dates;
}

function formatDateTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("es-MX", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Hermosillo",
  });
}

export default async function PayrollWeekDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { profile } = await requireRole(ADMIN_ROLES);
  const { id } = await params;
  const week = await getPayrollWeek(id);
  if (!week) {
    return (
      <div className="space-y-6">
        <PageHeader title="Periodo de nómina" description="No encontrado." />
        <EmptyState title="Periodo no encontrado" description="El periodo de nómina no existe." />
      </div>
    );
  }

  const [dayEntries, adjustments, employees, workspace, parameter] = await Promise.all([
    getPayrollDayEntries(id),
    getPayrollAdjustments(id),
    listEmployeeHr(),
    getPayrollWorkspace(id),
    week.parameter_version_id
      ? getPayrollParameterVersion(week.parameter_version_id)
      : Promise.resolve(null),
  ]);

  const currentRevision =
    workspace.revisions.find(
      (revision) => revision.calculation_revision === week.calculation_revision,
    ) ?? workspace.revisions[0] ?? null;
  const currentLines = workspace.lines.filter(
    (line) => line.calculation_revision === week.calculation_revision,
  );
  const currentLineIds = new Set(currentLines.map((line) => line.id));
  const currentLineItems = workspace.lineItems.filter((item) =>
    currentLineIds.has(item.payroll_line_id),
  );
  const reconciliation = currentRevision
    ? reconcilePayrollWorkspace({
        lines: currentLines,
        lineItems: currentLineItems,
        revision: currentRevision,
      })
    : null;

  const employeeMap = new Map(employees.map((employee) => [employee.id, employee]));
  const entriesByEmployee = new Map<string, typeof dayEntries>();
  const linesByEmployee = new Map<string, (typeof currentLines)[number]>();
  for (const entry of dayEntries) {
    const list = entriesByEmployee.get(entry.employee_hr_id) ?? [];
    list.push(entry);
    entriesByEmployee.set(entry.employee_hr_id, list);
  }
  for (const line of currentLines) {
    linesByEmployee.set(line.employee_hr_id, line);
  }
  const rosterIds = new Set([
    ...entriesByEmployee.keys(),
    ...linesByEmployee.keys(),
  ]);
  const roster = [...rosterIds]
    .map((employeeId) => employeeMap.get(employeeId))
    .filter((employee) => employee !== undefined)
    .sort((a, b) => a.employee_code.localeCompare(b.employee_code));
  const periodDates = dateRange(week.period_start, week.period_end);
  const blockers = dayEntries.filter((entry) => unresolvedStatuses.has(entry.day_status));
  const pendingAdjustments = adjustments.filter((adjustment) => adjustment.status === "pending");
  const approvedSnapshot = workspace.snapshots.find(
    (snapshot) => snapshot.calculation_revision === week.calculation_revision,
  );

  return (
    <div className="space-y-6">
      <Link
        href="/admin/payroll/weeks"
        className="inline-flex items-center gap-1 text-sm text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
      >
        <ArrowLeft className="h-4 w-4" /> Volver a periodos
      </Link>

      <PageHeader
        title={`Nómina ${week.period_start} — ${week.period_end}`}
        description={`Revisión ${week.calculation_revision} · versión de entradas ${week.source_input_version}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Badge tone={statusTone(week.status)}>{weekStatusLabel(week.status)}</Badge>
            {week.stale_at ? <Badge tone="warning">Revisión obsoleta</Badge> : null}
            {blockers.length > 0 ? <Badge tone="error">{blockers.length} días bloqueados</Badge> : null}
            {pendingAdjustments.length > 0 ? (
              <Badge tone="warning">{pendingAdjustments.length} ajustes pendientes</Badge>
            ) : null}
          </div>
        }
      />

      {week.stale_at ? (
        <div className="flex gap-3 rounded-lg border border-[var(--warning-border)] bg-[var(--warning-soft)] p-4 text-sm text-[var(--warning-strong)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">La revisión ya no representa las entradas actuales.</p>
            <p className="mt-1">{week.stale_reason ?? "Sincroniza y vuelve a calcular antes de aprobar."}</p>
          </div>
        </div>
      ) : null}

      <Card>
        <CardContent className="flex flex-wrap items-center gap-2 p-4">
          {week.status !== "closed" ? (
            <>
              <SyncButton weekId={week.id} />
              <CalculateButton weekId={week.id} />
            </>
          ) : null}
          {week.status === "reconciling" || week.status === "ready_for_approval" ? (
            <ApproveButton weekId={week.id} />
          ) : null}
          {week.status === "ready_for_approval" ? <CloseButton weekId={week.id} /> : null}
          {week.status === "closed" ? <ReopenButton weekId={week.id} /> : null}
          {week.status === "closed" ? (
            <Badge tone="neutral" className="ml-auto">
              <Lock className="mr-1 h-3 w-3" /> Snapshot inmutable
            </Badge>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Card><CardContent className="p-4"><p className="text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">Empleados</p><p className="mt-1 text-2xl font-semibold tabular-nums">{currentRevision?.employee_count ?? roster.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">Percepciones</p><p className="mt-1 text-2xl font-semibold tabular-nums">${(currentRevision?.gross_total ?? 0).toFixed(2)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">Deducciones</p><p className="mt-1 text-2xl font-semibold tabular-nums">${(currentRevision?.deductions_total ?? 0).toFixed(2)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">Neto</p><p className="mt-1 text-2xl font-semibold tabular-nums">${(currentRevision?.net_total ?? 0).toFixed(2)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">Bloqueadores</p><p className="mt-1 text-2xl font-semibold tabular-nums">{currentRevision?.blocker_count ?? blockers.length}</p></CardContent></Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Users className="h-4 w-4" /> Libro de empleados</CardTitle>
              <CardDescription>Resultados guardados de la revisión actual y desglose de cada día interpretado.</CardDescription>
            </CardHeader>
            <CardContent>
              {roster.length === 0 ? (
                <EmptyState title="Sin roster calculado" description="Sincroniza asistencia y calcula el periodo para generar el libro." />
              ) : (
                <div className="space-y-4">
                  {roster.map((employee) => {
                    const entries = entriesByEmployee.get(employee.id) ?? [];
                    const entriesByDate = new Map(entries.map((entry) => [entry.work_date, entry]));
                    const line = linesByEmployee.get(employee.id) ?? null;
                    const items = line
                      ? currentLineItems.filter((item) => item.payroll_line_id === line.id)
                      : [];
                    return (
                      <article key={employee.id} className="rounded-xl border border-[var(--border)] p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <Link href={`/admin/payroll/employees/${employee.id}`} className="font-semibold hover:text-[var(--primary)] hover:underline">{employee.full_name}</Link>
                            <p className="mt-0.5 text-xs text-[var(--muted-foreground)] tabular-nums">{employee.employee_code} · {employee.job_title ?? "Sin puesto"}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-lg font-semibold tabular-nums">${(line?.net_total ?? 0).toFixed(2)}</p>
                            <p className="text-xs text-[var(--muted-foreground)] tabular-nums">Bruto ${(line?.gross_total ?? 0).toFixed(2)} · Deducciones ${(line?.deductions_total ?? 0).toFixed(2)}</p>
                          </div>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-7">
                          {periodDates.map((date) => {
                            const entry = entriesByDate.get(date);
                            return (
                              <div key={date} className={`rounded-lg border p-2 ${entry ? "border-[var(--border)]" : "border-dashed border-[var(--border)] opacity-60"}`}>
                                <p className="text-[10px] font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
                                  {new Date(`${date}T12:00:00Z`).toLocaleDateString("es-MX", { weekday: "short", timeZone: "UTC" })}
                                </p>
                                <p className="mt-1 text-xs font-medium tabular-nums">{date.slice(5)}</p>
                                <div className="mt-2">
                                  {entry ? <Badge tone={dayStatusTone(entry.day_status)}>{dayStatusLabel(entry.day_status)}</Badge> : <span className="text-[10px] text-[var(--muted-foreground)]">Sin entrada</span>}
                                </div>
                                <p className="mt-2 text-xs tabular-nums text-[var(--muted-foreground)]">{entry ? `${entry.worked_hours.toFixed(2)} h` : "—"}</p>
                              </div>
                            );
                          })}
                        </div>

                        {items.length > 0 ? (
                          <details className="mt-4 rounded-lg border border-[var(--border)]">
                            <summary className="cursor-pointer px-3 py-2 text-sm font-medium">Conceptos calculados ({items.length})</summary>
                            <div className="overflow-x-auto border-t border-[var(--border)]">
                              <table className="w-full text-xs">
                                <thead><tr className="bg-[var(--muted)] text-left"><th className="px-3 py-2">Concepto</th><th className="px-3 py-2">Cantidad</th><th className="px-3 py-2">Tasa</th><th className="px-3 py-2 text-right">Importe</th></tr></thead>
                                <tbody>{items.map((item) => <tr key={item.id} className="border-t border-[var(--border)]"><td className="px-3 py-2">{item.description}</td><td className="px-3 py-2 tabular-nums">{item.quantity.toFixed(4)}</td><td className="px-3 py-2 tabular-nums">{item.rate.toFixed(4)}</td><td className="px-3 py-2 text-right tabular-nums">${item.amount.toFixed(2)}</td></tr>)}</tbody>
                              </table>
                            </div>
                          </details>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><ClipboardCheck className="h-4 w-4" /> Reconciliación estructural</CardTitle>
              <CardDescription>Compara conceptos, líneas y totales guardados. No sustituye la validación contable ni la aprobación del responsable de nómina.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-5">
                {currentRevision?.blockers.length ? (
                  <section>
                    <h3 className="text-sm font-semibold text-[var(--destructive-strong)]">
                      Bloqueadores persistidos ({currentRevision.blockers.length})
                    </h3>
                    <ul className="mt-2 space-y-2">
                      {currentRevision.blockers.map((blocker, index) => (
                        <li key={`${blocker.code}-${index}`} className="rounded-lg border border-[var(--destructive-border)] bg-[var(--destructive-soft)] p-3 text-sm">
                          <p className="font-medium">{blocker.code}</p>
                          <p className="mt-1 text-[var(--muted-foreground)]">{blocker.message}</p>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}

                {currentRevision?.warnings.length ? (
                  <section>
                    <h3 className="text-sm font-semibold">Advertencias persistidas ({currentRevision.warnings.length})</h3>
                    <ul className="mt-2 space-y-2">
                      {currentRevision.warnings.map((warning, index) => (
                        <li key={`${warning.code}-${index}`} className="rounded-lg border border-[var(--warning-border)] bg-[var(--warning-soft)] p-3 text-sm">
                          <p className="font-medium">{warning.code}</p>
                          <p className="mt-1 text-[var(--muted-foreground)]">{warning.message}</p>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}

                {currentRevision?.reconciliation ? (
                  <section>
                    <h3 className="text-sm font-semibold">Resultado persistido</h3>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Badge tone={currentRevision.reconciliation.varianceCount > 0 ? "error" : "success"}>
                        {currentRevision.reconciliation.varianceCount > 0
                          ? `${currentRevision.reconciliation.varianceCount} diferencias`
                          : "Sin diferencias"}
                      </Badge>
                      <Badge tone="neutral">{currentRevision.reconciliation.matchCount} verificaciones coinciden</Badge>
                      <Badge tone="neutral">Variación ${currentRevision.reconciliation.totalVariance}</Badge>
                    </div>
                  </section>
                ) : null}

                {!reconciliation ? (
                  <p className="text-sm text-[var(--muted-foreground)]">Calcula una revisión para ejecutar la reconciliación.</p>
                ) : (
                  <section>
                    <h3 className="text-sm font-semibold">Verificación estructural actual</h3>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Badge tone={reconciliation.hasVariances ? "error" : "success"}>{reconciliation.hasVariances ? `${reconciliation.varianceCount} diferencias` : "Sin diferencias"}</Badge>
                      <Badge tone="neutral">{reconciliation.matchCount} verificaciones coinciden</Badge>
                      <Badge tone="neutral">Variación ${reconciliation.totalVariance}</Badge>
                    </div>
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead><tr className="border-b border-[var(--border)] text-left"><th className="px-2 py-2">Ámbito</th><th className="px-2 py-2">Concepto</th><th className="px-2 py-2 text-right">Calculado</th><th className="px-2 py-2 text-right">Esperado</th><th className="px-2 py-2 text-right">Variación</th></tr></thead>
                        <tbody>{reconciliation.checks.map((check, index) => <tr key={`${check.scope}-${check.employeeHrId ?? "week"}-${check.label}-${index}`} className="border-b border-[var(--border)]"><td className="px-2 py-2">{check.scope === "line" ? "Línea" : "Revisión"}</td><td className="px-2 py-2">{check.label}</td><td className="px-2 py-2 text-right tabular-nums">${check.calculatedAmount}</td><td className="px-2 py-2 text-right tabular-nums">${check.expectedAmount}</td><td className="px-2 py-2 text-right tabular-nums">{check.status === "match" ? <Badge tone="success">Sin diferencia</Badge> : <span className="text-[var(--destructive-strong)]">${check.variance}</span>}</td></tr>)}</tbody>
                      </table>
                    </div>
                  </section>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Ajustes monetarios</CardTitle>
              <CardDescription>Los ajustes pendientes bloquean la aprobación. Ningún creador puede aprobar su propio ajuste.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {adjustments.length > 0 ? (
                <PayrollAdjustmentReview adjustments={adjustments} actorId={profile.id} canVoid={profile.role === "admin"} />
              ) : (
                <p className="text-sm text-[var(--muted-foreground)]">No hay ajustes monetarios en este periodo.</p>
              )}
              {week.status !== "closed" ? (
                <details className="rounded-lg border border-[var(--border)] p-4">
                  <summary className="cursor-pointer text-sm font-medium">Crear ajuste pendiente</summary>
                  <div className="mt-4"><PayrollAdjustmentCreateForm payrollWeekId={week.id} employees={employees} /></div>
                </details>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><AlertTriangle className="h-4 w-4" /> Días por resolver</CardTitle><CardDescription>Una resolución manual deja la revisión obsoleta y exige un nuevo cálculo.</CardDescription></CardHeader>
            <CardContent>
              {blockers.length === 0 ? (
                <div className="flex items-center gap-2 text-sm text-[var(--success-strong)]"><CheckCircle2 className="h-4 w-4" /> No hay días bloqueados.</div>
              ) : (
                <div className="space-y-4">
                  {blockers.map((entry) => {
                    const employee = employeeMap.get(entry.employee_hr_id);
                    return (
                      <div key={entry.id} className="rounded-lg border border-[var(--warning-border)] p-3">
                        <div className="flex items-start justify-between gap-3">
                          <div><p className="text-sm font-semibold">{employee?.full_name ?? "Empleado"}</p><p className="text-xs tabular-nums text-[var(--muted-foreground)]">{entry.work_date}</p></div>
                          <Badge tone={dayStatusTone(entry.day_status)}>{dayStatusLabel(entry.day_status)}</Badge>
                        </div>
                        {entry.notes ? <p className="mt-2 text-xs text-[var(--muted-foreground)]">{entry.notes}</p> : null}
                        {week.status !== "closed" ? <div className="mt-3"><ManualDayResolutionForm payrollWeekId={week.id} employeeHrId={entry.employee_hr_id} workDate={entry.work_date} /></div> : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Parámetros y procedencia</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div><p className="text-xs text-[var(--muted-foreground)]">Versión de parámetros</p><p className="mt-1 font-medium">{parameter ? `${parameter.scope} · v${parameter.version}` : "No resuelta"}</p></div>
              <div><p className="text-xs text-[var(--muted-foreground)]">Checksum</p><p className="mt-1 break-all font-mono text-[11px]">{parameter?.checksum || "—"}</p></div>
              <div><p className="text-xs text-[var(--muted-foreground)]">Motor</p><p className="mt-1 font-medium tabular-nums">{week.calculation_engine_version ?? "—"}</p></div>
              <div><p className="text-xs text-[var(--muted-foreground)]">Hash de entradas</p><p className="mt-1 break-all font-mono text-[11px]">{currentRevision?.input_hash ?? "—"}</p></div>
              <div>
                <p className="text-xs text-[var(--muted-foreground)]">Resumen de entradas</p>
                {currentRevision?.input_summary ? (
                  <dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1 text-xs tabular-nums">
                    <dt className="text-[var(--muted-foreground)]">Empleados</dt><dd className="text-right font-medium">{currentRevision.input_summary.employeeCount}</dd>
                    <dt className="text-[var(--muted-foreground)]">Días</dt><dd className="text-right font-medium">{currentRevision.input_summary.dayCount}</dd>
                    <dt className="text-[var(--muted-foreground)]">Versión</dt><dd className="text-right font-medium">{currentRevision.input_summary.sourceInputVersion}</dd>
                  </dl>
                ) : (
                  <p className="mt-1 text-xs text-[var(--muted-foreground)]">No disponible</p>
                )}
              </div>
              {parameter?.configuration && typeof parameter.configuration === "object" && !Array.isArray(parameter.configuration) && "provisional" in parameter.configuration && parameter.configuration.provisional ? (
                <Badge tone="warning">Conjunto de reglas provisional</Badge>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><History className="h-4 w-4" /> Historial de revisiones</CardTitle></CardHeader>
            <CardContent>
              {workspace.revisions.length === 0 ? (
                <p className="text-sm text-[var(--muted-foreground)]">Sin revisiones guardadas.</p>
              ) : (
                <ul className="space-y-3">
                  {workspace.revisions.map((revision) => (
                    <li key={revision.id} className="rounded-lg border border-[var(--border)] p-3">
                      <div className="flex items-center justify-between gap-3"><span className="text-sm font-semibold">Revisión {revision.calculation_revision}</span><Badge tone={revision.status === "approved" || revision.status === "closed" ? "success" : "neutral"}>{revision.status}</Badge></div>
                      <p className="mt-1 text-xs text-[var(--muted-foreground)] tabular-nums">{formatDateTime(revision.calculated_at)} · {revision.employee_count} empleados</p>
                      <p className="mt-1 text-sm font-semibold tabular-nums">${revision.net_total.toFixed(2)}</p>
                    </li>
                  ))}
                </ul>
              )}
              {approvedSnapshot ? (
                <div className="mt-4 rounded-lg border border-[var(--border)] p-3">
                  <p className="flex items-center gap-2 text-sm font-semibold"><Lock className="h-4 w-4" /> Snapshot inmutable</p>
                  <p className="mt-1 break-all font-mono text-[10px] text-[var(--muted-foreground)]">sha256:{approvedSnapshot.snapshot_checksum}</p>
                  <p className="mt-1 text-xs text-[var(--muted-foreground)]">{formatDateTime(approvedSnapshot.closed_at)}</p>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted-foreground)]">
        <CalendarDays className="h-3.5 w-3.5" /> Periodo {week.period_start} a {week.period_end}
        <RefreshCw className="ml-2 h-3.5 w-3.5" /> Entradas version {week.source_input_version}
        <Wallet className="ml-2 h-3.5 w-3.5" /> {week.parameter_version_id ? "Parámetros vinculados" : "Parámetros pendientes"}
      </div>
    </div>
  );
}
