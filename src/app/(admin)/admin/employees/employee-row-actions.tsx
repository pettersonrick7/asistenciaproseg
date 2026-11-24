"use client";

import { useActionState, useId } from "react";
import { KeyRound, Smartphone } from "lucide-react";

import {
  resetEmployeePasswordAction,
  setEmployeeActiveAction,
  updateEmployeeRoleAction,
  type EmployeeActionState,
} from "@/features/employees/actions";
import {
  generateDeviceEnrollmentCodeAction,
  type DeviceActionState,
} from "@/features/devices/actions";
import { CopyButton } from "@/components/ui/copy-button";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionToast } from "@/hooks/use-action-toast";
import type { AppRole } from "@/types/database";

const initialState: EmployeeActionState = { status: "idle" };
const deviceInitialState: DeviceActionState = { status: "idle" };

type EmployeeSummary = {
  id: string;
  full_name: string;
  role: AppRole;
  active: boolean;
};

export function EmployeeRowActions({
  employee,
  actorId,
  actorRole,
}: {
  employee: EmployeeSummary;
  actorId: string;
  actorRole: AppRole;
}) {
  const [activeState, activeAction] = useActionState(
    setEmployeeActiveAction,
    initialState,
  );
  const [resetState, resetAction] = useActionState(
    resetEmployeePasswordAction,
    initialState,
  );
  const [roleState, roleAction] = useActionState(
    updateEmployeeRoleAction,
    initialState,
  );
  const [deviceState, deviceAction] = useActionState(
    generateDeviceEnrollmentCodeAction,
    deviceInitialState,
  );

  const activeFormId = useId();
  useActionToast(activeState);
  useActionToast(resetState);
  useActionToast(roleState);
  useActionToast(deviceState);

  if (employee.id === actorId) {
    return (
      <p className="text-xs text-[var(--muted-foreground)]">
        Tu cuenta. Usa “Cambiar contraseña” desde tu sesión.
      </p>
    );
  }

  return (
    <div className="min-w-52 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <form id={activeFormId} action={activeAction}>
          <input type="hidden" name="employee_id" value={employee.id} />
          <input
            type="hidden"
            name="active"
            value={employee.active ? "false" : "true"}
          />
          <ConfirmSubmitButton
            formId={activeFormId}
            title={employee.active ? "Desactivar cuenta" : "Reactivar cuenta"}
            description={`Se ${employee.active ? "desactivará" : "reactivará"} el acceso de ${employee.full_name}.`}
            confirmLabel={employee.active ? "Desactivar cuenta" : "Reactivar cuenta"}
            variant={employee.active ? "danger" : "secondary"}
            pendingLabel="Procesando…"
          >
            {employee.active ? "Desactivar" : "Reactivar"}
          </ConfirmSubmitButton>
        </form>

        <form action={resetAction}>
          <input type="hidden" name="employee_id" value={employee.id} />
          <SubmitButton size="sm" variant="secondary" pendingLabel="…">
            Reset Pass
          </SubmitButton>
        </form>

        {employee.role === "employee" && (
          <form action={deviceAction}>
            <input type="hidden" name="employee_id" value={employee.id} />
            <SubmitButton size="sm" variant="secondary" pendingLabel="…">
              Vincular
            </SubmitButton>
          </form>
        )}
      </div>

      {actorRole === "admin" ? (
        <form action={roleAction} className="flex items-center gap-2">
          <input type="hidden" name="employee_id" value={employee.id} />
          <Select
            name="role"
            defaultValue={employee.role}
            aria-label={`Rol de ${employee.full_name}`}
            className="h-8 w-36 py-1 text-xs"
          >
            <option value="employee">Empleado</option>
            <option value="supervisor">Supervisor</option>
            <option value="rh">Recursos Humanos</option>
            <option value="admin">Administrador</option>
          </Select>
          <SubmitButton size="sm" variant="ghost" pendingLabel="…">
            Rol
          </SubmitButton>
        </form>
      ) : null}

      <div className="space-y-2">
        {deviceState.status === "success" && deviceState.enrollmentCode && (
          <div className="rounded-xl border border-[var(--info-border)] bg-[var(--info-soft)]/50 p-3 text-xs text-[var(--foreground)]">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--info-strong)]">
              <Smartphone className="h-4 w-4" />
              <span>Código de vinculación (10 min)</span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5">
              <code className="text-base font-bold tracking-widest font-mono uppercase text-[var(--foreground)]">
                {deviceState.enrollmentCode}
              </code>
              <CopyButton value={deviceState.enrollmentCode} />
            </div>
          </div>
        )}

        {resetState.status === "success" && resetState.temporaryPassword && (
          <div className="rounded-xl border border-[var(--success-border)] bg-[var(--success-soft)]/50 p-3 text-xs text-[var(--foreground)]">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--success-strong)]">
              <KeyRound className="h-4 w-4" />
              <span>Contraseña temporal</span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5">
              <code className="font-mono text-sm font-medium text-[var(--foreground)]">
                {resetState.temporaryPassword}
              </code>
              <CopyButton value={resetState.temporaryPassword} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
