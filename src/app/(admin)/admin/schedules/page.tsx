import { AlertCircle } from "lucide-react";

import { SchedulesClient } from "@/app/(admin)/admin/schedules/schedules-client";
import { ScheduleForm } from "@/features/schedules/schedule-form";
import { getScheduleTemplates } from "@/features/schedules/template-actions";
import { requireRole } from "@/lib/auth/guards";
import { ADMIN_ROLES } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

export default async function SchedulesPage() {
  await requireRole(ADMIN_ROLES);
  const supabase = await createClient();

  const [employeesResult, sitesResult, assignmentsResult, schedulesResult, templates] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name")
        .eq("role", "employee")
        .eq("active", true)
        .order("full_name"),
      supabase
        .from("work_sites")
        .select("id, name")
        .eq("active", true)
        .order("name"),
      supabase.from("employee_sites").select("employee_id, site_id"),
      supabase
        .from("schedules")
        .select("*")
        .order("employee_id")
        .order("weekday"),
      getScheduleTemplates(),
    ]);

  const employees = employeesResult.data ?? [];
  const sites = sitesResult.data ?? [];
  const assignments = assignmentsResult.data ?? [];
  const schedules = schedulesResult.data ?? [];
  const siteNames = new Map(sites.map((site) => [site.id, site.name]));

  // Convert templates to client format
  const clientTemplates = templates.map((t) => ({
    id: t.id,
    name: t.name,
    description: t.description,
    weekdays: t.weekdays,
    start: t.start_time.slice(0, 5),
    end: t.end_time.slice(0, 5),
    grace: t.grace_minutes,
  }));

  return (
    <div className="space-y-4">
      {employeesResult.error || sitesResult.error || schedulesResult.error ? (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--destructive)]/30 bg-[var(--destructive)]/10 p-3 text-xs text-[var(--destructive)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>
            Error al cargar datos: {employeesResult.error?.message || sitesResult.error?.message || schedulesResult.error?.message || "desconocido"}
          </span>
        </div>
      ) : null}

      <SchedulesClient
        employees={employees}
        assignments={assignments}
        schedules={schedules}
        siteNames={siteNames}
        templates={clientTemplates}
      />

      <details className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-3">
        <summary className="cursor-pointer text-sm font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]">
          Configuración manual avanzada
        </summary>
        <div className="mt-3">
          <ScheduleForm
            mode="create"
            employees={employees}
            sites={sites}
            assignments={assignments}
          />
        </div>
      </details>
    </div>
  );
}
