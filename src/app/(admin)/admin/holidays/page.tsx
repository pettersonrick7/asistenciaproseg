import { AlertCircle, Calendar } from "lucide-react";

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
import { HolidayDeleteForm } from "@/features/holidays/holiday-delete-form";
import { HolidayForm } from "@/features/holidays/holiday-form";
import { HolidayImportForm } from "@/features/holidays/holiday-import-form";
import { requireRole } from "@/lib/auth/guards";
import { ADMIN_ROLES } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDateInputValue } from "@/lib/utils";

export default async function HolidaysPage() {
  await requireRole(ADMIN_ROLES);
  const supabase = await createClient();
  const today = formatDateInputValue(new Date());
  const { data: holidays, error } = await supabase
    .from("holidays")
    .select("*")
    .order("date", { ascending: false })
    .limit(200);

  const rows = holidays ?? [];
  const upcoming = rows.filter((holiday) => holiday.date >= today);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Feriados"
        description="En un feriado no se exige checada ordinaria. Los eventos ya registrados no se modifican."
        actions={
          <div className="flex flex-wrap gap-2">
            <Badge tone="neutral">{rows.length} registrados</Badge>
            <Badge tone="info">{upcoming.length} por venir</Badge>
          </div>
        }
      />

      {error ? (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--destructive)]/30 bg-[var(--destructive)]/10 p-3 text-xs text-[var(--destructive)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>No se pudieron cargar los feriados. Recarga la página.</span>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="order-2 lg:order-1">
          <CardHeader>
            <CardTitle>Calendario de feriados</CardTitle>
            <CardDescription>
              Se aplican a todo el personal y tienen prioridad sobre el horario recurrente.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {rows.length === 0 ? (
              <EmptyState
                icon={Calendar}
                title="Sin feriados registrados"
                description="Usa el formulario para agregar feriados oficiales o corporativos."
              />
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {rows.map((holiday) => (
                  <li key={holiday.date} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold">{holiday.name}</p>
                          {holiday.date < today ? (
                            <Badge tone="neutral">Pasado</Badge>
                          ) : (
                            <Badge tone="info">Próximo</Badge>
                          )}
                        </div>
                        <p className="font-mono text-xs text-[var(--muted-foreground)]">
                          {formatDate(holiday.date)}
                        </p>
                      </div>
                      <HolidayDeleteForm date={holiday.date} />
                    </div>

                    <details className="mt-3">
                      <summary className="cursor-pointer text-xs font-semibold text-[var(--primary)] hover:underline">
                        Editar nombre
                      </summary>
                      <div className="mt-3">
                        <HolidayForm mode="edit" holiday={holiday} today={today} />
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
            <CardTitle>Nuevo feriado</CardTitle>
            <CardDescription>
              Registra la fecha y el nombre que verá el personal.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <HolidayForm mode="create" today={today} />
          </CardContent>
        </Card>

        <Card className="order-1 lg:order-2 h-fit">
          <CardHeader>
            <CardTitle>Importar feriados oficiales</CardTitle>
            <CardDescription>
              Carga los feriados de México según la Ley Federal del Trabajo (Art. 74).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <HolidayImportForm />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
