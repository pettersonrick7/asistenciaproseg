"use client";

import { useActionState, useId, useState } from "react";
import { KeyRound, Link2, ShieldOff } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { CopyButton } from "@/components/ui/copy-button";
import { Dialog } from "@/components/ui/dialog";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionToast } from "@/hooks/use-action-toast";
import {
  resetEmployeePasswordAction,
  setEmployeeActiveAction,
  type EmployeeActionState,
} from "@/features/employees/actions";
import {
  generateDeviceEnrollmentCodeAction,
  revokeDeviceAction,
  type DeviceActionState,
} from "@/features/devices/actions";
import type { Device } from "@/types/database";

const employeeInitialState: EmployeeActionState = { status: "idle" };
const deviceInitialState: DeviceActionState = { status: "idle" };

function DeviceRow({
  device,
  employeeHrId,
}: {
  device: Device;
  employeeHrId: string;
}) {
  const [state, formAction] = useActionState(revokeDeviceAction, deviceInitialState);
  const [open, setOpen] = useState(false);
  const formId = useId();
  useActionToast(state);

  if (device.revoked_at) {
    return (
      <li className="flex items-center justify-between gap-3 py-3 text-sm">
        <span>{device.label ?? "Dispositivo"}</span>
        <span className="text-xs text-[var(--muted-foreground)]">Revocado</span>
      </li>
    );
  }

  return (
    <li className="flex items-center justify-between gap-3 py-3 text-sm">
      <div className="min-w-0">
        <p className="truncate font-medium">{device.label ?? "Dispositivo"}</p>
        <p className="text-xs text-[var(--muted-foreground)]">
          Registrado {new Date(device.created_at).toLocaleDateString("es-MX", {
            timeZone: "America/Hermosillo",
          })}
        </p>
      </div>
      <form id={formId} action={formAction}>
        <input type="hidden" name="device_id" value={device.id} />
        <input type="hidden" name="employee_hr_id" value={employeeHrId} />
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => setOpen(true)}
        >
          <ShieldOff className="h-3.5 w-3.5" /> Revocar
        </Button>
      </form>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Revocar dispositivo"
        description="El dispositivo dejará de poder registrar entradas o salidas. La revocación queda registrada en la auditoría."
      >
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={() => {
              setOpen(false);
              (document.getElementById(formId) as HTMLFormElement | null)?.requestSubmit();
            }}
          >
            Revocar dispositivo
          </Button>
        </div>
      </Dialog>
    </li>
  );
}

export function EmployeeAccessActions({
  employeeHrId,
  profileId,
  profileActive,
  devices,
}: {
  employeeHrId: string;
  profileId: string | null;
  profileActive: boolean;
  devices: Device[];
}) {
  const [resetState, resetAction] = useActionState(
    resetEmployeePasswordAction,
    employeeInitialState,
  );
  const [accessState, accessAction] = useActionState(
    setEmployeeActiveAction,
    employeeInitialState,
  );
  const [enrollmentState, enrollmentAction] = useActionState(
    generateDeviceEnrollmentCodeAction,
    deviceInitialState,
  );
  const [resetOpen, setResetOpen] = useState(false);
  const resetFormId = useId();
  const accessFormId = useId();
  const enrollmentFormId = useId();

  useActionToast(resetState);
  useActionToast(accessState);
  useActionToast(enrollmentState);

  if (!profileId) {
    return (
      <p className="text-sm text-[var(--muted-foreground)]">
        Este expediente no tiene una cuenta de acceso vinculada.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        <form id={resetFormId} action={resetAction}>
          <input type="hidden" name="employee_id" value={profileId} />
          <input type="hidden" name="employee_hr_id" value={employeeHrId} />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => setResetOpen(true)}
          >
            <KeyRound className="h-3.5 w-3.5" /> Generar contraseña temporal
          </Button>
        </form>
        <form id={accessFormId} action={accessAction}>
          <input type="hidden" name="employee_id" value={profileId} />
          <input type="hidden" name="employee_hr_id" value={employeeHrId} />
          <input type="hidden" name="active" value={profileActive ? "false" : "true"} />
          <ConfirmSubmitButton
            formId={accessFormId}
            title={profileActive ? "Desactivar acceso" : "Activar acceso"}
            description={
              profileActive
                ? "La cuenta y el estado laboral se sincronizarán de forma atómica. Auth se compensará fuera de la transacción y cualquier falla quedará visible."
                : "La cuenta y el estado laboral se sincronizarán de forma atómica antes de restaurar el acceso en Auth."
            }
            confirmLabel={profileActive ? "Desactivar acceso" : "Activar acceso"}
            variant={profileActive ? "danger" : "secondary"}
          >
            {profileActive ? "Desactivar acceso" : "Activar acceso"}
          </ConfirmSubmitButton>
        </form>
        <form id={enrollmentFormId} action={enrollmentAction}>
          <input type="hidden" name="employee_id" value={profileId} />
          <input type="hidden" name="employee_hr_id" value={employeeHrId} />
          <SubmitButton size="sm" variant="secondary" pendingLabel="Generando…">
            <Link2 className="h-3.5 w-3.5" /> Generar código de dispositivo
          </SubmitButton>
        </form>
      </div>

      {resetState.status === "success" && resetState.temporaryPassword ? (
        <div className="rounded-lg border border-[var(--success-border)] bg-[var(--success-soft)] p-3 text-sm">
          <p className="font-semibold text-[var(--success-strong)]">
            Contraseña temporal (se muestra una sola vez)
          </p>
          <div className="mt-2 flex items-center justify-between gap-3 rounded-md border border-[var(--border)] bg-[var(--card)] px-3 py-2">
            <code className="font-mono">{resetState.temporaryPassword}</code>
            <CopyButton value={resetState.temporaryPassword} />
          </div>
        </div>
      ) : null}

      {enrollmentState.status === "success" && enrollmentState.enrollmentCode ? (
        <div className="rounded-lg border border-[var(--info-border)] bg-[var(--info-soft)] p-3 text-sm">
          <p className="font-semibold text-[var(--info-strong)]">
            Código de vinculación (10 minutos)
          </p>
          <div className="mt-2 flex items-center justify-between gap-3 rounded-md border border-[var(--border)] bg-[var(--card)] px-3 py-2">
            <code className="font-mono font-semibold tracking-widest">
              {enrollmentState.enrollmentCode}
            </code>
            <CopyButton value={enrollmentState.enrollmentCode} />
          </div>
        </div>
      ) : null}

      <Dialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Generar contraseña temporal"
        description="Se reemplazará la contraseña actual y el usuario deberá cambiarla al entrar. Comunícala por un canal seguro."
      >
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => setResetOpen(false)}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={() => {
              setResetOpen(false);
              (document.getElementById(resetFormId) as HTMLFormElement | null)?.requestSubmit();
            }}
          >
            Generar contraseña
          </Button>
        </div>
      </Dialog>

      <div>
        <h3 className="text-sm font-semibold">Dispositivos</h3>
        {devices.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--muted-foreground)]">
            Sin dispositivos vinculados.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-[var(--border)]">
            {devices.map((device) => (
              <DeviceRow key={device.id} device={device} employeeHrId={employeeHrId} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
