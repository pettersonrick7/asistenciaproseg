
import { AlertCircle, CalendarClock, Users } from "lucide-react";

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
import { ScheduleExceptionDeleteForm } from "@/features/schedule-exceptions/schedule-exception-delete-form";
import { ScheduleExceptionForm } from "@/features/schedule-exceptions/schedule-exception-form";
import { requireRole } from "@/lib/auth/guards";
import { ADMIN_ROLES } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDateInputValue } from "@/lib/utils";

export default async function ScheduleExceptionsPage() {
  await requireRole(ADMIN_ROLES);
  const supabase = await createClient();
  const today = formatDateInputValue(new Date());

  const [employeesResult, sitesResult, assignmentsResult, exceptionsResult] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name")
        .eq("role", "employee")
        .eq("active", true)
        .order("full_name"),
      supabase
        .from("work_sites")
        .select("id, name")
        .eq("active", true)
        .order("name"),
      supabase.from("employee_sites").select("employee_id, site_id"),
      supabase
        .from("schedule_exceptions")
        .select("*")
        .order("work_date", { ascending: false })
        .limit(100),
    ]);

  const employees = employeesResult.data ?? [];
  const sites = sitesResult.data ?? [];
  const assignments = assignmentsResult.data ?? [];
  const exceptions = exceptionsResult.data ?? [];
  const employeeNames = new Map(
    employees.map((employee) => [employee.id, employee.full_name]),
  );
  const siteNames = new Map(sites.map((site) => [site.id, site.name]));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Excepciones por fecha"
        description="Descansos y cambios de turno para una fecha específica. Tienen prioridad sobre el horario recurrente."
        actions={<Badge tone="neutral">{exceptions.length} registradas</Badge>}
      />

      {employeesResult.error || exceptionsResult.error ? (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--destructive)]/30 bg-[var(--destructive)]/10 p-3 text-xs text-[var(--destructive)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>No se pudieron cargar las excepciones. Recarga la página.</span>
        </div>
      ) : null}

      {employees.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No hay empleados activos"
          description="Crea una cuenta de empleado antes de configurar excepciones."
          action={{
            label: "Ir a empleados",
            href: "/admin/employees",
          }}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <Card className="order-2 lg:order-1">
            <CardHeader>
              <CardTitle>Excepciones registradas</CardTitle>
              <CardDescription>
                Un día de descanso anula el turno recurrente. Un cambio de turno
                reemplaza estación y horario solo para esa fecha.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {exceptions.length === 0 ? (
                <EmptyState
                  icon={CalendarClock}
                  title="Sin excepciones registradas"
                  description="Todavía no hay excepciones. Crea una con el formulario."
                />
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {exceptions.map((exception) => (
                    <li key={exception.id} className="py-4 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold">
                              {employeeNames.get(exception.employee_id) ??
                                "Empleado"}
                            </p>
                            <Badge
                              tone={
                                exception.kind === "day_off"
                                  ? "neutral"
                                  : "info"
                              }
                            >
                              {exception.kind === "day_off"
                                ? "Descanso"
                                : "Cambio de turno"}
                            </Badge>
                          </div>
                          <p className="font-mono text-xs text-[var(--muted-foreground)]">
                            {formatDate(exception.work_date)}
                            {exception.kind === "override"
                              ? ` · ${siteNames.get(exception.site_id ?? "") ?? "Estación"} · ${exception.start_time?.slice(0, 5)} – ${exception.end_time?.slice(0, 5)} · tolerancia ${exception.grace_minutes} min`
                              : ""}
                          </p>
                          {exception.reason ? (
                            <p className="text-xs leading-5 text-[var(--muted-foreground)]">
                              {exception.reason}
                            </p>
                          ) : null}
                        </div>
                        <ScheduleExceptionDeleteForm
                          exceptionId={exception.id}
                        />
                      </div>

                      <details className="mt-3">
                        <summary className="cursor-pointer text-xs font-semibold text-[var(--primary)] hover:underline">
                          Editar excepción
                        </summary>
                        <div className="mt-3">
                          <ScheduleExceptionForm
                            mode="edit"
                            exception={exception}
                            employees={employees}
                            sites={sites}
                            assignments={assignments}
                            today={today}
                          />
                        </div>
                      </details>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="order-1 lg:order-2 h-fit">
            <CardHeader>
              <CardTitle>Nueva excepción</CardTitle>
              <CardDescription>
                Elige descanso o un turno distinto para una fecha.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ScheduleExceptionForm
                mode="create"
                employees={employees}
                sites={sites}
                assignments={assignments}
                today={today}
              />
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
