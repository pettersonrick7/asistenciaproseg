"use client";

import { useActionState } from "react";

import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ConfigActionState } from "@/features/admin/config";
import { createSupervisorAssignmentAction } from "@/features/supervisors/actions";
import { useActionToast } from "@/hooks/use-action-toast";

const initialState: ConfigActionState = { status: "idle" };

export type SupervisorOption = { id: string; full_name: string };

export function SupervisorAssignmentForm({
  supervisors,
  employees,
  today,
}: {
  supervisors: SupervisorOption[];
  employees: SupervisorOption[];
  today: string;
}) {
  const [state, formAction] = useActionState(
    createSupervisorAssignmentAction,
    initialState,
  );

  useActionToast(state);

  return (
    <form action={formAction} className="space-y-4">
      <Field label="Supervisor" htmlFor="assignment-supervisor">
        <Select id="assignment-supervisor" name="supervisor_id" required>
          <option value="">Selecciona un supervisor</option>
          {supervisors.map((supervisor) => (
            <option key={supervisor.id} value={supervisor.id}>
              {supervisor.full_name}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="Empleado" htmlFor="assignment-employee">
        <Select id="assignment-employee" name="employee_id" required>
          <option value="">Selecciona un empleado</option>
          {employees.map((employee) => (
            <option key={employee.id} value={employee.id}>
              {employee.full_name}
            </option>
          ))}
        </Select>
      </Field>

      <Field
        label="Vigente desde"
        htmlFor="assignment-active-from"
        hint="La asignación estará activa hasta que la finalices."
      >
        <Input
          id="assignment-active-from"
          name="active_from"
          type="date"
          defaultValue={today}
          required
        />
      </Field>

      <SubmitButton
        pendingLabel="Guardando…"
        disabled={supervisors.length === 0 || employees.length === 0}
      >
        Crear asignación
      </SubmitButton>
    </form>
  );
}
