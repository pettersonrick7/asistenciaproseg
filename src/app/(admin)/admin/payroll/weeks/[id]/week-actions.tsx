"use client";

import { useCallback, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/input";
import { syncPayrollWeekAttendanceAction } from "@/features/payroll/actions/sync-attendance";
import {
  calculatePayrollWeekAction,
  approvePayrollWeekAction,
  closePayrollWeekAction,
  reopenPayrollWeekAction,
} from "@/features/payroll/actions/payroll-week.actions";

function usePayrollAction(
  weekId: string,
  action: (weekId: string) => Promise<{ status: string; message?: string }>,
  successLabel: string,
) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const run = () => {
    startTransition(async () => {
      const result = await action(weekId);
      if (result.status === "error") {
        toast.error(result.message ?? "No se pudo completar la operación.");
        return;
      }
      toast.success(result.message ?? successLabel);
      router.refresh();
    });
  };

  return { isPending, run };
}

export function SyncButton({ weekId }: { weekId: string }) {
  const { isPending, run } = usePayrollAction(
    weekId,
    syncPayrollWeekAttendanceAction,
    "Sincronización completada.",
  );

  return (
    <Button variant="secondary" disabled={isPending} onClick={run}>
      {isPending ? "Sincronizando…" : "Sincronizar asistencia"}
    </Button>
  );
}

export function CalculateButton({ weekId }: { weekId: string }) {
  const { isPending, run } = usePayrollAction(
    weekId,
    calculatePayrollWeekAction,
    "Nómina calculada.",
  );

  return (
    <Button variant="primary" disabled={isPending} onClick={run}>
      {isPending ? "Calculando…" : "Calcular nómina"}
    </Button>
  );
}

export function ApproveButton({ weekId }: { weekId: string }) {
  const { isPending, run } = usePayrollAction(
    weekId,
    approvePayrollWeekAction,
    "Nómina aprobada.",
  );

  return (
    <Button variant="primary" disabled={isPending} onClick={run}>
      {isPending ? "Aprobando…" : "Aprobar revisión"}
    </Button>
  );
}

export function CloseButton({ weekId }: { weekId: string }) {
  const [open, setOpen] = useState(false);
  const closeDialog = useCallback((next: boolean) => setOpen(next), []);
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const close = () => {
    startTransition(async () => {
      const result = await closePayrollWeekAction(weekId);
      if (result.status === "error") {
        toast.error(result.message ?? "No se pudo cerrar la nómina.");
        return;
      }
      setOpen(false);
      toast.success(result.message ?? "Nómina cerrada.");
      router.refresh();
    });
  };

  return (
    <>
      <Button variant="danger" disabled={isPending} onClick={() => setOpen(true)}>
        Cerrar nómina
      </Button>
      <Dialog
        open={open}
        onOpenChange={closeDialog}
        title="¿Cerrar esta nómina?"
        description="El cierre crea un snapshot inmutable y bloquea cambios posteriores en este periodo."
      >
        <div className="space-y-4">
          <div className="rounded-lg border border-[var(--warning-border)] bg-[var(--warning-soft)] p-3 text-sm text-[var(--warning-strong)]">
            Solo un administrador puede cerrar el periodo. La operación es atómica y no puede revertirse automáticamente.
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)} disabled={isPending}>
              Cancelar
            </Button>
            <Button type="button" variant="danger" onClick={close} disabled={isPending}>
              {isPending ? "Cerrando…" : "Confirmar cierre"}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

export function ReopenButton({ weekId }: { weekId: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const closeDialog = useCallback((next: boolean) => setOpen(next), []);
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const reopen = () => {
    if (reason.trim().length < 10) {
      toast.error("El motivo debe tener al menos 10 caracteres.");
      return;
    }
    startTransition(async () => {
      const result = await reopenPayrollWeekAction(weekId, reason.trim());
      if (result.status === "error") {
        toast.error(result.message ?? "No se pudo reabrir la nómina.");
        return;
      }
      setOpen(false);
      setReason("");
      toast.success(result.message ?? "Nómina reabierta.");
      router.refresh();
    });
  };

  return (
    <>
      <Button variant="secondary" disabled={isPending} onClick={() => setOpen(true)}>
        Reabrir nómina
      </Button>
      <Dialog
        open={open}
        onOpenChange={closeDialog}
        title="Reabrir periodo de nómina"
        description="El snapshot original se conserva. La nueva revisión deberá sincronizarse, calcularse y aprobarse otra vez."
      >
        <div className="space-y-4">
          <Field label="Motivo de reapertura" htmlFor="reopen_reason" hint="Mínimo 10 caracteres. Quedará en la auditoría.">
            <Textarea
              id="reopen_reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={4}
              autoFocus
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)} disabled={isPending}>
              Cancelar
            </Button>
            <Button type="button" variant="primary" onClick={reopen} disabled={isPending}>
              {isPending ? "Reabriendo…" : "Confirmar reapertura"}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
