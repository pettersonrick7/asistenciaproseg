import { Calendar } from "lucide-react";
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
import { listPayrollWeeks } from "@/features/payroll/infrastructure/payroll-repository";

export default async function PayrollWeeksPage() {
  await requireRole(ADMIN_ROLES);
  const weeks = await listPayrollWeeks();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Periodos de nómina"
        description="Gestión de semanas y periodos de nómina."
        actions={
          <div className="flex flex-wrap gap-2">
            <Badge tone="neutral">{weeks.length} periodos</Badge>
            <Link
              href="/admin/payroll/weeks/new"
              className="rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-medium text-[var(--primary-foreground)]"
            >
              Nuevo periodo
            </Link>
          </div>
        }
      />

      {weeks.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title="Sin periodos de nómina"
          description="Crea un nuevo periodo para comenzar."
          action={{ label: "Crear periodo", href: "/admin/payroll/weeks/new" }}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Periodos registrados</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-[var(--border)]">
              {weeks.map((week) => (
                <li key={week.id} className="py-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold">
                        {week.period_start} — {week.period_end}
                      </p>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        Estado: {week.status} · Revisión: {week.calculation_revision}
                      </p>
                    </div>
                    <Badge
                      tone={
                        week.status === "closed"
                          ? "neutral"
                          : week.status === "ready_for_approval"
                            ? "success"
                            : "info"
                      }
                    >
                      {week.status}
                    </Badge>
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
