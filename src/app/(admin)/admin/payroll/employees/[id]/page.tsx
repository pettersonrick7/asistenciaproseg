import Link from "next/link";
import { ArrowLeft, CalendarDays, CircleUserRound, CreditCard, MapPin, ShieldCheck } from "lucide-react";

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
import { listJobPositions } from "@/features/payroll/infrastructure/job-position-repository";
import { getEmployeeDetail } from "@/features/payroll/infrastructure/employee-detail-repository";
import { EmployeeHrEditForm, EmployeeTermForm } from "@/app/(admin)/admin/payroll/employees/[id]/employee-detail-forms";
import { EmployeeAccessActions } from "@/app/(admin)/admin/payroll/employees/[id]/employee-access-actions";

const tabs = [
  { id: "resumen", label: "Resumen" },
  { id: "laborales", label: "Datos laborales" },
  { id: "operacion", label: "Operación" },
  { id: "asistencia", label: "Asistencia" },
  { id: "nomina", label: "Nómina" },
  { id: "acceso", label: "Acceso e historial" },
];

function statusTone(status: string): "success" | "neutral" | "warning" {
  if (status === "active") return "success";
  if (status === "inactive") return "warning";
  return "neutral";
}

function formatDateTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("es-MX", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Hermosillo",
  });
}

export default async function EmployeePayrollDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { profile } = await requireRole(ADMIN_ROLES);
  const { id } = await params;
  const query = await searchParams;
  const activeTab = tabs.some((tab) => tab.id === query.tab) ? query.tab! : "resumen";
  const [detail, positions] = await Promise.all([
    getEmployeeDetail(id),
    listJobPositions(true),
  ]);

  if (!detail) {
    return (
      <div className="space-y-6">
        <PageHeader title="Empleado" description="No encontrado." />
        <EmptyState title="Empleado no encontrado" description="El registro HR no existe o no está disponible." />
      </div>
    );
  }

  const { employee } = detail;
  const checklist = [
    { label: "Perfil de acceso", ready: Boolean(detail.profile), href: `/admin/payroll/employees/${employee.id}?tab=acceso` },
    { label: "Puesto", ready: Boolean(employee.position_id), href: "/admin/payroll/positions" },
    { label: "Salario configurado", ready: employee.weekly_salary > 0, href: `/admin/payroll/employees/${employee.id}?tab=laborales` },
    { label: "Estación", ready: detail.sites.length > 0, href: "/admin/assignments" },
    { label: "Horario", ready: detail.schedules.length > 0, href: "/admin/schedules" },
    { label: "Dispositivo", ready: detail.devices.some((device) => !device.revoked_at), href: `/admin/payroll/employees/${employee.id}?tab=acceso` },
  ];

  return (
    <div className="space-y-6">
      <Link href="/admin/payroll/employees" className="inline-flex items-center gap-1 text-sm text-[var(--muted-foreground)] hover:text-[var(--foreground)]">
        <ArrowLeft className="h-4 w-4" /> Volver a empleados
      </Link>
      <PageHeader
        title={employee.full_name}
        description={`${employee.employee_code} · ${employee.job_title ?? "Sin puesto"}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Badge tone={statusTone(employee.employment_status)}>
              {employee.employment_status === "active" ? "Laboral activo" : employee.employment_status === "inactive" ? "Laboral inactivo" : "Terminado"}
            </Badge>
            <Badge tone={detail.profile?.active ? "success" : "warning"}>
              {detail.profile?.active ? "Acceso activo" : "Acceso inactivo"}
            </Badge>
          </div>
        }
      />

      <nav className="flex flex-wrap gap-1 border-b border-[var(--border)]" aria-label="Secciones del empleado">
        {tabs.map((tab) => (
          <Link
            key={tab.id}
            href={`/admin/payroll/employees/${employee.id}?tab=${tab.id}`}
            className={`border-b-2 px-3 py-2 text-sm font-medium ${activeTab === tab.id ? "border-[var(--primary)] text-[var(--primary)]" : "border-transparent text-[var(--muted-foreground)] hover:text-[var(--foreground)]"}`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {activeTab === "resumen" ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <Card>
            <CardHeader>
              <CardTitle>Configuración del expediente</CardTitle>
              <CardDescription>Cada requisito pendiente debe resolverse antes de operar y cerrar nómina.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="grid gap-3 sm:grid-cols-2">
                {checklist.map((item) => (
                  <li key={item.label} className="flex items-center justify-between rounded-lg border border-[var(--border)] p-3">
                    <span className="text-sm">{item.label}</span>
                    <Link href={item.href} className="text-xs font-medium text-[var(--primary)] hover:underline">
                      {item.ready ? "Revisar" : "Configurar"}
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Identidad</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center gap-2"><CircleUserRound className="h-4 w-4 text-[var(--muted-foreground)]" /><span>{employee.full_name}</span></div>
              <div className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-[var(--muted-foreground)]" /><span>Contratación: {employee.hire_date}</span></div>
              <div className="flex items-center gap-2"><CreditCard className="h-4 w-4 text-[var(--muted-foreground)]" /><span className="tabular-nums">Salario: ${employee.weekly_salary.toFixed(2)}</span></div>
              <div className="flex items-center gap-2"><MapPin className="h-4 w-4 text-[var(--muted-foreground)]" /><span>{detail.sites.length} estación(es) asignada(s)</span></div>
              <div className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-[var(--muted-foreground)]" /><span>{detail.devices.length} dispositivo(s) registrado(s)</span></div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {activeTab === "laborales" ? (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Condiciones laborales actuales</CardTitle>
              <CardDescription>El registro actual se actualiza con control de versión. Las condiciones históricas se conservan en términos con vigencia.</CardDescription>
            </CardHeader>
            <CardContent>
              <EmployeeHrEditForm
                employee={employee}
                positions={positions}
                canSeeSensitive={profile.role === "admin"}
                sensitive={detail.sensitive}
              />
            </CardContent>
          </Card>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
            <Card>
              <CardHeader><CardTitle>Historial de condiciones</CardTitle></CardHeader>
              <CardContent>
                {detail.terms.length === 0 ? (
                  <EmptyState title="Sin historial" description="Registra una vigencia para conservar los cambios laborales." />
                ) : (
                  <ul className="divide-y divide-[var(--border)]">
                    {detail.terms.map((term) => (
                      <li key={term.id} className="py-3 text-sm">
                        <div className="flex justify-between gap-3">
                          <span className="font-medium">{term.effective_from} — {term.effective_to ?? "Sin fin"}</span>
                          <span className="tabular-nums">${term.weekly_salary.toFixed(2)}</span>
                        </div>
                        <p className="mt-1 text-xs text-[var(--muted-foreground)]">{term.salary_basis} · {term.job_title ?? "Sin puesto"}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
            <Card className="h-fit">
              <CardHeader><CardTitle>Nueva vigencia</CardTitle></CardHeader>
              <CardContent><EmployeeTermForm employeeHrId={employee.id} positions={positions} /></CardContent>
            </Card>
          </div>
        </div>
      ) : null}

      {activeTab === "operacion" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Estaciones</CardTitle><CardDescription>La asignación de estación es independiente del horario.</CardDescription></CardHeader>
            <CardContent>
              {detail.sites.length === 0 ? <p className="text-sm text-[var(--muted-foreground)]">Sin estaciones asignadas.</p> : (
                <ul className="space-y-2">{detail.sites.map((site) => <li key={site.site_id} className="text-sm">{site.site?.name ?? "Estación"}</li>)}</ul>
              )}
              <Link href="/admin/assignments" className="mt-4 inline-block text-sm font-medium text-[var(--primary)] hover:underline">Administrar asignaciones</Link>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Horario recurrente</CardTitle></CardHeader>
            <CardContent>
              {detail.schedules.length === 0 ? <p className="text-sm text-[var(--muted-foreground)]">Sin horario recurrente.</p> : (
                <ul className="space-y-2">{detail.schedules.map((schedule) => <li key={schedule.id} className="text-sm tabular-nums">Día {schedule.weekday}: {schedule.start_time.slice(0, 5)}–{schedule.end_time.slice(0, 5)}</li>)}</ul>
              )}
              <Link href="/admin/schedules" className="mt-4 inline-block text-sm font-medium text-[var(--primary)] hover:underline">Administrar horarios</Link>
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Excepciones recientes</CardTitle></CardHeader>
            <CardContent>
              {detail.exceptions.length === 0 ? <p className="text-sm text-[var(--muted-foreground)]">Sin excepciones.</p> : (
                <ul className="divide-y divide-[var(--border)]">{detail.exceptions.map((exception) => <li key={exception.id} className="py-3 text-sm"><span className="tabular-nums">{exception.work_date}</span> · {exception.kind} · {exception.reason ?? "Sin motivo"}</li>)}</ul>
              )}
              <Link href="/admin/schedule-exceptions" className="mt-4 inline-block text-sm font-medium text-[var(--primary)] hover:underline">Administrar excepciones</Link>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {activeTab === "asistencia" ? (
        <Card>
          <CardHeader><CardTitle>Historial de asistencia</CardTitle><CardDescription>Eventos inmutables aceptados y rechazados; la nómina solo guarda su interpretación.</CardDescription></CardHeader>
          <CardContent>
            {detail.attendance.length === 0 ? <EmptyState title="Sin eventos" description="No hay registros de asistencia para este empleado." /> : (
              <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-[var(--border)]"><th className="px-3 py-2 text-left">Fecha</th><th className="px-3 py-2 text-left">Tipo</th><th className="px-3 py-2 text-left">Resultado</th><th className="px-3 py-2 text-left">Hora servidor</th><th className="px-3 py-2 text-left">Detalle</th></tr></thead><tbody>{detail.attendance.map((event) => <tr key={event.id} className="border-b border-[var(--border)]"><td className="px-3 py-2 tabular-nums">{event.work_date}</td><td className="px-3 py-2">{event.kind === "in" ? "Entrada" : "Salida"}</td><td className="px-3 py-2"><Badge tone={event.result === "accepted" ? "success" : "warning"}>{event.result === "accepted" ? "Aceptado" : "Rechazado"}</Badge></td><td className="px-3 py-2 tabular-nums">{formatDateTime(event.server_time)}</td><td className="px-3 py-2 text-xs text-[var(--muted-foreground)]">{event.reason ?? "—"}</td></tr>)}</tbody></table></div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {activeTab === "nomina" ? (
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Periodos elegibles</CardTitle></CardHeader>
            <CardContent>
              {detail.payrollWeeks.length === 0 ? <p className="text-sm text-[var(--muted-foreground)]">Sin periodos.</p> : <ul className="divide-y divide-[var(--border)]">{detail.payrollWeeks.map((week) => <li key={week.id} className="flex items-center justify-between py-3 text-sm"><span className="tabular-nums">{week.period_start} — {week.period_end}</span><Link href={`/admin/payroll/weeks/${week.id}`} className="font-medium text-[var(--primary)] hover:underline">Ver periodo</Link></li>)}</ul>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Líneas de nómina</CardTitle></CardHeader>
            <CardContent>
              {detail.payrollLines.length === 0 ? <p className="text-sm text-[var(--muted-foreground)]">Sin líneas calculadas.</p> : <ul className="divide-y divide-[var(--border)]">{detail.payrollLines.map((line) => <li key={line.id} className="flex items-center justify-between py-3 text-sm"><span>Revisión {line.calculation_revision} · {line.validation_status}</span><span className="tabular-nums">${line.net_total.toFixed(2)}</span></li>)}</ul>}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {activeTab === "acceso" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Acceso vinculado</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p><span className="text-[var(--muted-foreground)]">Cuenta:</span> {detail.profile ? "Vinculada" : "Sin cuenta"}</p>
              <p><span className="text-[var(--muted-foreground)]">Rol:</span> {detail.profile?.role ?? "—"}</p>
              <p><span className="text-[var(--muted-foreground)]">Estado:</span> {detail.profile?.active ? "Activo" : "Inactivo"}</p>
              <p><span className="text-[var(--muted-foreground)]">Cambio de contraseña:</span> {detail.profile?.must_change_password ? "Pendiente" : "Completado"}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Acceso y dispositivos</CardTitle><CardDescription>Las credenciales temporales se muestran una sola vez; el historial conserva el actor y la fecha.</CardDescription></CardHeader>
            <CardContent>
              <EmployeeAccessActions
                employeeHrId={employee.id}
                profileId={detail.profile?.id ?? null}
                profileActive={detail.profile?.active ?? false}
                devices={detail.devices}
              />
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Auditoría</CardTitle></CardHeader>
            <CardContent>
              {detail.audit.length === 0 ? <p className="text-sm text-[var(--muted-foreground)]">Sin eventos.</p> : <ul className="divide-y divide-[var(--border)]">{detail.audit.map((log) => <li key={log.id} className="py-3 text-sm"><div className="flex justify-between gap-4"><span className="font-medium">{log.action}</span><span className="text-xs text-[var(--muted-foreground)]">{formatDateTime(log.created_at)}</span></div><p className="mt-1 text-xs text-[var(--muted-foreground)]">Actor: {log.actor_id ?? "sistema"}</p></li>)}</ul>}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
