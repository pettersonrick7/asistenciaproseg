import { Users } from "lucide-react";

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
import { listEmployeeHr } from "@/features/payroll/infrastructure/employee-hr-repository";

export default async function PayrollPage() {
  await requireRole(ADMIN_ROLES);
  const employees = await listEmployeeHr();

  const active = employees.filter((e) => e.employment_status === "active").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Nómina"
        description="Gestión de empleados para nómina y configuración de periodos."
        actions={
          <div className="flex flex-wrap gap-2">
            <Badge tone="neutral">{employees.length} empleados HR</Badge>
            <Badge tone="success">{active} activos</Badge>
          </div>
        }
      />

      {employees.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Sin empleados HR"
          description="Crea registros de empleados para nómina."
          action={{
            label: "Agregar empleado",
            href: "/admin/payroll/employees/new",
          }}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Empleados para nómina</CardTitle>
            <CardDescription>
              Empleados registrados en el sistema de nómina.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-[var(--border)]">
              {employees.map((employee) => (
                <li key={employee.id} className="py-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold">{employee.full_name}</p>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {employee.employee_code} · {employee.job_title ?? "Sin puesto"} ·{" "}
                        {employee.employment_status === "active"
                          ? "Activo"
                          : employee.employment_status === "inactive"
                            ? "Inactivo"
                            : "Baja"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold">
                        ${employee.weekly_salary.toFixed(2)}
                      </p>
                      <p className="text-xs text-[var(--muted-foreground)]">Salario semanal</p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
