"use client";

import { useActionState } from "react";

import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionToast } from "@/hooks/use-action-toast";
import { createPayrollWeekAction } from "@/features/payroll/actions/payroll-week.actions";

const initialState = { status: "idle" as const };

export function CreatePayrollWeekForm() {
  const [state, formAction] = useActionState(createPayrollWeekAction, initialState);

  useActionToast(state);

  const today = new Date();
  const monday = new Date(today);
  monday.setDate(today.getDate() - today.getDay() + 1);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  const formatDate = (d: Date) => d.toISOString().split("T")[0];

  return (
    <form action={formAction} className="space-y-4 max-w-md">
      <Field label="Fecha de inicio (Lunes)" htmlFor="period_start">
        <Input
          id="period_start"
          name="period_start"
          type="date"
          defaultValue={formatDate(monday)}
          required
        />
      </Field>
      <Field label="Fecha de fin (Domingo)" htmlFor="period_end">
        <Input
          id="period_end"
          name="period_end"
          type="date"
          defaultValue={formatDate(sunday)}
          required
        />
      </Field>
      <SubmitButton pendingLabel="Creando periodo…">Crear periodo</SubmitButton>
    </form>
  );
}
