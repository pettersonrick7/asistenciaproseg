"use client";

import { useActionState } from "react";

import {
  changePasswordAction,
  type ChangePasswordState,
} from "@/features/auth/actions";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

const initialState: ChangePasswordState = {};

export function ChangePasswordForm({ recovery }: { recovery: boolean }) {
  const [state, formAction] = useActionState(
    changePasswordAction,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-4">
      {state.error ? (
        <div className="rounded-lg border border-[var(--destructive)]/30 bg-[var(--destructive)]/10 p-3 text-xs text-[var(--destructive)]">
          {state.error}
        </div>
      ) : null}

      <Field
        label="Nueva contraseña"
        htmlFor="password"
        hint="Mínimo 12 caracteres, con mayúscula, minúscula, número y símbolo."
      >
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          required
        />
      </Field>

      <Field label="Confirmar contraseña" htmlFor="confirmPassword">
        <Input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          minLength={12}
          required
        />
      </Field>

      <SubmitButton className="w-full" pendingLabel="Guardando…">
        {recovery ? "Restablecer contraseña" : "Guardar contraseña"}
      </SubmitButton>
    </form>
  );
}
