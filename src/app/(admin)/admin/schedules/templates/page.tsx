import { CalendarClock } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getScheduleTemplates } from "@/features/schedules/template-actions";
import { TemplateEditForm } from "@/app/(admin)/admin/schedules/templates/template-edit-form";
import { requireRole } from "@/lib/auth/guards";
import { ADMIN_ROLES } from "@/lib/auth/permissions";

const WEEKDAY_SHORT: Record<number, string> = {
  0: "Dom", 1: "Lun", 2: "Mar", 3: "Mié",
  4: "Jue", 5: "Vie", 6: "Sáb",
};

export default async function TemplatesPage() {
  await requireRole(ADMIN_ROLES);
  const templates = await getScheduleTemplates();

  return (
    <div className="space-y-4">
      {templates.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="Sin plantillas"
          description="No hay plantillas de horario configuradas."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {templates.map((template) => (
            <Card key={template.id}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{template.name}</CardTitle>
                  <Badge tone="info">{template.weekdays.length} días</Badge>
                </div>
                <CardDescription>{template.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-1">
                  {[0, 1, 2, 3, 4, 5, 6].map((day) => (
                    <span
                      key={day}
                      className={`rounded px-2 py-0.5 text-xs font-medium ${
                        template.weekdays.includes(day)
                          ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                          : "bg-[var(--muted)] text-[var(--muted-foreground)]"
                      }`}
                    >
                      {WEEKDAY_SHORT[day]}
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-4 text-sm">
                  <div>
                    <span className="text-xs text-[var(--muted-foreground)]">Entrada</span>
                    <p className="font-mono font-semibold">{template.start_time.slice(0, 5)}</p>
                  </div>
                  <div>
                    <span className="text-xs text-[var(--muted-foreground)]">Salida</span>
                    <p className="font-mono font-semibold">{template.end_time.slice(0, 5)}</p>
                  </div>
                  <div>
                    <span className="text-xs text-[var(--muted-foreground)]">Tolerancia</span>
                    <p className="font-semibold">{template.grace_minutes} min</p>
                  </div>
                </div>

                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-semibold text-[var(--primary)] hover:underline">
                    Editar plantilla
                  </summary>
                  <TemplateEditForm template={template} />
                </details>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
