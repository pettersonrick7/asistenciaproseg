"use client";

import { useActionState } from "react";

import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionToast } from "@/hooks/use-action-toast";
import { createPayrollParameterVersionAction } from "@/features/payroll/actions/payroll-parameter.actions";

const initialState = { status: "idle" as const };

export function PayrollParameterForm() {
  const [state, formAction] = useActionState(createPayrollParameterVersionAction, initialState);
  useActionToast(state);

  return (
    <form action={formAction} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Alcance" htmlFor="scope">
          <Input id="scope" name="scope" defaultValue="global" required />
        </Field>
        <Field label="Número de versión" htmlFor="version">
          <Input id="version" name="version" type="number" min={1} required />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Vigencia desde" htmlFor="effective_start">
          <Input id="effective_start" name="effective_start" type="date" required />
        </Field>
        <Field label="Vigencia hasta" htmlFor="effective_end" hint="Opcional. Deja vacío si no tiene fin.">
          <Input id="effective_end" name="effective_end" type="date" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Moneda" htmlFor="currency">
          <Input id="currency" name="currency" defaultValue="MXN" maxLength={3} required />
        </Field>
        <Field label="Modo de redondeo" htmlFor="rounding_mode">
          <Select id="rounding_mode" name="rounding_mode" defaultValue="ROUND_HALF_UP">
            <option value="ROUND_HALF_UP">ROUND_HALF_UP</option>
            <option value="ROUND_HALF_EVEN">ROUND_HALF_EVEN</option>
            <option value="ROUND_DOWN">ROUND_DOWN</option>
            <option value="UP">UP</option>
          </Select>
        </Field>
        <Field label="Decimales" htmlFor="rounding_scale">
          <Input id="rounding_scale" name="rounding_scale" type="number" min={0} max={6} defaultValue={2} required />
        </Field>
      </div>
      <Field
        label="Configuración de reglas (JSON)"
        htmlFor="configuration"
        hint="Mantén el conjunto en borrador hasta que el responsable de nómina lo apruebe."
      >
        <Textarea
          id="configuration"
          name="configuration"
          rows={10}
          defaultValue={JSON.stringify(
            {
              ruleSet: "provisional-test-v1",
              provisional: true,
              salaryBasis: "weekly",
              dailyDivisor: 7,
              absenceDeductionDivisor: 7,
              overtimeDoubleMultiplier: 1,
              overtimeTripleMultiplier: 1,
              restDayPremiumDivisor: 1,
              holidayPremiumDivisor: 1,
              roundingPoint: "line",
            },
            null,
            2,
          )}
        />
      </Field>
      <Field label="Nota de creación" htmlFor="created_note">
        <Textarea id="created_note" name="created_note" rows={3} />
      </Field>
      <SubmitButton pendingLabel="Guardando borrador…">Crear borrador</SubmitButton>
    </form>
  );
}
