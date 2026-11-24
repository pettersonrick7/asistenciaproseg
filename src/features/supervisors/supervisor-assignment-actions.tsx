"use client";

import { useActionState, useId } from "react";

import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ConfigActionState } from "@/features/admin/config";
import {
  deleteSupervisorAssignmentAction,
  endSupervisorAssignmentAction,
} from "@/features/supervisors/actions";
import { useActionToast } from "@/hooks/use-action-toast";

const initialState: ConfigActionState = { status: "idle" };

export function SupervisorAssignmentEndForm({
  assignmentId,
}: {
  assignmentId: string;
}) {
  const [state, formAction] = useActionState(
    endSupervisorAssignmentAction,
    initialState,
  );

  useActionToast(state);

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="assignment_id" value={assignmentId} />
      <SubmitButton size="sm" variant="secondary" pendingLabel="Finalizando…">
        Finalizar
      </SubmitButton>
    </form>
  );
}

export function SupervisorAssignmentDeleteForm({
  assignmentId,
}: {
  assignmentId: string;
}) {
  const [state, formAction] = useActionState(
    deleteSupervisorAssignmentAction,
    initialState,
  );

  const formId = useId();
  useActionToast(state);

  return (
    <form id={formId} action={formAction} className="space-y-2">
      <input type="hidden" name="assignment_id" value={assignmentId} />
      <ConfirmSubmitButton
        formId={formId}
        title="Eliminar asignación"
        description="Se conservará el registro de auditoría, pero el supervisor perderá acceso a los datos de la persona."
        confirmLabel="Eliminar asignación"
        pendingLabel="Eliminando…"
      >
        Eliminar
      </ConfirmSubmitButton>
    </form>
  );
}
