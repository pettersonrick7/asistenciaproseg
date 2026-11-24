"use client";

import { useActionState } from "react";

import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionToast } from "@/hooks/use-action-toast";
import {
  createEmployeeHrAction,
  type EmployeeHrActionState,
} from "@/features/payroll/actions/employee-hr.actions";

const initialState: EmployeeHrActionState = { status: "idle" };

export function EmployeeHrForm() {
  const [state, formAction] = useActionState(createEmployeeHrAction, initialState);

  useActionToast(state);

  return (
    <form action={formAction} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Código de empleado" htmlFor="employee_code">
          <Input
            id="employee_code"
            name="employee_code"
            placeholder="Ej. EMP-001"
            required
          />
        </Field>
        <Field label="Nombre completo" htmlFor="full_name">
          <Input
            id="full_name"
            name="full_name"
            placeholder="Nombre completo"
            required
          />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Puesto" htmlFor="job_title">
          <Input id="job_title" name="job_title" placeholder="Ej. Operador" />
        </Field>
        <Field label="Estado" htmlFor="employment_status">
          <Select id="employment_status" name="employment_status" defaultValue="active">
            <option value="active">Activo</option>
            <option value="inactive">Inactivo</option>
            <option value="terminated">Baja</option>
          </Select>
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Fecha de contratación" htmlFor="hire_date">
          <Input id="hire_date" name="hire_date" type="date" required />
        </Field>
        <Field label="Fecha de baja" htmlFor="termination_date">
          <Input id="termination_date" name="termination_date" type="date" />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Salario semanal" htmlFor="weekly_salary">
          <Input
            id="weekly_salary"
            name="weekly_salary"
            type="number"
            step="0.01"
            min={0}
            placeholder="0.00"
            required
          />
        </Field>
        <Field label="Horas por día" htmlFor="shift_hours_per_day">
          <Input
            id="shift_hours_per_day"
            name="shift_hours_per_day"
            type="number"
            step="0.5"
            min={0.5}
            max={24}
            defaultValue={8}
            required
          />
        </Field>
        <Field label="Día de descanso (1=Lun, 7=Dom)" htmlFor="fixed_rest_day">
          <Input
            id="fixed_rest_day"
            name="fixed_rest_day"
            type="number"
            min={1}
            max={7}
            placeholder="Opcional"
          />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tipo de turno" htmlFor="shift_type">
          <Input id="shift_type" name="shift_type" placeholder="Ej. Diurno" />
        </Field>
        <Field label="Tipo deducción INFONAVIT" htmlFor="infonavit_deduction_type">
          <Input
            id="infonavit_deduction_type"
            name="infonavit_deduction_type"
            placeholder="Opcional"
          />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Valor deducción INFONAVIT" htmlFor="infonavit_deduction_value">
          <Input
            id="infonavit_deduction_value"
            name="infonavit_deduction_value"
            type="number"
            step="0.0001"
            min={0}
            placeholder="Opcional"
          />
        </Field>
        <Field label="SDI de referencia" htmlFor="sdi_reference">
          <Input
            id="sdi_reference"
            name="sdi_reference"
            type="number"
            step="0.0001"
            min={0}
            placeholder="Opcional"
          />
        </Field>
      </div>

      <Field label="Identificador fiscal (RFC)" htmlFor="tax_identifier">
        <Input id="tax_identifier" name="tax_identifier" placeholder="Opcional" />
      </Field>

      <Field label="Perfil vinculado (UUID)" htmlFor="profile_id">
        <Input
          id="profile_id"
          name="profile_id"
          placeholder="UUID del perfil de usuario (opcional)"
        />
      </Field>

      <SubmitButton pendingLabel="Guardando…">Crear empleado HR</SubmitButton>
    </form>
  );
}
