"use client";

import { useActionState } from "react";

import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionToast } from "@/hooks/use-action-toast";
import {
  createEmployeeTermAction,
  updateEmployeeHrDetailAction,
} from "@/features/payroll/actions/employee-detail.actions";
import type { EmployeeHr, JobPosition } from "@/types/database";

const initialState = { status: "idle" as const };

export function EmployeeHrEditForm({
  employee,
  positions,
  canSeeSensitive,
  sensitive,
}: {
  employee: EmployeeHr;
  positions: JobPosition[];
  canSeeSensitive: boolean;
  sensitive: { tax_identifier: string | null; nss: string | null } | null;
}) {
  const [state, formAction] = useActionState(updateEmployeeHrDetailAction, initialState);
  useActionToast(state);

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="id" value={employee.id} />
      <input type="hidden" name="expected_updated_at" value={employee.updated_at} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Código de empleado" htmlFor="employee_code">
          <Input id="employee_code" name="employee_code" defaultValue={employee.employee_code} required />
        </Field>
        <Field label="Nombre completo" htmlFor="full_name">
          <Input id="full_name" name="full_name" defaultValue={employee.full_name} required />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Puesto" htmlFor="position_id">
          <Select id="position_id" name="position_id" defaultValue={employee.position_id ?? ""}>
            <option value="">Sin puesto</option>
            {positions.map((position) => (
              <option key={position.id} value={position.id}>{position.title}</option>
            ))}
          </Select>
        </Field>
        <Field label="Título de texto" htmlFor="job_title" hint="Se conserva como dato descriptivo; el puesto del catálogo es la referencia operativa.">
          <Input id="job_title" name="job_title" defaultValue={employee.job_title ?? ""} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Estado laboral" htmlFor="employment_status">
          <Select id="employment_status" name="employment_status" defaultValue={employee.employment_status}>
            <option value="active">Activo</option>
            <option value="inactive">Inactivo</option>
            <option value="terminated">Terminado</option>
          </Select>
        </Field>
        <Field label="Fecha de contratación" htmlFor="hire_date">
          <Input id="hire_date" name="hire_date" type="date" defaultValue={employee.hire_date} required />
        </Field>
        <Field label="Fecha de baja" htmlFor="termination_date">
          <Input id="termination_date" name="termination_date" type="date" defaultValue={employee.termination_date ?? ""} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Salario semanal" htmlFor="weekly_salary">
          <Input id="weekly_salary" name="weekly_salary" type="number" step="0.01" min={0} defaultValue={employee.weekly_salary} required />
        </Field>
        <Field label="Tipo de turno" htmlFor="shift_type">
          <Input id="shift_type" name="shift_type" defaultValue={employee.shift_type ?? ""} />
        </Field>
        <Field label="Horas por día" htmlFor="shift_hours_per_day">
          <Input id="shift_hours_per_day" name="shift_hours_per_day" type="number" step="0.5" min={0.5} max={24} defaultValue={employee.shift_hours_per_day} required />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Día de descanso (1=Lun, 7=Dom)" htmlFor="fixed_rest_day">
          <Input id="fixed_rest_day" name="fixed_rest_day" type="number" min={1} max={7} defaultValue={employee.fixed_rest_day ?? ""} />
        </Field>
        <Field label="INFONAVIT" htmlFor="infonavit_deduction_value">
          <Input id="infonavit_deduction_value" name="infonavit_deduction_value" type="number" step="0.01" min={0} defaultValue={employee.infonavit_deduction_value ?? ""} />
        </Field>
        <Field label="Referencia SDI" htmlFor="sdi_reference">
          <Input id="sdi_reference" name="sdi_reference" type="number" step="0.0001" min={0} defaultValue={employee.sdi_reference ?? ""} />
        </Field>
      </div>
      {canSeeSensitive ? (
        <div className="grid gap-4 sm:grid-cols-2 rounded-lg border border-[var(--border)] p-4">
          <Field label="RFC / identificador fiscal" htmlFor="tax_identifier" hint="Solo visible para administradores. Deja el campo vacío para conservarlo.">
            <Input id="tax_identifier" name="tax_identifier" defaultValue={sensitive?.tax_identifier ?? ""} />
            <label className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
              <input id="clear_tax_identifier" name="clear_tax_identifier" type="checkbox" />
              Borrar identificador fiscal guardado
            </label>
          </Field>
          <Field label="NSS" htmlFor="nss" hint="Solo visible para administradores. Deja el campo vacío para conservarlo.">
            <Input id="nss" name="nss" defaultValue={sensitive?.nss ?? ""} />
            <label className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
              <input id="clear_nss" name="clear_nss" type="checkbox" />
              Borrar NSS guardado
            </label>
          </Field>
        </div>
      ) : null}
      <SubmitButton pendingLabel="Guardando…">Guardar cambios</SubmitButton>
    </form>
  );
}

export function EmployeeTermForm({
  employeeHrId,
  positions,
}: {
  employeeHrId: string;
  positions: JobPosition[];
}) {
  const [state, formAction] = useActionState(createEmployeeTermAction, initialState);
  useActionToast(state);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="employee_hr_id" value={employeeHrId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Vigente desde" htmlFor="term_effective_from">
          <Input id="term_effective_from" name="effective_from" type="date" required />
        </Field>
        <Field label="Vigente hasta" htmlFor="term_effective_to" hint="Opcional.">
          <Input id="term_effective_to" name="effective_to" type="date" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Puesto" htmlFor="term_position_id">
          <Select id="term_position_id" name="position_id" defaultValue="">
            <option value="">Sin puesto</option>
            {positions.map((position) => (
              <option key={position.id} value={position.id}>{position.title}</option>
            ))}
          </Select>
        </Field>
        <Field label="Salario semanal" htmlFor="term_weekly_salary">
          <Input id="term_weekly_salary" name="weekly_salary" type="number" step="0.01" min={0} required />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Base" htmlFor="salary_basis">
          <Select id="salary_basis" name="salary_basis" defaultValue="weekly">
            <option value="weekly">Semanal</option>
            <option value="daily">Diaria</option>
            <option value="hourly">Por hora</option>
          </Select>
        </Field>
        <Field label="Horas por día" htmlFor="term_shift_hours_per_day">
          <Input id="term_shift_hours_per_day" name="shift_hours_per_day" type="number" step="0.5" min={0.5} max={24} defaultValue={8} required />
        </Field>
        <Field label="Día de descanso" htmlFor="term_fixed_rest_day">
          <Input id="term_fixed_rest_day" name="fixed_rest_day" type="number" min={1} max={7} />
        </Field>
      </div>
      <SubmitButton pendingLabel="Registrando…">Registrar condiciones</SubmitButton>
    </form>
  );
}
