
import { AlertCircle, MapPin, Users } from "lucide-react";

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
import { EmployeeSitesForm } from "@/features/assignments/employee-sites-form";
import { requireRole } from "@/lib/auth/guards";
import { ADMIN_ROLES } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

export default async function AssignmentsPage() {
  await requireRole(ADMIN_ROLES);
  const supabase = await createClient();

  const [employeesResult, sitesResult, assignmentsResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, active")
      .eq("role", "employee")
      .eq("active", true)
      .order("full_name"),
    supabase
      .from("work_sites")
      .select("id, name, active")
      .eq("active", true)
      .order("name"),
    supabase.from("employee_sites").select("employee_id, site_id"),
  ]);

  const employees = employeesResult.data ?? [];
  const sites = sitesResult.data ?? [];
  const assignments = assignmentsResult.data ?? [];

  const sitesByEmployee = new Map<string, string[]>();
  assignments.forEach((assignment) => {
    const current = sitesByEmployee.get(assignment.employee_id) ?? [];
    current.push(assignment.site_id);
    sitesByEmployee.set(assignment.employee_id, current);
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Estaciones por empleado"
        description="Un horario solo puede usar una estación autorizada para la persona."
        actions={
          <div className="flex flex-wrap gap-2">
            <Badge tone="neutral">{employees.length} empleados</Badge>
            <Badge tone="success">{sites.length} estaciones activas</Badge>
          </div>
        }
      />

      {employeesResult.error || sitesResult.error || assignmentsResult.error ? (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--destructive)]/30 bg-[var(--destructive)]/10 p-3 text-xs text-[var(--destructive)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>No se pudo cargar la configuración completa. Recarga la página.</span>
        </div>
      ) : null}

      {sites.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="No hay estaciones activas"
          description="Crea o reactiva una estación antes de asignarla a tus empleados."
          action={{
            label: "Crear estación",
            href: "/admin/sites",
          }}
        />
      ) : employees.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No hay empleados activos"
          description="Crea una cuenta de empleado antes de configurar sus asignaciones."
          action={{
            label: "Dar de alta empleado",
            href: "/admin/employees",
          }}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {employees.map((employee) => (
            <Card key={employee.id}>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">{employee.full_name}</CardTitle>
                <CardDescription>
                  {sitesByEmployee.get(employee.id)?.length
                    ? `${sitesByEmployee.get(employee.id)?.length} estaciones autorizadas`
                    : "Sin estaciones asignadas"}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <EmployeeSitesForm
                  employeeId={employee.id}
                  sites={sites}
                  assignedSiteIds={sitesByEmployee.get(employee.id) ?? []}
                />
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
