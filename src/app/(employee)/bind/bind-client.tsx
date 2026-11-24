"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Smartphone } from "lucide-react";
import { toast } from "sonner";

import { Button, buttonStyles } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageHeader } from "@/components/shell/page-header";
import { Field, Input } from "@/components/ui/input";

import { bindDeviceAction } from "@/features/devices/actions";
import { setDeviceToken } from "@/features/devices/device-token";

export function BindClient() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const onManualSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const userAgent = navigator.userAgent;
    const deviceLabel = `${navigator.platform || "Web"} Browser`;

    try {
      const formDataToSend = new FormData(e.currentTarget);
      formDataToSend.append("user_agent", userAgent);
      formDataToSend.append("device_label", deviceLabel);

      const result = await bindDeviceAction({ status: "idle" }, formDataToSend);

      if (result.status === "success" && result.deviceSecret) {
        await setDeviceToken({
          secret: result.deviceSecret,
          createdAt: new Date().toISOString(),
        });
        toast.success("Dispositivo vinculado correctamente");
        setSuccess(true);
      } else {
        const msg = result.message || "Error al vincular el dispositivo.";
        setError(msg);
        toast.error(msg);
      }
    } catch {
      setError("Error de conexión al servidor.");
      toast.error("Error de conexión");
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="mx-auto max-w-lg space-y-6 pt-6">
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--success-border)] bg-[var(--success-soft)]/50 p-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--card)] text-[var(--success-strong)] shadow-xs">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h2 className="mt-4 text-xl font-bold text-[var(--foreground)]">¡Vinculación exitosa!</h2>
          <p className="mt-2 text-sm text-[var(--muted-foreground)] max-w-sm">
            Tu navegador ha sido vinculado a tu cuenta de empleado. Ya estás listo para checar tus entradas y salidas.
          </p>
          <div className="mt-6 w-full">
            <Link href="/clock" className={buttonStyles({ className: "w-full" })}>
              Ir a Mi checada
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <PageHeader
        title="Vincular dispositivo"
        description="Ingresa el código proporcionado por Recursos Humanos para autorizar este navegador."
      />

      <Card>
        <form onSubmit={onManualSubmit}>
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-[var(--primary)]">
              <Smartphone className="h-4 w-4" />
              <span>Verificación de dispositivo</span>
            </div>
            <CardTitle className="text-lg">Código de vinculación</CardTitle>
            <CardDescription>
              El código es de un solo uso y vence en 10 minutos.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {error && (
              <div className="rounded-lg border border-[var(--destructive)]/30 bg-[var(--destructive)]/10 p-3 text-xs text-[var(--destructive)]">
                {error}
              </div>
            )}

            <Field
              label="Código de autorización"
              htmlFor="enrollment_code"
              hint="Ejemplo: ABC12"
            >
              <Input
                id="enrollment_code"
                name="enrollment_code"
                placeholder="ABC12"
                required
                className="text-center text-2xl font-mono tracking-widest uppercase font-bold h-12"
                maxLength={10}
                autoFocus
              />
            </Field>

            <Button
              type="submit"
              className="w-full"
              disabled={loading}
            >
              {loading ? "Vinculando..." : "Vincular dispositivo"}
            </Button>
          </CardContent>
        </form>
      </Card>

      <div className="text-center">
        <Link
          href="/clock"
          className={buttonStyles({ variant: "ghost", size: "sm" })}
        >
          Cancelar y volver
        </Link>
      </div>
    </div>
  );
}
