"use client";

import { useActionState, useId } from "react";

import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import type { ConfigActionState } from "@/features/admin/config";
import { deleteHolidayAction } from "@/features/holidays/actions";
import { useActionToast } from "@/hooks/use-action-toast";

const initialState: ConfigActionState = { status: "idle" };

export function HolidayDeleteForm({ date }: { date: string }) {
  const [state, formAction] = useActionState(
    deleteHolidayAction,
    initialState,
  );

  const formId = useId();
  useActionToast(state);

  return (
    <form id={formId} action={formAction} className="space-y-2">
      <input type="hidden" name="date" value={date} />
      <ConfirmSubmitButton
        formId={formId}
        title="Eliminar feriado"
        description="El feriado dejará de aplicarse a los periodos de asistencia abiertos."
        confirmLabel="Eliminar feriado"
        pendingLabel="Eliminando…"
      >
        Eliminar
      </ConfirmSubmitButton>
    </form>
  );
}
