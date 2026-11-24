import Link from "next/link";
import { AlertCircle, Users } from "lucide-react";

import { EmployeeCreateForm } from "@/app/(admin)/admin/employees/employee-create-form";
import { EmployeeRowActions } from "@/app/(admin)/admin/employees/employee-row-actions";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/shell/page-header";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";
import { getAuthUserSummaries } from "@/features/employees/queries";
import type { AppRole } from "@/types/database";

function roleTone(role: AppRole): BadgeTone {
  if (role === "admin") return "info";
  if (role === "rh") return "success";
  if (role === "supervisor") return "warning";
  return "neutral";
}

export default async function EmployeesPage() {
  const { profile } = await requireRole(["admin"]);
  const supabase = await createClient();

  const [{ data: employees, error }, authDirectory] = await Promise.all([
    supabase
      .from("profiles")
      .select("*")
      .neq("role", "employee")
      .order("full_name"),
    getAuthUserSummaries(),
  ]);

  const rows = employees ?? [];
  const activeCount = rows.filter((employee) => employee.active).length;
  const pendingPasswordCount = rows.filter(
    (employee) => employee.must_change_password,
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cuentas del sistema"
        description="Accesos, roles, estado y dispositivos. El expediente laboral se administra desde Nómina."
        actions={
          <div className="flex flex-wrap gap-2">
            <Badge tone="neutral">{rows.length} cuentas</Badge>
            <Badge tone="success">{activeCount} activas</Badge>
            {pendingPasswordCount > 0 && (
              <Badge tone="warning">
                {pendingPasswordCount} con cambio pendiente
              </Badge>
            )}
          </div>
        }
      />

      {error ? (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--destructive)]/30 bg-[var(--destructive)]/10 p-3 text-xs text-[var(--destructive)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>No se pudo cargar la lista de empleados. Recarga la página.</span>
        </div>
      ) : null}

      {authDirectory.error ? (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--warning-border)] bg-[var(--warning-soft)]/50 p-3 text-xs text-[var(--warning-strong)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{authDirectory.error}</span>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="order-2 lg:order-1">
          <CardHeader>
            <CardTitle>Directorio</CardTitle>
            <CardDescription>
              {profile.role === "rh"
                ? "Recursos Humanos administra los accesos de empleado. Un administrador puede asignar roles superiores."
                : "Los cambios sensibles quedan registrados en la bitácora de auditoría."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {rows.length === 0 ? (
              <EmptyState
                icon={Users}
                title="Sin empleados registrados"
                description="No hay cuentas registradas."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-[840px] w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-left text-xs uppercase tracking-wide text-[var(--muted-foreground)]">
                      <th className="px-3 py-2 font-medium">Nombre</th>
                      <th className="px-3 py-2 font-medium">Correo</th>
                      <th className="px-3 py-2 font-medium">Rol</th>
                      <th className="px-3 py-2 font-medium">Estado</th>
                      <th className="px-3 py-2 font-medium">Alta</th>
                      <th className="px-3 py-2 font-medium">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((employee) => {
                      const authUser = authDirectory.users.get(employee.id);

                      return (
                        <tr
                          key={employee.id}
                          className="border-b border-[var(--border)] align-top last:border-0 hover:bg-[var(--accent)]/30 transition"
                        >
                          <td className="px-3 py-3.5 font-medium">
                            {employee.full_name}
                          </td>
                          <td className="px-3 py-3.5 text-xs text-[var(--muted-foreground)]">
                            {authUser?.email ?? "No disponible"}
                          </td>
                          <td className="px-3 py-3.5">
                            <Badge tone={roleTone(employee.role)}>
                              {ROLE_LABELS[employee.role]}
                            </Badge>
                          </td>
                          <td className="px-3 py-3.5">
                            <div className="flex flex-col items-start gap-1">
                              <Badge
                                tone={employee.active ? "success" : "error"}
                              >
                                {employee.active ? "Activa" : "Desactivada"}
                              </Badge>
                              {employee.must_change_password ? (
                                <Badge tone="warning">Contraseña temporal</Badge>
                              ) : null}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3.5 font-mono text-xs text-[var(--muted-foreground)]">
                            {formatDateTime(employee.created_at)}
                          </td>
                          <td className="px-3 py-3.5">
                            <EmployeeRowActions
                              employee={{
                                id: employee.id,
                                full_name: employee.full_name,
                                role: employee.role,
                                active: employee.active,
                              }}
                              actorId={profile.id}
                              actorRole={profile.role}
                            />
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

        <Card className="order-1 lg:order-2 h-fit">
          <CardHeader>
            <CardTitle>
              {profile.role === "admin" ? "Nueva cuenta de sistema" : "Alta de empleado"}
            </CardTitle>
            <CardDescription>
              {profile.role === "admin"
                ? "Crea cuentas de supervisor, RH o administración. La contraseña temporal se muestra una única vez."
                : "El alta de empleados crea de forma coordinada el acceso, expediente HR, vigencia laboral y configuración operativa."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {profile.role === "admin" ? (
              <EmployeeCreateForm />
            ) : (
              <Link
                href="/admin/payroll/employees/new"
                className="inline-flex rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-medium text-[var(--primary-foreground)]"
              >
                Dar de alta empleado
              </Link>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
