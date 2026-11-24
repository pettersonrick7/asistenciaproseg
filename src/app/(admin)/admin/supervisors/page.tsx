
import { AlertCircle, Users } from "lucide-react";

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
  SupervisorAssignmentDeleteForm,
  SupervisorAssignmentEndForm,
} from "@/features/supervisors/supervisor-assignment-actions";
import { SupervisorAssignmentForm } from "@/features/supervisors/supervisor-assignment-form";
import { requireRole } from "@/lib/auth/guards";
import { ADMIN_ROLES } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDateInputValue } from "@/lib/utils";
import type { SupervisorAssignment } from "@/types/database";

export default async function SupervisorsPage() {
  await requireRole(ADMIN_ROLES);
  const supabase = await createClient();
  const today = formatDateInputValue(new Date());

  const [supervisorsResult, employeesResult, assignmentsResult] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name")
        .eq("role", "supervisor")
        .eq("active", true)
        .order("full_name"),
      supabase
        .from("profiles")
        .select("id, full_name")
        .eq("role", "employee")
        .eq("active", true)
        .order("full_name"),
      supabase
        .from("supervisor_assignments")
        .select("*")
        .order("active_from", { ascending: false })
        .limit(500),
    ]);

  const supervisors = supervisorsResult.data ?? [];
  const employees = employeesResult.data ?? [];
  const assignments = assignmentsResult.data ?? [];
  const employeeNames = new Map(
    employees.map((employee) => [employee.id, employee.full_name]),
  );

  const assignmentsBySupervisor = new Map<string, SupervisorAssignment[]>();
  assignments.forEach((assignment) => {
    const current = assignmentsBySupervisor.get(assignment.supervisor_id) ?? [];
    current.push(assignment);
    assignmentsBySupervisor.set(assignment.supervisor_id, current);
  });

  const openAssignments = assignments.filter(
    (assignment) => assignment.active_to === null,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Equipos de supervisión"
        description="Un supervisor solo puede ver y revisar a las personas con una asignación vigente."
        actions={
          <div className="flex flex-wrap gap-2">
            <Badge tone="neutral">{supervisors.length} supervisores</Badge>
            <Badge tone="success">{openAssignments.length} asignaciones abiertas</Badge>
          </div>
        }
      />

      {supervisorsResult.error ||
      employeesResult.error ||
      assignmentsResult.error ? (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--destructive)]/30 bg-[var(--destructive)]/10 p-3 text-xs text-[var(--destructive)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>No se pudieron cargar las asignaciones. Recarga la página.</span>
        </div>
      ) : null}

      {supervisors.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No hay supervisores activos"
          description="Para asignar equipo, primero crea una cuenta con rol supervisor."
          action={{
            label: "Dar de alta supervisor",
            href: "/admin/employees",
          }}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <Card className="order-2 lg:order-1">
            <CardHeader>
              <CardTitle>Asignaciones por supervisor</CardTitle>
              <CardDescription>
                Al finalizar una asignación, el acceso del supervisor termina ese
                mismo día. Las asignaciones futuras no dan acceso todavía.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {supervisors.map((supervisor) => {
                const supervisorAssignments =
                  assignmentsBySupervisor.get(supervisor.id) ?? [];
                const currentAssignments = supervisorAssignments.filter(
                  (assignment) => assignment.active_to === null,
                );
                const pastAssignments = supervisorAssignments.filter(
                  (assignment) => assignment.active_to !== null,
                );

                return (
                  <div key={supervisor.id} className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold">
                        {supervisor.full_name}
                      </h3>
                      <Badge tone={currentAssignments.length > 0 ? "info" : "neutral"}>
                        {currentAssignments.length} en su equipo
                      </Badge>
                    </div>

                    {currentAssignments.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-[var(--border)] px-3 py-4 text-xs text-[var(--muted-foreground)]">
                        Sin equipo asignado actualmente.
                      </p>
                    ) : (
                      <ul className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
                        {currentAssignments.map((assignment) => {
                          const scheduled = assignment.active_from > today;

                          return (
                            <li key={assignment.id} className="p-3">
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <p className="text-sm font-medium">
                                      {employeeNames.get(assignment.employee_id) ??
                                        "Empleado"}
                                    </p>
                                    <Badge tone={scheduled ? "warning" : "success"}>
                                      {scheduled ? "Programada" : "Vigente"}
                                    </Badge>
                                  </div>
                                  <p className="font-mono text-xs text-[var(--muted-foreground)]">
                                    Desde {formatDate(assignment.active_from)}
                                  </p>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  <SupervisorAssignmentEndForm
                                    assignmentId={assignment.id}
                                  />
                                  <SupervisorAssignmentDeleteForm
                                    assignmentId={assignment.id}
                                  />
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {pastAssignments.length > 0 ? (
                      <details>
                        <summary className="cursor-pointer text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]">
                          Historial ({pastAssignments.length})
                        </summary>
                        <ul className="mt-2 space-y-2">
                          {pastAssignments.map((assignment) => (
                            <li
                              key={assignment.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--muted)]/50 px-3 py-2 text-xs"
                            >
                              <span>
                                {employeeNames.get(assignment.employee_id) ??
                                  "Empleado"}{" "}
                                · {formatDate(assignment.active_from)} –{" "}
                                {formatDate(assignment.active_to ?? "")}
                              </span>
                              <SupervisorAssignmentDeleteForm
                                assignmentId={assignment.id}
                              />
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : null}
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card className="order-1 lg:order-2 h-fit">
            <CardHeader>
              <CardTitle>Nueva asignación</CardTitle>
              <CardDescription>
                Solo se pueden asignar empleados activos a supervisores activos.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <SupervisorAssignmentForm
                supervisors={supervisors}
                employees={employees}
                today={today}
              />
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
