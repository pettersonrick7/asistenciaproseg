"use client";

import { useActionState, useId } from "react";

import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import type { ConfigActionState } from "@/features/admin/config";
import { deleteScheduleAction } from "@/features/schedules/actions";
import { useActionToast } from "@/hooks/use-action-toast";

const initialState: ConfigActionState = { status: "idle" };

export function ScheduleDeleteForm({ scheduleId }: { scheduleId: string }) {
  const [state, formAction] = useActionState(
    deleteScheduleAction,
    initialState,
  );

  const formId = useId();
  useActionToast(state);

  return (
    <form id={formId} action={formAction} className="space-y-2">
      <input type="hidden" name="schedule_id" value={scheduleId} />
      <ConfirmSubmitButton
        formId={formId}
        title="Eliminar horario"
        description="Las checadas ya registradas no cambiarán."
        confirmLabel="Eliminar horario"
        pendingLabel="Eliminando…"
      >
        Eliminar
      </ConfirmSubmitButton>
    </form>
  );
}
