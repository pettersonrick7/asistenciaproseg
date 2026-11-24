import { SlidersHorizontal } from "lucide-react";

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
import { listPayrollParameterVersions } from "@/features/payroll/infrastructure/payroll-parameter-repository";
import { PayrollParameterForm } from "@/app/(admin)/admin/payroll/parameters/parameter-form";
import { ParameterLifecycleActions } from "@/app/(admin)/admin/payroll/parameters/parameter-actions";

export default async function PayrollParametersPage() {
  const { profile } = await requireRole(ADMIN_ROLES);
  const versions = await listPayrollParameterVersions();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Parámetros de nómina"
        description="Versiones inmutables de reglas, vigencia y aprobación. Sin una versión aprobada no se puede cerrar una semana."
        actions={
          <div className="flex flex-wrap gap-2">
            <Badge tone="neutral">{versions.length} versiones</Badge>
            <Badge tone="success">
              {versions.filter((version) => version.status === "approved").length} aprobadas
            </Badge>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_440px]">
        <Card className="order-2 lg:order-1">
          <CardHeader>
            <CardTitle>Historial de versiones</CardTitle>
            <CardDescription>
              Una versión aprobada no puede editarse; las revisiones históricas conservan su checksum.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {versions.length === 0 ? (
              <EmptyState
                icon={SlidersHorizontal}
                title="Sin versiones"
                description="Crea un borrador para registrar el conjunto de reglas y su vigencia."
              />
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {versions.map((version) => {
                  const configuration = version.configuration as Record<string, unknown>;
                  return (
                    <li key={version.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold">
                            {version.scope} · v{version.version}
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--muted-foreground)] tabular-nums">
                            {version.effective_start} — {version.effective_end ?? "Sin fin"}
                          </p>
                          <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                            {String(configuration.ruleSet ?? "Sin conjunto de reglas")} · {version.currency}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge
                            tone={
                              version.status === "approved"
                                ? "success"
                                : version.status === "retired"
                                  ? "neutral"
                                  : "warning"
                            }
                          >
                            {version.status === "approved"
                              ? "Aprobada"
                              : version.status === "retired"
                                ? "Retirada"
                                : "Borrador"}
                          </Badge>
                          {version.status !== "retired" && (
                            <ParameterLifecycleActions id={version.id} status={version.status} />
                          )}
                        </div>
                      </div>
                      {version.checksum ? (
                        <p className="truncate font-mono text-[11px] text-[var(--muted-foreground)]">
                          sha256:{version.checksum}
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="order-1 h-fit lg:order-2">
          <CardHeader>
            <CardTitle>Nuevo borrador</CardTitle>
            <CardDescription>
              La configuración predeterminada es provisional y solo sirve para pruebas. No representa reglas fiscales aprobadas.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PayrollParameterForm />
            {profile.role !== "admin" ? (
              <p className="mt-4 text-xs text-[var(--muted-foreground)]">
                RH puede preparar borradores; la aprobación final corresponde al administrador.
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
