"use client";

import { useActionState, useCallback, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionToast } from "@/hooks/use-action-toast";
import {
  approvePayrollAdjustmentAction,
  createPayrollAdjustmentAction,
  rejectPayrollAdjustmentAction,
  voidPayrollAdjustmentAction,
} from "@/features/payroll/actions/payroll-adjustment.actions";
import { overridePayrollDayAction } from "@/features/payroll/actions/employee-detail.actions";
import type {
  EmployeeHr,
  PayrollAdjustment,
  PayrollDayStatus,
} from "@/types/database";

const initialState = { status: "idle" as const };

export function ManualDayResolutionForm({
  payrollWeekId,
  employeeHrId,
  workDate,
}: {
  payrollWeekId: string;
  employeeHrId: string;
  workDate: string;
}) {
  const [state, formAction] = useActionState(overridePayrollDayAction, initialState);
  useActionToast(state);

  return (
    <form action={formAction} className="space-y-3 rounded-lg border border-[var(--border)] p-3">
      <input type="hidden" name="payroll_week_id" value={payrollWeekId} />
      <input type="hidden" name="employee_hr_id" value={employeeHrId} />
      <input type="hidden" name="work_date" value={workDate} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Resolución" htmlFor={`status-${employeeHrId}-${workDate}`}>
          <Select id={`status-${employeeHrId}-${workDate}`} name="day_status" defaultValue="worked">
            <option value="worked">Trabajado</option>
            <option value="worked_on_rest_day">Trabajo en descanso</option>
            <option value="holiday_worked">Trabajo en feriado</option>
            <option value="justified_absence">Ausencia justificada</option>
            <option value="unjustified_absence">Falta confirmada</option>
            <option value="rest_day">Descanso</option>
            <option value="holiday_not_worked">Feriado no trabajado</option>
          </Select>
        </Field>
        <Field label="Horas trabajadas" htmlFor={`worked-${employeeHrId}-${workDate}`}>
          <Input
            id={`worked-${employeeHrId}-${workDate}`}
            name="worked_hours"
            type="number"
            min={0}
            max={24}
            step={0.25}
            defaultValue={0}
          />
        </Field>
        <Field label="Horas programadas" htmlFor={`scheduled-${employeeHrId}-${workDate}`}>
          <Input
            id={`scheduled-${employeeHrId}-${workDate}`}
            name="scheduled_hours"
            type="number"
            min={0}
            max={24}
            step={0.25}
          />
        </Field>
      </div>
      <Field label="Motivo de la resolución" htmlFor={`reason-${employeeHrId}-${workDate}`}>
        <Textarea
          id={`reason-${employeeHrId}-${workDate}`}
          name="reason"
          rows={2}
          minLength={10}
          required
        />
      </Field>
      <SubmitButton pendingLabel="Guardando…">Registrar resolución</SubmitButton>
    </form>
  );
}

function AdjustmentReviewButtons({
  adjustment,
  actorId,
  canVoid,
  onReject,
}: {
  adjustment: PayrollAdjustment;
  actorId: string;
  canVoid: boolean;
  onReject: (adjustment: PayrollAdjustment) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const run = (
    action: (
      previousState: typeof initialState,
      formData: FormData,
    ) => Promise<{ status: string; message?: string }>,
    formData: FormData,
  ) => {
    startTransition(async () => {
      const result = await action(initialState, formData);
      if (result.status === "error") {
        toast.error(result.message ?? "No se pudo revisar el ajuste.");
        return;
      }
      toast.success(result.message ?? "Ajuste revisado.");
      router.refresh();
    });
  };

  if (adjustment.status === "pending") {
    const isCreator = adjustment.created_by === actorId;
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="primary"
          disabled={isPending || isCreator}
          onClick={() => {
            const formData = new FormData();
            formData.set("id", adjustment.id);
            run(approvePayrollAdjustmentAction, formData);
          }}
        >
          {isCreator ? "Requiere otro revisor" : "Aprobar"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={isPending}
          onClick={() => onReject(adjustment)}
        >
          Rechazar
        </Button>
      </div>
    );
  }

  if (adjustment.status === "approved" && canVoid) {
    return (
      <Button
        type="button"
        size="sm"
        variant="secondary"
        disabled={isPending}
        onClick={() => {
          const formData = new FormData();
          formData.set("id", adjustment.id);
          formData.set("reason", "Ajuste anulado por administración");
          run(voidPayrollAdjustmentAction, formData);
        }}
      >
        Anular
      </Button>
    );
  }

  return null;
}

export function PayrollAdjustmentReview({
  adjustments,
  actorId,
  canVoid,
}: {
  adjustments: PayrollAdjustment[];
  actorId: string;
  canVoid: boolean;
}) {
  const [rejecting, setRejecting] = useState<PayrollAdjustment | null>(null);
  const [reason, setReason] = useState("");
  const closeDialog = useCallback(() => setRejecting(null), []);
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const reject = () => {
    if (!rejecting) return;
    if (reason.trim().length < 5) {
      toast.error("El motivo del rechazo debe tener al menos 5 caracteres.");
      return;
    }
    startTransition(async () => {
      const formData = new FormData();
      formData.set("id", rejecting.id);
      formData.set("reason", reason.trim());
      const result = await rejectPayrollAdjustmentAction(initialState, formData);
      if (result.status === "error") {
        toast.error(result.message ?? "No se pudo rechazar el ajuste.");
        return;
      }
      setRejecting(null);
      setReason("");
      toast.success(result.message ?? "Ajuste rechazado.");
      router.refresh();
    });
  };

  return (
    <>
      <div className="space-y-3">
        {adjustments.map((adjustment) => (
          <div key={adjustment.id} className="rounded-lg border border-[var(--border)] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">{adjustment.concept_code} · {adjustment.description}</p>
                <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                  {adjustment.direction === "earning" ? "Percepción" : "Deducción"} · {adjustment.status} · {adjustment.reason}
                </p>
              </div>
              <p className="text-sm font-semibold tabular-nums">${adjustment.amount.toFixed(2)}</p>
            </div>
            <div className="mt-3">
              <AdjustmentReviewButtons
                adjustment={adjustment}
                actorId={actorId}
                canVoid={canVoid}
                onReject={(item) => {
                  setRejecting(item);
                  setReason("");
                }}
              />
            </div>
          </div>
        ))}
      </div>
      <Dialog
        open={Boolean(rejecting)}
        onOpenChange={closeDialog}
        title="Rechazar ajuste de nómina"
        description="El motivo quedará registrado en la auditoría y la revisión deberá recalcularse."
      >
        <div className="space-y-4">
          <Field label="Motivo del rechazo" htmlFor="adjustment_rejection_reason">
            <Textarea
              id="adjustment_rejection_reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={4}
              autoFocus
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setRejecting(null)} disabled={isPending}>
              Cancelar
            </Button>
            <Button type="button" variant="danger" onClick={reject} disabled={isPending}>
              {isPending ? "Rechazando…" : "Confirmar rechazo"}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

export function PayrollAdjustmentCreateForm({
  payrollWeekId,
  employees,
}: {
  payrollWeekId: string;
  employees: EmployeeHr[];
}) {
  const [state, formAction] = useActionState(createPayrollAdjustmentAction, initialState);
  useActionToast(state);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="payroll_week_id" value={payrollWeekId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Empleado" htmlFor="adjustment_employee_id">
          <Select id="adjustment_employee_id" name="employee_hr_id" required>
            <option value="">Selecciona un empleado</option>
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>{employee.full_name} · {employee.employee_code}</option>
            ))}
          </Select>
        </Field>
        <Field label="Tipo" htmlFor="adjustment_direction">
          <Select id="adjustment_direction" name="direction" defaultValue="earning">
            <option value="earning">Percepción</option>
            <option value="deduction">Deducción</option>
          </Select>
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Código de concepto" htmlFor="adjustment_concept_code">
          <Input id="adjustment_concept_code" name="concept_code" required />
        </Field>
        <Field label="Monto" htmlFor="adjustment_amount">
          <Input id="adjustment_amount" name="amount" type="number" min={0.01} step={0.01} required />
        </Field>
      </div>
      <Field label="Descripción" htmlFor="adjustment_description">
        <Input id="adjustment_description" name="description" required />
      </Field>
      <Field label="Motivo" htmlFor="adjustment_reason">
        <Textarea id="adjustment_reason" name="reason" rows={3} minLength={5} required />
      </Field>
      <SubmitButton pendingLabel="Creando ajuste…">Crear ajuste pendiente</SubmitButton>
    </form>
  );
}

export const payrollDayStatuses: PayrollDayStatus[] = [
  "worked",
  "rest_day",
  "worked_on_rest_day",
  "holiday_not_worked",
  "holiday_worked",
  "justified_absence",
  "unjustified_absence",
  "incomplete_attendance",
  "pending_capture",
  "manual_review",
];
