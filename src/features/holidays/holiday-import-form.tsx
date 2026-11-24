"use client";

import { useActionState } from "react";

import { Field, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ConfigActionState } from "@/features/admin/config";
import { importMexicanHolidaysAction } from "@/features/holidays/actions";
import { useActionToast } from "@/hooks/use-action-toast";

const initialState: ConfigActionState = { status: "idle" };

export function HolidayImportForm() {
  const [state, formAction] = useActionState(importMexicanHolidaysAction, initialState);

  useActionToast(state);

  const currentYear = new Date().getFullYear();

  return (
    <form action={formAction} className="space-y-3">
      <Field
        label="Año"
        htmlFor="import-year"
        hint="Se importarán los feriados oficiales de México (LFT Art. 74)."
      >
        <Select id="import-year" name="year" defaultValue={String(currentYear)}>
          <option value={String(currentYear - 1)}>{currentYear - 1}</option>
          <option value={String(currentYear)}>{currentYear}</option>
          <option value={String(currentYear + 1)}>{currentYear + 1}</option>
        </Select>
      </Field>

      <SubmitButton pendingLabel="Importando…">
        Importar feriados oficiales
      </SubmitButton>
    </form>
  );
}
