import { Briefcase } from "lucide-react";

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
import { listJobPositions } from "@/features/payroll/infrastructure/job-position-repository";
import { JobPositionForm } from "@/app/(admin)/admin/payroll/positions/position-form";

export default async function JobPositionsPage() {
  await requireRole(ADMIN_ROLES);
  const positions = await listJobPositions();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Puestos"
        description="Gestión de puestos y cargos para el sistema de nómina."
        actions={
          <div className="flex flex-wrap gap-2">
            <Badge tone="neutral">{positions.length} puestos</Badge>
            <Badge tone="success">{positions.filter((p) => p.active).length} activos</Badge>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="order-2 lg:order-1">
          <CardHeader>
            <CardTitle>Puestos registrados</CardTitle>
          </CardHeader>
          <CardContent>
            {positions.length === 0 ? (
              <EmptyState
                icon={Briefcase}
                title="Sin puestos"
                description="Crea tu primer puesto usando el formulario."
              />
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {positions.map((pos) => (
                  <li key={pos.id} className="py-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold">{pos.title}</p>
                        <p className="text-xs text-[var(--muted-foreground)]">
                          {pos.code} · {pos.department ?? "Sin departamento"}
                        </p>
                      </div>
                      <Badge tone={pos.active ? "success" : "neutral"}>
                        {pos.active ? "Activo" : "Inactivo"}
                      </Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="order-1 lg:order-2 h-fit">
          <CardHeader>
            <CardTitle>Nuevo puesto</CardTitle>
          </CardHeader>
          <CardContent>
            <JobPositionForm />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
