"use client";

import Link from "next/link";
import { useActionState } from "react";

import {
  requestPasswordResetAction,
  type ForgotPasswordState,
} from "@/features/auth/actions";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

const initialState: ForgotPasswordState = {};

export function ForgotPasswordForm() {
  const [state, formAction] = useActionState(
    requestPasswordResetAction,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-4">
      {state.error ? (
        <div className="rounded-lg border border-[var(--destructive)]/30 bg-[var(--destructive)]/10 p-3 text-xs text-[var(--destructive)]">
          {state.error}
        </div>
      ) : null}

      {state.success ? (
        <div className="rounded-lg border border-[var(--success-border)] bg-[var(--success-soft)]/50 p-3 text-xs text-[var(--success-strong)]">
          {state.success}
        </div>
      ) : null}

      <Field
        label="Correo"
        htmlFor="email"
        hint="Te enviaremos un enlace de un solo uso."
      >
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          inputMode="email"
          required
        />
      </Field>

      <SubmitButton className="w-full" pendingLabel="Enviando…">
        Enviar enlace
      </SubmitButton>

      <p className="text-center text-sm">
        <Link
          href="/login"
          className="font-medium text-[var(--primary)] hover:underline"
        >
          Volver al inicio de sesión
        </Link>
      </p>
    </form>
  );
}
