"use client";

import { useActionState } from "react";

import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionToast } from "@/hooks/use-action-toast";
import { createJobPositionAction } from "@/features/payroll/actions/job-position.actions";

const initialState = { status: "idle" as const };

export function JobPositionForm() {
  const [state, formAction] = useActionState(createJobPositionAction, initialState);

  useActionToast(state);

  return (
    <form action={formAction} className="space-y-4">
      <Field label="Código" htmlFor="code">
        <Input id="code" name="code" placeholder="Ej. OP-01" required />
      </Field>
      <Field label="Título" htmlFor="title">
        <Input id="title" name="title" placeholder="Ej. Operador de producción" required />
      </Field>
      <Field label="Departamento" htmlFor="department">
        <Input id="department" name="department" placeholder="Opcional" />
      </Field>
      <Field label="Descripción" htmlFor="description">
        <Input id="description" name="description" placeholder="Opcional" />
      </Field>
      <Field label="Estado" htmlFor="active">
        <Select id="active" name="active" defaultValue="true">
          <option value="true">Activo</option>
          <option value="false">Inactivo</option>
        </Select>
      </Field>
      <SubmitButton pendingLabel="Guardando…">Crear puesto</SubmitButton>
    </form>
  );
}
