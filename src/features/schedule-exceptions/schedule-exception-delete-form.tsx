"use client";

import { useActionState, useId } from "react";

import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import type { ConfigActionState } from "@/features/admin/config";
import { deleteScheduleExceptionAction } from "@/features/schedule-exceptions/actions";
import { useActionToast } from "@/hooks/use-action-toast";

const initialState: ConfigActionState = { status: "idle" };

export function ScheduleExceptionDeleteForm({
  exceptionId,
}: {
  exceptionId: string;
}) {
  const [state, formAction] = useActionState(
    deleteScheduleExceptionAction,
    initialState,
  );

  const formId = useId();
  useActionToast(state);

  return (
    <form id={formId} action={formAction} className="space-y-2">
      <input type="hidden" name="exception_id" value={exceptionId} />
      <ConfirmSubmitButton
        formId={formId}
        title="Eliminar excepción de horario"
        description="Las checadas ya registradas no cambiarán."
        confirmLabel="Eliminar excepción"
        pendingLabel="Eliminando…"
      >
        Eliminar
      </ConfirmSubmitButton>
    </form>
  );
}
