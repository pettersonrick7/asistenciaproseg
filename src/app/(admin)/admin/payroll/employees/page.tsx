import { Users } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/shell/page-header";
import { requireRole } from "@/lib/auth/guards";
import { ADMIN_ROLES } from "@/lib/auth/permissions";
import { listEmployeeHr } from "@/features/payroll/infrastructure/employee-hr-repository";

export default async function PayrollEmployeesPage() {
  await requireRole(ADMIN_ROLES);
  const employees = await listEmployeeHr();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Empleados para nómina"
        description="Gestión de perfiles de empleados para el sistema de nómina."
        actions={
          <div className="flex flex-wrap gap-2">
            <Badge tone="neutral">{employees.length} empleados</Badge>
            <Link
              href="/admin/payroll/employees/new"
              className="rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-medium text-[var(--primary-foreground)]"
            >
              Nuevo empleado
            </Link>
          </div>
        }
      />

      {employees.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Sin empleados HR"
          description="No hay empleados registrados en el sistema de nómina."
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Lista de empleados</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-[var(--border)]">
              {employees.map((employee) => (
                <li key={employee.id} className="py-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <Link href={`/admin/payroll/employees/${employee.id}`} className="text-sm font-semibold hover:text-[var(--primary)] hover:underline">
                        {employee.full_name}
                      </Link>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {employee.employee_code} · {employee.job_title ?? "Sin puesto"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold">
                        ${employee.weekly_salary.toFixed(2)}
                      </p>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {employee.employment_status === "active"
                          ? "Activo"
                          : employee.employment_status === "inactive"
                            ? "Inactivo"
                            : "Baja"}
                      </p>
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
