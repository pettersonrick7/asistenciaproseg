"use client";

import { useActionState } from "react";
import Link from "next/link";

import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionToast } from "@/hooks/use-action-toast";
import { onboardPayrollEmployeeAction } from "@/features/payroll/actions/employee-onboarding";

type Site = { id: string; name: string };
type Position = { id: string; title: string };

const initialState = { status: "idle" as const };

export function OnboardEmployeeForm({ sites, positions }: { sites: Site[]; positions: Position[] }) {
  const [state, formAction] = useActionState(onboardPayrollEmployeeAction, initialState);

  useActionToast(state);

  if (state.status === "success" && state.credentials) {
    return (
      <div className="space-y-4">
        <div className="rounded-lg border border-[var(--success-border)] bg-[var(--success-soft)] p-4">
          <p className="font-semibold text-[var(--success-strong)]">Empleado creado correctamente</p>
          <div className="mt-3 space-y-2 text-sm">
            <div>
              <span className="text-[var(--muted-foreground)]">Correo:</span>{" "}
              <code className="font-mono">{state.credentials.email}</code>
            </div>
            <div>
              <span className="text-[var(--muted-foreground)]">Contraseña temporal:</span>{" "}
              <code className="font-mono">{state.credentials.password}</code>
            </div>
            {state.credentials.enrollmentCode && (
              <div>
                <span className="text-[var(--muted-foreground)]">Código de vinculación:</span>{" "}
                <code className="font-mono">{state.credentials.enrollmentCode}</code>
              </div>
            )}
          </div>
        </div>
        <Link
          href="/admin/payroll/employees"
          className="inline-block rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-medium text-[var(--primary-foreground)]"
        >
          Volver a empleados
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-6">
      {/* Identidad */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-[var(--foreground)]">Identidad y acceso</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre completo" htmlFor="full_name">
            <Input id="full_name" name="full_name" required />
          </Field>
          <Field label="Correo electrónico" htmlFor="email">
            <Input id="email" name="email" type="email" required />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Código de empleado" htmlFor="employee_code">
            <Input id="employee_code" name="employee_code" placeholder="EMP-001" required />
          </Field>
          <Field label="Puesto" htmlFor="job_title">
            <Input id="job_title" name="job_title" />
          </Field>
        </div>
      </div>

      {/* Condiciones laborales */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-[var(--foreground)]">Condiciones laborales</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Fecha de contratación" htmlFor="hire_date">
            <Input id="hire_date" name="hire_date" type="date" required />
          </Field>
          <Field label="Salario semanal" htmlFor="weekly_salary">
            <Input id="weekly_salary" name="weekly_salary" type="number" step="0.01" min={0} required />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Puesto" htmlFor="position_id">
            <Select id="position_id" name="position_id">
              <option value="">Sin puesto</option>
              {positions.map((p) => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </Select>
          </Field>
          <Field label="Tipo de turno" htmlFor="shift_type">
            <Input id="shift_type" name="shift_type" placeholder="Ej. Diurno" />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Horas por día" htmlFor="shift_hours_per_day">
            <Input id="shift_hours_per_day" name="shift_hours_per_day" type="number" step="0.5" defaultValue={8} required />
          </Field>
          <Field label="Día de descanso (1=Lun, 7=Dom)" htmlFor="fixed_rest_day">
            <Input id="fixed_rest_day" name="fixed_rest_day" type="number" min={1} max={7} />
          </Field>
          <Field label="Estación de trabajo" htmlFor="site_id">
            <Select id="site_id" name="site_id">
              <option value="">Sin estación</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </Select>
          </Field>
        </div>
      </div>

      {/* Datos fiscales */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-[var(--foreground)]">Datos fiscales (opcional)</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="RFC" htmlFor="rfc">
            <Input id="rfc" name="rfc" />
          </Field>
          <Field label="NSS" htmlFor="nss">
            <Input id="nss" name="nss" />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="SDI" htmlFor="sdi">
            <Input id="sdi" name="sdi" type="number" step="0.0001" min={0} />
          </Field>
          <Field label="Deducción INFONAVIT semanal" htmlFor="infonavit_deduction">
            <Input id="infonavit_deduction" name="infonavit_deduction" type="number" step="0.01" min={0} />
          </Field>
        </div>
      </div>

      {/* Seguridad */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-[var(--foreground)]">Seguridad y dispositivo</h3>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="generate_enrollment_code"
            value="true"
            className="rounded border-[var(--border)]"
          />
          <span>Generar código de vinculación de dispositivo</span>
        </label>
      </div>

      <SubmitButton pendingLabel="Creando empleado…">Dar de alta empleado</SubmitButton>
    </form>
  );
}
