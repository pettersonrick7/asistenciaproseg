"use client";

import { useActionState, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ConfigActionState } from "@/features/admin/config";
import { useActionToast } from "@/hooks/use-action-toast";
import {
  createScheduleAction,
  saveWeeklyScheduleAction,
  updateScheduleAction,
} from "@/features/schedules/actions";
import { WEEKDAY_OPTIONS, weekdayLabel } from "@/features/schedules/weekdays";
import type { Schedule } from "@/types/database";

export type EmployeeOption = { id: string; full_name: string };
export type SiteOption = { id: string; name: string };
export type SiteAssignment = { employee_id: string; site_id: string };

const initialState: ConfigActionState = { status: "idle" };

function shortTime(value: string | undefined): string {
  return value ? value.slice(0, 5) : "";
}

const PRESET_SHIFTS = [
  { label: "8am – 4pm (Matutino)", start: "08:00", end: "16:00" },
  { label: "4pm – 12am (Vespertino)", start: "16:00", end: "23:59" },
  { label: "12am – 8am (Nocturno)", start: "00:00", end: "08:00" },
] as const;

// Orden de la semana iniciando en Lunes
const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const SHORT_WEEKDAY_NAMES: Record<number, string> = {
  1: "Lun",
  2: "Mar",
  3: "Mié",
  4: "Jue",
  5: "Vie",
  6: "Sáb",
  0: "Dom",
};

export function ScheduleForm({
  mode,
  schedule,
  employees,
  sites,
  assignments,
}: {
  mode: "create" | "edit";
  schedule?: Schedule;
  employees: EmployeeOption[];
  sites: SiteOption[];
  assignments: SiteAssignment[];
}) {
  const [formMode, setFormMode] = useState<"weekly" | "single">(
    mode === "create" ? "weekly" : "single",
  );

  const [singleState, singleAction] = useActionState(
    mode === "create" ? createScheduleAction : updateScheduleAction,
    initialState,
  );

  const [weeklyState, weeklyAction] = useActionState(
    saveWeeklyScheduleAction,
    initialState,
  );

  const state = formMode === "weekly" && mode === "create" ? weeklyState : singleState;
  const currentAction = formMode === "weekly" && mode === "create" ? weeklyAction : singleAction;

  useActionToast(state);

  const [employeeId, setEmployeeId] = useState(
    schedule?.employee_id ?? employees[0]?.id ?? "",
  );
  const [siteId, setSiteId] = useState(() => {
    if (schedule) {
      return schedule.site_id ?? "";
    }

    return "";
  });

  const [startTime, setStartTime] = useState(shortTime(schedule?.start_time) || "08:00");
  const [endTime, setEndTime] = useState(shortTime(schedule?.end_time) || "16:00");
  const [graceMinutes, setGraceMinutes] = useState(schedule?.grace_minutes ?? 10);

  // Días laborables seleccionados: por defecto Lunes a Viernes [1, 2, 3, 4, 5]
  const [selectedWeekdays, setSelectedWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);

  // assignedSiteIds no longer needed (station-agnostic)
  // availableSites no longer needed (station-agnostic)

  function handleEmployeeChange(nextEmployeeId: string) {
    setEmployeeId(nextEmployeeId);
    const nextSiteId =
      assignments.find(
        (assignment) => assignment.employee_id === nextEmployeeId,
      )?.site_id ?? "";
    setSiteId(nextSiteId);
  }

  function applyPreset(start: string, end: string) {
    setStartTime(start);
    setEndTime(end);
  }

  function toggleWeekday(day: number) {
    setSelectedWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  }

  // Días de descanso: los no seleccionados
  const restDays = [1, 2, 3, 4, 5, 6, 0].filter((day) => !selectedWeekdays.includes(day));

  return (
    <div className="space-y-4">
      {mode === "create" && (
        <div className="flex rounded-lg bg-[var(--muted)] p-1 text-sm font-medium">
          <button
            type="button"
            onClick={() => setFormMode("weekly")}
            className={`flex-1 rounded-md py-1.5 text-center transition ${
              formMode === "weekly"
                ? "bg-[var(--card)] text-[var(--foreground)] shadow-xs font-semibold"
                : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            }`}
          >
            Horario semanal (L-V, etc.)
          </button>
          <button
            type="button"
            onClick={() => setFormMode("single")}
            className={`flex-1 rounded-md py-1.5 text-center transition ${
              formMode === "single"
                ? "bg-[var(--card)] text-[var(--foreground)] shadow-xs font-semibold"
                : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            }`}
          >
            Día individual
          </button>
        </div>
      )}

      <form action={currentAction} className="space-y-4">
        {schedule && formMode === "single" ? (
          <input type="hidden" name="schedule_id" value={schedule.id} />
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Empleado" htmlFor={`schedule-employee-${schedule?.id ?? "new"}`}>
            <Select
              id={`schedule-employee-${schedule?.id ?? "new"}`}
              name="employee_id"
              value={employeeId}
              onChange={(event) => handleEmployeeChange(event.target.value)}
              required
            >
              {employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.full_name}
                </option>
              ))}
            </Select>
          </Field>

          {formMode === "single" ? (
            <Field label="Día" htmlFor={`schedule-weekday-${schedule?.id ?? "new"}`}>
              <Select
                id={`schedule-weekday-${schedule?.id ?? "new"}`}
                name="weekday"
                defaultValue={schedule?.weekday ?? 1}
                required
              >
                {WEEKDAY_OPTIONS.map((weekday) => (
                  <option key={weekday.value} value={weekday.value}>
                    {weekday.label}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <Field
              label="Estación de trabajo"
              htmlFor={`schedule-site-${schedule?.id ?? "new"}`}
            >
            <Select
              id={`schedule-site-${schedule?.id ?? "new"}`}
              name="site_id"
              value={siteId}
              onChange={(event) => setSiteId(event.target.value)}
            >
              <option value="">Sin estación (plantilla)</option>
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                </option>
              ))}
            </Select>
            </Field>
          )}
        </div>

        {formMode === "single" && (
          <Field
            label="Estación"
            htmlFor={`schedule-site-${schedule?.id ?? "new"}`}
            hint="Opcional: la estación se asigna por separado en Asignaciones."
          >
            <Select
              id={`schedule-site-${schedule?.id ?? "new"}`}
              name="site_id"
              value={siteId}
              onChange={(event) => setSiteId(event.target.value)}
            >
              <option value="">Sin estación (plantilla)</option>
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                </option>
              ))}
            </Select>
          </Field>
        )}

        {/* Turnos predefinidos */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[var(--muted-foreground)]">
            Plantillas de turno rápido
          </label>
          <div className="flex flex-wrap gap-2">
            {PRESET_SHIFTS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(preset.start, preset.end)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                  startTime === preset.start && endTime === preset.end
                    ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                    : "border-[var(--border)] hover:bg-[var(--muted)] text-[var(--foreground)]"
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Campos de hora y tolerancia */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Entrada" htmlFor={`schedule-start-${schedule?.id ?? "new"}`}>
            <Input
              id={`schedule-start-${schedule?.id ?? "new"}`}
              name="start_time"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              required
            />
          </Field>

          <Field label="Salida" htmlFor={`schedule-end-${schedule?.id ?? "new"}`}>
            <Input
              id={`schedule-end-${schedule?.id ?? "new"}`}
              name="end_time"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              required
            />
          </Field>

          <Field
            label="Tolerancia (min)"
            htmlFor={`schedule-grace-${schedule?.id ?? "new"}`}
          >
            <Input
              id={`schedule-grace-${schedule?.id ?? "new"}`}
              name="grace_minutes"
              type="number"
              min={0}
              max={120}
              step={1}
              value={graceMinutes}
              onChange={(e) => setGraceMinutes(Number(e.target.value))}
              required
            />
          </Field>
        </div>

        {/* Selector de días para modo semanal */}
        {formMode === "weekly" && (
          <div className="space-y-3 rounded-lg border border-[var(--border)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-sm font-semibold text-[var(--foreground)]">
                Días laborables
              </label>
              <div className="flex flex-wrap gap-1 text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedWeekdays([1, 2, 3, 4, 5])}
                  className="rounded px-2 py-0.5 font-medium text-[var(--primary)] hover:bg-[var(--muted)]"
                >
                  Lunes a Viernes
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => setSelectedWeekdays([1, 2, 3, 4, 5, 6])}
                  className="rounded px-2 py-0.5 font-medium text-[var(--primary)] hover:bg-[var(--muted)]"
                >
                  Lunes a Sábado
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => setSelectedWeekdays([0, 1, 2, 3, 4, 5, 6])}
                  className="rounded px-2 py-0.5 font-medium text-[var(--primary)] hover:bg-[var(--muted)]"
                >
                  Todos
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1">
              {WEEKDAY_ORDER.map((day) => {
                const isSelected = selectedWeekdays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleWeekday(day)}
                    className={`flex flex-col items-center justify-center rounded-md py-2 text-xs font-semibold transition ${
                      isSelected
                        ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xs"
                        : "bg-[var(--muted)] text-[var(--muted-foreground)] hover:bg-[var(--border)]"
                    }`}
                  >
                    <span>{SHORT_WEEKDAY_NAMES[day]}</span>
                  </button>
                );
              })}
            </div>

            {/* Inputs ocultos para pasar los días seleccionados en FormData */}
            {selectedWeekdays.map((day) => (
              <input key={day} type="hidden" name="weekdays" value={day} />
            ))}

            {/* Indicador visual de días de descanso */}
            <div className="flex items-center gap-2 pt-1 text-xs text-[var(--muted-foreground)]">
              <span className="font-medium text-[var(--foreground)]">Días de descanso:</span>
              {restDays.length === 0 ? (
                <Badge tone="warning">Sin días de descanso</Badge>
              ) : (
                <span className="font-medium text-[var(--success-strong)]">
                  {restDays.map((d) => weekdayLabel(d)).join(", ")}
                </span>
              )}
            </div>

            <label className="flex items-center gap-2 pt-1 text-xs text-[var(--muted-foreground)] cursor-pointer">
              <input
                type="checkbox"
                name="clear_unselected"
                value="true"
                defaultChecked
                className="rounded border-[var(--border)]"
              />
              <span>
                Establecer los días no seleccionados como descanso (reemplazar turnos previos en esos días)
              </span>
            </label>
          </div>
        )}

        <SubmitButton
          pendingLabel="Guardando…"
          disabled={formMode === "weekly" && selectedWeekdays.length === 0}
        >
          {mode === "create"
            ? formMode === "weekly"
              ? `Asignar horario semanal (${selectedWeekdays.length} días)`
              : "Crear horario individual"
            : "Guardar cambios"}
        </SubmitButton>
      </form>
    </div>
  );
}
