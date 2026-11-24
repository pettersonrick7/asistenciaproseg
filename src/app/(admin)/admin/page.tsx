import Link from "next/link";
import {
  Activity,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock3,
  FileWarning,
  Radio,
  TriangleAlert,
  Users,
  WalletCards,
} from "lucide-react";

import { PageHeader } from "@/components/shell/page-header";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  getDashboardSnapshot,
  type DashboardShiftStatus,
} from "@/features/dashboard/dashboard-data";
import { requireRole } from "@/lib/auth/guards";
import { ADMIN_ROLES, ROLE_LABELS } from "@/lib/auth/permissions";
import { formatDateTime } from "@/lib/utils";
import type { PayrollWeekStatus } from "@/types/database";

export const dynamic = "force-dynamic";

const SHIFT_STATUS: Record<
  DashboardShiftStatus,
  { label: string; tone: BadgeTone }
> = {
  completed: { label: "Jornada completa", tone: "success" },
  late_completed: { label: "Cerrada con retardo", tone: "warning" },
  in_progress: { label: "En turno", tone: "info" },
  late_in_progress: { label: "En turno · retardo", tone: "warning" },
  pending: { label: "Pendiente de entrada", tone: "neutral" },
  rejected: { label: "Revisión requerida", tone: "error" },
  absence: { label: "Ausencia por confirmar", tone: "error" },
  confirmed_absence: { label: "Falta confirmada", tone: "error" },
  justified: { label: "Ausencia justificada", tone: "info" },
  holiday: { label: "Feriado", tone: "neutral" },
};

const PAYROLL_STATUS: Record<
  PayrollWeekStatus,
  { label: string; tone: BadgeTone }
> = {
  draft: { label: "Borrador", tone: "neutral" },
  capturing: { label: "Capturando asistencia", tone: "info" },
  calculating: { label: "Calculando", tone: "warning" },
  reconciling: { label: "En conciliación", tone: "info" },
  ready_for_approval: { label: "Listo para aprobar", tone: "success" },
  closed: { label: "Cerrado", tone: "neutral" },
};

function formatOperationalDate(date: string): string {
  const value = new Intl.DateTimeFormat("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00.000Z`));

  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatClockTime(value: string | null): string {
  if (!value) {
    return "—";
  }

  return new Intl.DateTimeFormat("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Hermosillo",
  }).format(new Date(value));
}

export default async function AdminHomePage() {
  const { profile } = await requireRole(ADMIN_ROLES);
  const snapshot = await getDashboardSnapshot();
  const totalLateMinutes = snapshot.shifts.reduce(
    (total, shift) => total + shift.lateMinutes,
    0,
  );

  const kpis = [
    {
      label: "Personal activo",
      value: snapshot.kpis.activeEmployees,
      hint: `${snapshot.kpis.scheduledShifts} turnos configurados`,
      icon: Users,
    },
    {
      label: "Entradas registradas",
      value: snapshot.kpis.clockedIn,
      hint: `de ${snapshot.kpis.scheduledShifts} turnos del día`,
      icon: Clock3,
    },
    {
      label: "Jornadas cerradas",
      value: snapshot.kpis.completedShifts,
      hint: "con entrada y salida aceptadas",
      icon: CheckCircle2,
    },
    {
      label: "Retardos",
      value: snapshot.kpis.lateShifts,
      hint: `${totalLateMinutes} min acumulados`,
      icon: TriangleAlert,
    },
    {
      label: "Ausencias pendientes",
      value: snapshot.kpis.pendingAbsences,
      hint: "requieren confirmación",
      icon: FileWarning,
    },
    {
      label: "Bloqueos de nómina",
      value: snapshot.kpis.payrollBlockers,
      hint: "entradas pendientes de revisión",
      icon: WalletCards,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Panel operativo"
        description={`${ROLE_LABELS[profile.role]} · ${profile.full_name} · ${formatOperationalDate(snapshot.date)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="success">
              <Radio className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Datos en vivo
            </Badge>
            <Link
              href={`/admin/attendance?date=${snapshot.date}`}
              className={buttonStyles({ variant: "secondary", size: "sm" })}
            >
              Ver asistencia
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        }
      />

      {snapshot.warnings.length > 0 ? (
        <div className="flex items-start gap-3 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] px-4 py-3 text-sm text-[var(--warning-strong)]">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-medium">Datos operativos incompletos</p>
            <p className="mt-0.5 text-xs">
              No se pudieron cargar: {snapshot.warnings.join(", ")}.
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;

          return (
            <Card key={kpi.label}>
              <CardContent className="p-5">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
                    {kpi.label}
                  </p>
                  <Icon
                    className="h-4 w-4 text-[var(--muted-foreground)]"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-[var(--foreground)]">
                  {kpi.value}
                </p>
                <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                  {kpi.hint}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(19rem,0.75fr)]">
        <Card className="min-w-0">
          <CardHeader className="border-b border-[var(--border)]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle>Turnos de hoy</CardTitle>
                <CardDescription>
                  {snapshot.holidayName
                    ? `Feriado: ${snapshot.holidayName}. No se requieren checadas ordinarias.`
                    : "Entradas, salidas e incidencias de la jornada operativa."}
                </CardDescription>
              </div>
              <Badge tone="neutral">{snapshot.shifts.length} turnos</Badge>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {snapshot.shifts.length === 0 ? (
              <EmptyState
                icon={CalendarClock}
                title="Sin turnos operativos"
                description="No hay horarios ni ajustes aplicables para la fecha de hoy."
                className="m-4 min-h-56 border-0"
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--muted)]/60">
                      <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
                        Empleado
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
                        Turno
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
                        Estación
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
                        Entrada
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
                        Salida
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
                        Estado
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {snapshot.shifts.map((shift) => {
                      const status = SHIFT_STATUS[shift.status];

                      return (
                        <tr
                          key={shift.employeeId}
                          className="border-b border-[var(--border)] last:border-b-0 hover:bg-[var(--muted)]/35"
                        >
                          <td className="px-4 py-3 align-top">
                            <p className="font-medium">{shift.employeeName}</p>
                            {shift.source === "override" ? (
                              <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                                Ajuste de horario del día
                              </p>
                            ) : null}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 align-top font-mono text-xs tabular-nums">
                            {shift.startTime.slice(0, 5)} – {shift.endTime.slice(0, 5)}
                          </td>
                          <td className="max-w-48 px-4 py-3 align-top text-xs">
                            {shift.siteNames.length > 0
                              ? shift.siteNames.join(" · ")
                              : "Sin estación"}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 align-top font-mono text-xs tabular-nums">
                            {formatClockTime(shift.clockIn)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 align-top font-mono text-xs tabular-nums">
                            {formatClockTime(shift.clockOut)}
                          </td>
                          <td className="px-4 py-3 align-top">
                            <Badge tone={status.tone}>{status.label}</Badge>
                            {shift.lateMinutes > 0 ? (
                              <p className="mt-1 text-xs tabular-nums text-[var(--warning-strong)]">
                                {shift.lateMinutes} min de retardo
                              </p>
                            ) : null}
                            {shift.rejectedCount > 0 ? (
                              <p className="mt-1 text-xs tabular-nums text-[var(--destructive-strong)]">
                                {shift.rejectedCount} intento
                                {shift.rejectedCount === 1 ? "" : "s"} rechazado
                                {shift.rejectedCount === 1 ? "" : "s"}
                              </p>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader className="border-b border-[var(--border)]">
              <CardTitle>Cola de acciones</CardTitle>
              <CardDescription>
                Pendencias priorizadas de asistencia y nómina.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4">
              {snapshot.actions.length === 0 ? (
                <EmptyState
                  icon={CheckCircle2}
                  title="Sin acciones pendientes"
                  description="No hay incidencias abiertas en las fuentes operativas consultadas."
                  className="min-h-56 border-0 px-3"
                />
              ) : (
                <ul className="space-y-2">
                  {snapshot.actions.map((action) => (
                    <li key={action.id}>
                      <Link
                        href={action.href}
                        className="flex items-start gap-3 rounded-xl border border-[var(--border)] p-3 transition-colors hover:border-[var(--muted-foreground)]/40 hover:bg-[var(--muted)]/60"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-3">
                            <p className="text-sm font-semibold">{action.title}</p>
                            <Badge tone={action.tone} className="tabular-nums">
                              {action.count}
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs leading-5 text-[var(--muted-foreground)]">
                            {action.description}
                          </p>
                        </div>
                        <ArrowRight
                          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--muted-foreground)]"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-[var(--border)]">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <CardTitle>Periodo de nómina</CardTitle>
                  <CardDescription>Estado operativo, sin importes calculados.</CardDescription>
                </div>
                <Activity className="h-4 w-4 text-[var(--muted-foreground)]" aria-hidden="true" />
              </div>
            </CardHeader>
            <CardContent className="space-y-4 p-4">
              {snapshot.payrollPeriod ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={PAYROLL_STATUS[snapshot.payrollPeriod.status].tone}>
                      {PAYROLL_STATUS[snapshot.payrollPeriod.status].label}
                    </Badge>
                    {snapshot.payrollPeriod.staleAt ? (
                      <Badge tone="warning">Desactualizado</Badge>
                    ) : null}
                  </div>
                  <p className="font-mono text-sm tabular-nums">
                    {snapshot.payrollPeriod.periodStart} — {snapshot.payrollPeriod.periodEnd}
                  </p>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Última lectura: {formatDateTime(snapshot.generatedAt)}
                  </p>
                  <Link
                    href={`/admin/payroll/weeks/${snapshot.payrollPeriod.id}`}
                    className={buttonStyles({ variant: "secondary", size: "sm" })}
                  >
                    Abrir periodo
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </>
              ) : (
                <p className="text-sm text-[var(--muted-foreground)]">
                  No hay periodos de nómina registrados.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
