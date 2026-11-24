"use client";

import { useActionState, useState } from "react";

import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ConfigActionState } from "@/features/admin/config";
import { useActionToast } from "@/hooks/use-action-toast";
import {
  createScheduleExceptionAction,
  updateScheduleExceptionAction,
} from "@/features/schedule-exceptions/actions";
import type { ScheduleException } from "@/types/database";
import type {
  EmployeeOption,
  SiteAssignment,
  SiteOption,
} from "@/features/schedules/schedule-form";

const initialState: ConfigActionState = { status: "idle" };

function shortTime(value: string | null | undefined): string {
  return value ? value.slice(0, 5) : "";
}

export function ScheduleExceptionForm({
  mode,
  exception,
  employees,
  sites,
  assignments,
  today,
}: {
  mode: "create" | "edit";
  exception?: ScheduleException;
  employees: EmployeeOption[];
  sites: SiteOption[];
  assignments: SiteAssignment[];
  today: string;
}) {
  const [state, formAction] = useActionState(
    mode === "create"
      ? createScheduleExceptionAction
      : updateScheduleExceptionAction,
    initialState,
  );
  useActionToast(state);
  const [employeeId, setEmployeeId] = useState(
    exception?.employee_id ?? employees[0]?.id ?? "",
  );
  const [kind, setKind] = useState<"day_off" | "override">(
    exception?.kind ?? "day_off",
  );
  const [siteId, setSiteId] = useState(() => {
    if (exception?.site_id) {
      return exception.site_id;
    }

    const firstEmployee = exception?.employee_id ?? employees[0]?.id;
    return (
      assignments.find(
        (assignment) => assignment.employee_id === firstEmployee,
      )?.site_id ?? ""
    );
  });

  const assignedSiteIds = assignments
    .filter((assignment) => assignment.employee_id === employeeId)
    .map((assignment) => assignment.site_id);
  const availableSites = sites.filter((site) =>
    assignedSiteIds.includes(site.id),
  );

  function handleEmployeeChange(nextEmployeeId: string) {
    setEmployeeId(nextEmployeeId);
    const nextSiteId =
      assignments.find(
        (assignment) => assignment.employee_id === nextEmployeeId,
      )?.site_id ?? "";
    setSiteId(nextSiteId);
  }

  function handleKindChange(nextKind: "day_off" | "override") {
    setKind(nextKind);

    if (nextKind === "override" && !siteId) {
      setSiteId(
        assignments.find(
          (assignment) => assignment.employee_id === employeeId,
        )?.site_id ?? "",
      );
    }
  }

  const idSuffix = exception?.id ?? "new";

  return (
    <form action={formAction} className="space-y-4">
      {exception ? (
        <input type="hidden" name="exception_id" value={exception.id} />
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Empleado" htmlFor={`exception-employee-${idSuffix}`}>
          <Select
            id={`exception-employee-${idSuffix}`}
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

        <Field label="Fecha" htmlFor={`exception-date-${idSuffix}`}>
          <Input
            id={`exception-date-${idSuffix}`}
            name="work_date"
            type="date"
            defaultValue={exception?.work_date ?? today}
            required
          />
        </Field>
      </div>

      <Field label="Tipo de excepción" htmlFor={`exception-kind-${idSuffix}`}>
        <Select
          id={`exception-kind-${idSuffix}`}
          name="kind"
          value={kind}
          onChange={(event) =>
            handleKindChange(event.target.value as "day_off" | "override")
          }
        >
          <option value="day_off">Día de descanso</option>
          <option value="override">Cambio de turno o estación</option>
        </Select>
      </Field>

      {kind === "override" ? (
        <>
          <Field
            label="Estación"
            htmlFor={`exception-site-${idSuffix}`}
            hint="Solo aparecen las estaciones asignadas a la persona."
          >
            {availableSites.length === 0 ? (
              <div className="rounded-lg border border-[var(--warning-border)] bg-[var(--warning-soft)]/50 p-3 text-xs text-[var(--warning-strong)]">
                Esta persona no tiene estaciones asignadas. Asígnalas antes de
                crear un cambio de turno.
              </div>
            ) : (
              <Select
                id={`exception-site-${idSuffix}`}
                name="site_id"
                value={siteId}
                onChange={(event) => setSiteId(event.target.value)}
                required
              >
                {availableSites.map((site) => (
                  <option key={site.id} value={site.id}>
                    {site.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field
              label="Entrada"
              htmlFor={`exception-start-${idSuffix}`}
            >
              <Input
                id={`exception-start-${idSuffix}`}
                name="start_time"
                type="time"
                defaultValue={shortTime(exception?.start_time) || "08:00"}
                required
              />
            </Field>

            <Field label="Salida" htmlFor={`exception-end-${idSuffix}`}>
              <Input
                id={`exception-end-${idSuffix}`}
                name="end_time"
                type="time"
                defaultValue={shortTime(exception?.end_time) || "17:00"}
                required
              />
            </Field>

            <Field
              label="Tolerancia (min)"
              htmlFor={`exception-grace-${idSuffix}`}
            >
              <Input
                id={`exception-grace-${idSuffix}`}
                name="grace_minutes"
                type="number"
                min={0}
                max={120}
                step={1}
                defaultValue={exception?.grace_minutes ?? 10}
                required
              />
            </Field>
          </div>
        </>
      ) : null}

      <Field
        label="Motivo (opcional)"
        htmlFor={`exception-reason-${idSuffix}`}
      >
        <Textarea
          id={`exception-reason-${idSuffix}`}
          name="reason"
          rows={2}
          maxLength={500}
          defaultValue={exception?.reason ?? ""}
          placeholder="Ej. permiso, cambio solicitado por el supervisor…"
        />
      </Field>

      <SubmitButton
        pendingLabel="Guardando…"
        disabled={kind === "override" && availableSites.length === 0}
      >
        {mode === "create" ? "Guardar excepción" : "Guardar cambios"}
      </SubmitButton>
    </form>
  );
}
