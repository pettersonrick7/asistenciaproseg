"use client";

import { useActionState } from "react";

import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ConfigActionState } from "@/features/admin/config";
import {
  createHolidayAction,
  updateHolidayAction,
} from "@/features/holidays/actions";
import { useActionToast } from "@/hooks/use-action-toast";
import type { Holiday } from "@/types/database";

const initialState: ConfigActionState = { status: "idle" };

export function HolidayForm({
  mode,
  holiday,
  today,
}: {
  mode: "create" | "edit";
  holiday?: Holiday;
  today: string;
}) {
  const [state, formAction] = useActionState(
    mode === "create" ? createHolidayAction : updateHolidayAction,
    initialState,
  );

  useActionToast(state);

  return (
    <form action={formAction} className="space-y-4">
      <Field
        label="Fecha"
        htmlFor={`holiday-date-${holiday?.date ?? "new"}`}
        hint={
          mode === "edit"
            ? "La fecha identifica al feriado y no se puede cambiar."
            : undefined
        }
      >
        <Input
          id={`holiday-date-${holiday?.date ?? "new"}`}
          name="date"
          type="date"
          defaultValue={holiday?.date ?? today}
          readOnly={mode === "edit"}
          required
        />
      </Field>

      <Field label="Nombre" htmlFor={`holiday-name-${holiday?.date ?? "new"}`}>
        <Input
          id={`holiday-name-${holiday?.date ?? "new"}`}
          name="name"
          defaultValue={holiday?.name}
          minLength={2}
          maxLength={120}
          placeholder="Ej. Día de la Independencia"
          required
        />
      </Field>

      <SubmitButton pendingLabel="Guardando…">
        {mode === "create" ? "Crear feriado" : "Guardar nombre"}
      </SubmitButton>
    </form>
  );
}
