"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ChevronDown, ChevronUp, Users } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Select } from "@/components/ui/input";
import { saveWeeklyScheduleAction } from "@/features/schedules/actions";
import type { Schedule } from "@/types/database";

const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const SHORT_NAMES: Record<number, string> = {
  0: "Dom", 1: "Lun", 2: "Mar", 3: "Mié",
  4: "Jue", 5: "Vie", 6: "Sáb",
};



// Convert template to the format used by the client
// templateToClient removed - templates are converted in the page

type EmployeeOption = { id: string; full_name: string };
type SiteAssignment = { employee_id: string; site_id: string };

export function SchedulesClient({
  employees,
  assignments,
  schedules,
  siteNames,
  templates,
}: {
  employees: EmployeeOption[];
  assignments: SiteAssignment[];
  schedules: Schedule[];
  siteNames: Map<string, string>;
  templates: { id: string; name: string; description: string; weekdays: number[]; start: string; end: string; grace: number }[];
}) {
  const [expandedEmployee, setExpandedEmployee] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Group schedules by employee
  const schedulesByEmployee = new Map<string, Schedule[]>();
  schedules.forEach((s) => {
    const current = schedulesByEmployee.get(s.employee_id) ?? [];
    current.push(s);
    schedulesByEmployee.set(s.employee_id, current);
  });

  // Determine the template type for an employee based on their schedules
  function getTemplateType(employeeSchedules: Schedule[]): string {
    if (employeeSchedules.length === 0) return "sin-asignar";
    const workDays = employeeSchedules.map((s) => s.weekday).sort();
    const startTime = employeeSchedules[0]?.start_time?.slice(0, 5);
    const endTime = employeeSchedules[0]?.end_time?.slice(0, 5);

    // Check if it matches a known template
    for (const t of templates) {
      if (
        JSON.stringify(workDays) === JSON.stringify([...t.weekdays].sort()) &&
        startTime === t.start &&
        endTime === t.end
      ) {
        return t.id;
      }
    }
    return "personalizado";
  }

  // Get the weekly plan for an employee
  function getWeeklyPlan(employeeSchedules: Schedule[]): Map<number, Schedule | null> {
    const plan = new Map<number, Schedule | null>();
    for (const day of WEEKDAY_ORDER) {
      plan.set(day, employeeSchedules.find((s) => s.weekday === day) ?? null);
    }
    return plan;
  }

  function handleTemplateChange(employeeId: string, templateId: string) {
    const template = templates.find((t) => t.id === templateId);
    if (!template) return;

    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.append("employee_id", employeeId);
        formData.append("start_time", template.start);
        formData.append("end_time", template.end);
        formData.append("grace_minutes", String(template.grace));
        formData.append("clear_unselected", "true");
        template.weekdays.forEach((day) => formData.append("weekdays", String(day)));

        const result = await saveWeeklyScheduleAction({ status: "idle" }, formData);
        if (result.status === "error") {
          toast.error(result.message ?? "Error al guardar el horario.", { duration: 10000 });
        } else {
          toast.success("Horario actualizado correctamente.");
          // Refresh the page to show updated schedule
          setTimeout(() => window.location.reload(), 500);
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Error inesperado.", { duration: 10000 });
      }
    });
  }

  if (employees.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="No hay empleados activos"
        description="Crea una cuenta de empleado antes de configurar horarios."
        action={{ label: "Ir a empleados", href: "/admin/employees" }}
      />
    );
  }

  // Sites are no longer required for schedules (station-agnostic templates)
  // But we still pass them for display purposes

  return (
    <div className="space-y-4">
      {/* Template legend */}
      <div className="flex flex-wrap gap-2">
        {templates.map((t) => (
          <Badge key={t.id} tone="neutral">
            {t.name}: {t.description}
          </Badge>
        ))}
      </div>

      {/* Employee list */}
      <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--card)]">
        {employees.map((employee) => {
          const empSchedules = schedulesByEmployee.get(employee.id) ?? [];
          const templateType = getTemplateType(empSchedules);
          const isExpanded = expandedEmployee === employee.id;
          const weeklyPlan = getWeeklyPlan(empSchedules);
          const assignedSites = assignments
            .filter((a) => a.employee_id === employee.id)
            .map((a) => siteNames.get(a.site_id))
            .filter(Boolean);

          return (
            <li key={employee.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--muted)] text-sm font-semibold text-[var(--foreground)]">
                    {employee.full_name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[var(--foreground)]">
                      {employee.full_name}
                    </p>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      {assignedSites.length > 0
                        ? `Estaciones: ${assignedSites.join(", ")}`
                        : "Sin estación asignada (asignar en Asignaciones)"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Field
                    label=""
                    htmlFor={`schedule-select-${employee.id}`}
                  >
                    <Select
                      id={`schedule-select-${employee.id}`}
                      value={templateType}
                      onChange={(e) => handleTemplateChange(employee.id, e.target.value)}
                      disabled={isPending}
                      className="h-8 w-40 text-xs"
                    >
                      <option value="sin-asignar">Sin asignar</option>
                      {templates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                      {templateType === "personalizado" && (
                        <option value="personalizado">Personalizado</option>
                      )}
                    </Select>
                  </Field>

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedEmployee(isExpanded ? null : employee.id)
                    }
                    className={buttonStyles({ variant: "ghost", size: "sm" })}
                  >
                    {isExpanded ? (
                      <>
                        <ChevronUp className="h-3.5 w-3.5" />
                        Ocultar
                      </>
                    ) : (
                      <>
                        <ChevronDown className="h-3.5 w-3.5" />
                        Ver semana
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Weekly plan (expanded) */}
              {isExpanded && (
                <div className="mt-4 grid grid-cols-7 gap-1.5">
                  {WEEKDAY_ORDER.map((day) => {
                    const schedule = weeklyPlan.get(day);
                    const isWork = !!schedule;
                    return (
                      <div
                        key={day}
                        className={`rounded-lg border p-2 text-center text-xs ${
                          isWork
                            ? "border-[var(--primary)]/30 bg-[var(--primary)]/5 text-[var(--foreground)]"
                            : "border-[var(--border)] bg-[var(--muted)]/50 text-[var(--muted-foreground)]"
                        }`}
                      >
                        <p className="font-semibold">{SHORT_NAMES[day]}</p>
                        {isWork ? (
                          <>
                            <p className="mt-1 font-mono text-[10px] font-medium text-[var(--primary)]">
                              {schedule!.start_time.slice(0, 5)}
                            </p>
                            <p className="font-mono text-[10px] text-[var(--muted-foreground)]">
                              {schedule!.end_time.slice(0, 5)}
                            </p>
                          </>
                        ) : (
                          <p className="mt-1 text-[10px]">Descanso</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}


            </li>
          );
        })}
      </ul>

      <p className="text-center text-xs text-[var(--muted-foreground)]">
        {isPending ? "Guardando cambios..." : "Selecciona un turno para asignarlo automáticamente."}
      </p>
    </div>
  );
}
