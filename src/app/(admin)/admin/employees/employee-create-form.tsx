"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { KeyRound } from "lucide-react";

import { CopyButton } from "@/components/ui/copy-button";
import { Field, Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

type CreateState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | {
      status: "success";
      message: string;
      temporaryPassword: string;
      email: string;
    };

export function EmployeeCreateForm() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, setState] = useState<CreateState>({ status: "idle" });

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);

    setState({ status: "loading" });

    const response = await fetch("/api/admin/employees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: formData.get("full_name"),
        email: formData.get("email"),
        role: formData.get("role"),
      }),
    });

    const payload = (await response.json().catch(() => null)) as
      | {
          error?: string;
          temporaryPassword?: string;
          account?: { email?: string };
        }
      | null;

    if (!response.ok) {
      const msg = payload?.error ?? "No se pudo crear el empleado.";
      setState({
        status: "error",
        message: msg,
      });
      toast.error(msg);
      return;
    }

    if (!payload?.temporaryPassword) {
      const msg = "El alta se completó sin devolver una contraseña temporal.";
      setState({
        status: "error",
        message: msg,
      });
      toast.error(msg);
      return;
    }

    toast.success("Empleado creado con éxito");
    setState({
      status: "success",
      message: "Empleado creado.",
      temporaryPassword: payload.temporaryPassword,
      email: payload.account?.email ?? String(formData.get("email") ?? ""),
    });

    form.reset();
    router.refresh();
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">
      {state.status === "error" && (
        <div className="rounded-lg border border-[var(--destructive)]/30 bg-[var(--destructive)]/10 p-3 text-xs text-[var(--destructive)]">
          {state.message}
        </div>
      )}

      {state.status === "success" && (
        <div className="rounded-xl border border-[var(--success-border)] bg-[var(--success-soft)]/50 p-4 text-xs text-[var(--foreground)]">
          <div className="flex items-center gap-2 font-semibold text-[var(--success-strong)]">
            <KeyRound className="h-4 w-4" />
            <span>Contraseña temporal generada</span>
          </div>
          <p className="mt-1 text-[var(--muted-foreground)]">
            Entrega esta contraseña temporal a{" "}
            <span className="font-semibold text-[var(--foreground)]">{state.email}</span> por un canal seguro.
            Solo se muestra esta vez.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2">
            <code className="break-all font-mono text-sm font-medium text-[var(--foreground)]">
              {state.temporaryPassword}
            </code>
            <CopyButton value={state.temporaryPassword} />
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre completo" htmlFor="employee-name">
          <Input
            id="employee-name"
            name="full_name"
            placeholder="Ej. Ana Morales"
            minLength={3}
            maxLength={120}
            required
          />
        </Field>

        <Field label="Correo corporativo" htmlFor="employee-email">
          <Input
            id="employee-email"
            name="email"
            type="email"
            placeholder="ana@empresa.com"
            autoComplete="off"
            inputMode="email"
            required
          />
        </Field>
      </div>

      <Field
        label="Rol"
        htmlFor="employee-role"
        hint="Las cuentas operativas de empleado se crean desde Nómina; aquí solo se administran roles de sistema."
      >
        <Select id="employee-role" name="role" defaultValue="supervisor" required>
          <option value="supervisor">Supervisor</option>
          <option value="rh">Recursos Humanos</option>
          <option value="admin">Administrador</option>
        </Select>
      </Field>

      <Button type="submit" disabled={state.status === "loading"}>
        {state.status === "loading" ? "Creando…" : "Crear empleado"}
      </Button>
    </form>
  );
}
